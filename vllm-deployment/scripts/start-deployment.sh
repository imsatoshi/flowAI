#!/bin/bash

# vLLM Kimi Model Deployment Startup Script
# Production-ready startup with comprehensive checks and monitoring

set -e

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VLLM_USER="vllm"
VLLM_HOME="/opt/vllm"
CONFIG_FILE="/etc/vllm/kimi-config.json"
LOG_FILE="/var/log/vllm/startup.log"
PID_FILE="/var/run/vllm.pid"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    local level=$1
    shift
    local message="$@"
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    
    case $level in
        INFO)
            echo -e "${BLUE}[INFO]${NC} $message"
            ;;
        SUCCESS)
            echo -e "${GREEN}[SUCCESS]${NC} $message"
            ;;
        WARNING)
            echo -e "${YELLOW}[WARNING]${NC} $message"
            ;;
        ERROR)
            echo -e "${RED}[ERROR]${NC} $message"
            ;;
    esac
    
    echo "[$timestamp] [$level] $message" >> "$LOG_FILE"
}

# Function to check if running as root or with sudo
check_permissions() {
    if [[ $EUID -ne 0 ]]; then
        log "ERROR" "This script must be run as root or with sudo"
        exit 1
    fi
}

# Function to check prerequisites
check_prerequisites() {
    log "INFO" "Checking prerequisites..."
    
    # Check if vLLM user exists
    if ! id "$VLLM_USER" &>/dev/null; then
        log "ERROR" "vLLM user does not exist. Please run installation first."
        exit 1
    fi
    
    # Check if configuration file exists
    if [[ ! -f "$CONFIG_FILE" ]]; then
        log "ERROR" "Configuration file not found: $CONFIG_FILE"
        exit 1
    fi
    
    # Check if model file exists (extract from config)
    MODEL_PATH=$(grep '"model_path"' "$CONFIG_FILE" | cut -d'"' -f4)
    if [[ ! -f "$MODEL_PATH" ]]; then
        log "ERROR" "Model file not found: $MODEL_PATH"
        log "INFO" "Please ensure the GGUF model file is placed at: $MODEL_PATH"
        exit 1
    fi
    
    # Check GPU availability
    if ! command -v nvidia-smi &> /dev/null; then
        log "ERROR" "NVIDIA GPU drivers not found"
        exit 1
    fi
    
    # Check minimum GPU memory (80GB total recommended for 368GB model)
    GPU_COUNT=$(nvidia-smi --query-gpu=count --format=csv,noheader,nounits | head -1)
    TOTAL_GPU_MEMORY=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | awk '{{sum += $1}} END {{print sum}}')
    
    if [[ $TOTAL_GPU_MEMORY -lt 80000 ]]; then
        log "WARNING" "Total GPU memory ($TOTAL_GPU_MEMORY MB) is less than recommended (80000 MB)"
        log "WARNING" "Performance may be suboptimal for the 368GB model"
    fi
    
    log "SUCCESS" "Prerequisites check completed"
}

# Function to check system resources
check_system_resources() {
    log "INFO" "Checking system resources..."
    
    # Check available memory
    AVAILABLE_MEMORY=$(free -g | awk '/^Mem:/{print $7}')
    if [[ $AVAILABLE_MEMORY -lt 32 ]]; then
        log "WARNING" "Available memory ($AVAILABLE_MEMORY GB) is less than recommended (32 GB)"
    fi
    
    # Check disk space
    AVAILABLE_DISK=$(df -BG /models | tail -1 | awk '{print $4}' | sed 's/G//')
    if [[ $AVAILABLE_DISK -lt 400 ]]; then
        log "WARNING" "Available disk space (${AVAILABLE_DISK} GB) is less than recommended (400 GB)"
    fi
    
    # Check GPU temperature
    GPU_TEMP=$(nvidia-smi --query-gpu=temperature.gpu --format=csv,noheader,nounits | head -1)
    if [[ $GPU_TEMP -gt 80 ]]; then
        log "WARNING" "GPU temperature (${GPU_TEMP}°C) is high. Consider improving cooling."
    fi
    
    log "SUCCESS" "System resources check completed"
}

# Function to stop existing service
stop_existing_service() {
    log "INFO" "Checking for existing vLLM service..."
    
    if systemctl is-active --quiet vllm; then
        log "INFO" "Stopping existing vLLM service..."
        systemctl stop vllm
        sleep 5
        
        # Wait for service to stop
        for i in {1..30}; do
            if ! systemctl is-active --quiet vllm; then
                break
            fi
            sleep 1
        done
        
        if systemctl is-active --quiet vllm; then
            log "ERROR" "Failed to stop existing vLLM service"
            exit 1
        fi
        
        log "SUCCESS" "Existing vLLM service stopped"
    else
        log "INFO" "No existing vLLM service running"
    fi
}

# Function to cleanup old processes
cleanup_old_processes() {
    log "INFO" "Cleaning up old vLLM processes..."
    
    # Find and kill old vLLM processes
    OLD_PIDS=$(pgrep -f "vllm.entrypoints.openai.api_server" || true)
    if [[ -n "$OLD_PIDS" ]]; then
        log "INFO" "Killing old vLLM processes: $OLD_PIDS"
        kill -TERM $OLD_PIDS || true
        sleep 3
        
        # Force kill if still running
        for pid in $OLD_PIDS; do
            if kill -0 "$pid" 2>/dev/null; then
                log "WARNING" "Force killing process $pid"
                kill -KILL "$pid" || true
            fi
        done
    fi
    
    # Remove old PID files
    if [[ -f "$PID_FILE" ]]; then
        rm -f "$PID_FILE"
    fi
    
    log "SUCCESS" "Cleanup completed"
}

# Function to setup environment
setup_environment() {
    log "INFO" "Setting up environment..."
    
    # Create log directory
    mkdir -p /var/log/vllm
    chown "$VLLM_USER:$VLLM_USER" /var/log/vllm
    
    # Set environment variables
    export CUDA_VISIBLE_DEVICES=0,1,2,3
    export HF_HOME=/var/lib/vllm/huggingface
    export VLLM_ATTENTION_BACKEND=FLASHINFER
    
    # Create necessary directories
    mkdir -p /var/lib/vllm/huggingface
    chown -R "$VLLM_USER:$VLLM_USER" /var/lib/vllm
    
    log "SUCCESS" "Environment setup completed"
}

# Function to validate configuration
validate_configuration() {
    log "INFO" "Validating configuration..."
    
    # Check if Python can parse the config
    if ! python3 -c "import json; json.load(open('$CONFIG_FILE'))" 2>/dev/null; then
        log "ERROR" "Configuration file is not valid JSON"
        exit 1
    fi
    
    # Validate tensor parallel size vs GPU count
    TENSOR_PARALLEL=$(grep '"tensor_parallel_size"' "$CONFIG_FILE" | cut -d':' -f2 | tr -d ' ,')
    GPU_COUNT=$(nvidia-smi --query-gpu=count --format=csv,noheader,nounits | head -1)
    
    if [[ $TENSOR_PARALLEL -gt $GPU_COUNT ]]; then
        log "ERROR" "Tensor parallel size ($TENSOR_PARALLEL) is greater than available GPUs ($GPU_COUNT)"
        exit 1
    fi
    
    log "SUCCESS" "Configuration validation completed"
}

# Function to start service
start_service() {
    log "INFO" "Starting vLLM service..."
    
    # Start using systemd
    systemctl start vllm
    
    # Wait for service to start
    for i in {1..60}; do
        if systemctl is-active --quiet vllm; then
            break
        fi
        sleep 2
    done
    
    if ! systemctl is-active --quiet vllm; then
        log "ERROR" "Failed to start vLLM service"
        log "INFO" "Check logs: journalctl -u vllm -n 50"
        exit 1
    fi
    
    log "SUCCESS" "vLLM service started successfully"
}

# Function to start monitoring
start_monitoring() {
    log "INFO" "Starting monitoring services..."
    
    # Start health monitor
    systemctl start vllm-health
    
    # Start dashboard if available
    if [[ -f "$VLLM_HOME/monitoring/dashboard.py" ]]; then
        log "INFO" "Starting monitoring dashboard..."
        sudo -u "$VLLM_USER" "$VLLM_HOME/venv/bin/python" "$VLLM_HOME/monitoring/dashboard.py" \
            --host 0.0.0.0 --port 8080 \
            --vllm-host localhost --vllm-port 8000 &
        
        # Save dashboard PID
        echo $! > /var/run/vllm-dashboard.pid
        log "INFO" "Monitoring dashboard started at http://localhost:8080"
    fi
    
    log "SUCCESS" "Monitoring services started"
}

# Function to verify deployment
verify_deployment() {
    log "INFO" "Verifying deployment..."
    
    # Wait for service to be ready
    log "INFO" "Waiting for service to be ready..."
    for i in {1..120}; do
        if curl -s -f http://localhost:8000/health >/dev/null 2>&1; then
            break
        fi
        sleep 2
    done
    
    # Test health endpoint
    if curl -s -f http://localhost:8000/health >/dev/null 2>&1; then
        HEALTH_STATUS=$(curl -s http://localhost:8000/health | python3 -c "import sys, json; print(json.load(sys.stdin).get('status', 'unknown'))")
        log "SUCCESS" "Service health check passed: $HEALTH_STATUS"
    else
        log "ERROR" "Service health check failed"
        log "INFO" "Check service status: systemctl status vllm"
        log "INFO" "Check logs: journalctl -u vllm -n 100"
        exit 1
    fi
    
    # Test API endpoint
    if curl -s -f http://localhost:8000/v1/models >/dev/null 2>&1; then
        log "SUCCESS" "API endpoint is responding"
    else
        log "WARNING" "API endpoint is not responding yet (this is normal during startup)"
    fi
    
    # Check GPU utilization
    GPU_UTIL=$(nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits | head -1)
    if [[ $GPU_UTIL -gt 0 ]]; then
        log "INFO" "GPU utilization detected: ${GPU_UTIL}%"
    fi
    
    log "SUCCESS" "Deployment verification completed"
}

# Function to print status
print_status() {
    echo
    log "INFO" "=== Deployment Status ==="
    
    # Service status
    if systemctl is-active --quiet vllm; then
        log "SUCCESS" "vLLM service is running"
    else
        log "ERROR" "vLLM service is not running"
    fi
    
    # Health check
    if curl -s -f http://localhost:8000/health >/dev/null 2>&1; then
        log "SUCCESS" "Service is healthy"
    else
        log "ERROR" "Service health check failed"
    fi
    
    # GPU status
    GPU_COUNT=$(nvidia-smi --query-gpu=count --format=csv,noheader,nounits | head -1)
    log "INFO" "Available GPUs: $GPU_COUNT"
    
    # Dashboard status
    if pgrep -f "dashboard.py" >/dev/null; then
        log "SUCCESS" "Monitoring dashboard is running at http://localhost:8080"
    fi
    
    echo
    log "INFO" "=== Useful Commands ==="
    log "INFO" "Service status: systemctl status vllm"
    log "INFO" "Service logs: journalctl -u vllm -f"
    log "INFO" "Health check: curl http://localhost:8000/health"
    log "INFO" "API docs: http://localhost:8000/docs"
    log "INFO" "Dashboard: http://localhost:8080"
    echo
}

# Main function
main() {
    log "INFO" "Starting vLLM Kimi Model Deployment..."
    
    check_permissions
    check_prerequisites
    check_system_resources
    stop_existing_service
    cleanup_old_processes
    setup_environment
    validate_configuration
    start_service
    start_monitoring
    verify_deployment
    print_status
    
    log "SUCCESS" "vLLM Kimi Model Deployment completed successfully!"
    log "INFO" "Big Mama (368GB) is now serving at http://localhost:8000"
}

# Handle script interruption
trap 'log "ERROR" "Deployment interrupted"; exit 1' INT TERM

# Run main function
main "$@"