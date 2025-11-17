#!/bin/bash

# VLLM Kimi Model Deployment and Monitoring Script
# This script handles the complete deployment and monitoring of the Kimi model with vLLM

set -e

# Configuration
DEPLOY_DIR="/Users/zhangjiawei/Documents/flowAI"
VLLM_ENV="/media/the-architect/DATA1/kimi-deploy/vllm-env"
MODEL_PATH="/media/the-architect/DATA1/kimi-deploy/kimi-model"
LOG_FILE="/tmp/vllm_kimi_deploy.log"
PID_FILE="/tmp/vllm_kimi.pid"
METRICS_FILE="/tmp/vllm_metrics.json"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[$(date '+%Y-%m-%d %H:%M:%S')] ERROR:${NC} $1" | tee -a "$LOG_FILE"
}

success() {
    echo -e "${GREEN}[$(date '+%Y-%m-%d %H:%M:%S')] SUCCESS:${NC} $1" | tee -a "$LOG_FILE"
}

warning() {
    echo -e "${YELLOW}[$(date '+%Y-%m-%d %H:%M:%S')] WARNING:${NC} $1" | tee -a "$LOG_FILE"
}

# Check dependencies
check_dependencies() {
    log "Checking dependencies..."
    
    # Check if virtual environment exists
    if [[ ! -d "$VLLM_ENV" ]]; then
        error "Virtual environment not found at $VLLM_ENV"
        return 1
    fi
    
    # Check if model exists
    if [[ ! -f "$MODEL_PATH" ]]; then
        error "Model file not found at $MODEL_PATH"
        return 1
    fi
    
    # Check if vLLM is installed
    if ! "$VLLM_ENV/bin/python" -c "import vllm" 2>/dev/null; then
        error "vLLM is not installed in the virtual environment"
        return 1
    fi
    
    # Check if required Python packages are available
    local required_packages=("fastapi" "uvicorn" "pydantic")
    for package in "${required_packages[@]}"; do
        if ! "$VLLM_ENV/bin/python" -c "import $package" 2>/dev/null; then
            error "Required package $package is not installed"
            return 1
        fi
    done
    
    success "All dependencies check passed"
    return 0
}

# Check system resources
check_resources() {
    log "Checking system resources..."
    
    # Check available memory
    local available_memory=$(free -g | awk 'NR==2{printf "%.0f", $7}')
    if [[ $available_memory -lt 8 ]]; then
        warning "Available memory is less than 8GB (${available_memory}GB)"
    fi
    
    # Check GPU availability
    if command -v nvidia-smi &> /dev/null; then
        local gpu_memory=$(nvidia-smi --query-gpu=memory.free --format=csv,noheader,nounits | head -n1)
        if [[ $gpu_memory -lt 8000 ]]; then
            warning "GPU memory is less than 8GB (${gpu_memory}MB)"
        fi
        success "GPU detected with ${gpu_memory}MB free memory"
    else
        warning "No NVIDIA GPU detected, running on CPU (performance will be limited)"
    fi
    
    # Check disk space
    local available_disk=$(df -BG "$DEPLOY_DIR" | awk 'NR==2{print $4}' | sed 's/G//')
    if [[ $available_disk -lt 5 ]]; then
        warning "Available disk space is less than 5GB (${available_disk}GB)"
    fi
    
    success "System resources check completed"
}

# Create deployment configuration
create_deployment_config() {
    log "Creating deployment configuration..."
    
    cat > "$DEPLOY_DIR/deployment_config.json" << EOF
{
    "model_path": "$MODEL_PATH",
    "model_name": "kimi-8b-gguf",
    "host": "0.0.0.0",
    "port": 8000,
    "max_model_len": 8192,
    "gpu_memory_utilization": 0.85,
    "tensor_parallel_size": 1,
    "pipeline_parallel_size": 1,
    "enable_prefix_caching": true,
    "swap_space": 8,
    "max_num_batched_tokens": 8192,
    "max_num_seqs": 512,
    "quantization": "gguf",
    "log_level": "INFO",
    "enable_chunked_prefill": true,
    "block_size": 16,
    "disable_log_stats": false
}
EOF
    
    success "Deployment configuration created"
}

# Start vLLM service
start_vllm_service() {
    log "Starting vLLM service..."
    
    # Check if service is already running
    if [[ -f "$PID_FILE" ]] && kill -0 $(cat "$PID_FILE") 2>/dev/null; then
        warning "vLLM service is already running with PID $(cat "$PID_FILE")"
        return 0
    fi
    
    # Activate virtual environment
    source "$VLLM_ENV/bin/activate"
    
    # Start the service in background
    log "Starting vLLM engine..."
    nohup "$VLLM_ENV/bin/python" "$DEPLOY_DIR/deploy_kimi.py" > "$LOG_FILE" 2>&1 &
    local pid=$!
    
    # Save PID
    echo $pid > "$PID_FILE"
    
    log "vLLM service started with PID $pid"
    
    # Wait for service to start
    log "Waiting for service to start..."
    local attempts=0
    local max_attempts=30
    
    while [[ $attempts -lt $max_attempts ]]; do
        if curl -s -f http://localhost:8000/health > /dev/null 2>&1; then
            success "vLLM service is healthy and ready!"
            return 0
        fi
        
        attempts=$((attempts + 1))
        log "Attempt $attempts/$max_attempts - waiting for service..."
        sleep 2
    done
    
    error "vLLM service failed to start within $max_attempts attempts"
    return 1
}

# Monitor service health
monitor_service() {
    log "Monitoring service health..."
    
    while true; do
        if curl -s -f http://localhost:8000/health > /dev/null 2>&1; then
            local metrics=$(curl -s http://localhost:8000/metrics 2>/dev/null || echo "{}")
            echo "$metrics" > "$METRICS_FILE"
            
            # Log basic metrics
            local status=$(echo "$metrics" | jq -r '.status // "unknown"' 2>/dev/null || echo "unknown")
            local model=$(echo "$metrics" | jq -r '.model // "unknown"' 2>/dev/null || echo "unknown")
            
            log "Service is healthy - Status: $status, Model: $model"
        else
            error "Service health check failed"
            
            # Check if process is still running
            if [[ -f "$PID_FILE" ]] && kill -0 $(cat "$PID_FILE") 2>/dev/null; then
                warning "Process is running but not responding to health checks"
            else
                error "Process is not running - attempting restart"
                start_vllm_service
            fi
        fi
        
        sleep 30  # Check every 30 seconds
    done
}

# Stop vLLM service
stop_vllm_service() {
    log "Stopping vLLM service..."
    
    if [[ -f "$PID_FILE" ]]; then
        local pid=$(cat "$PID_FILE")
        if kill -0 $pid 2>/dev/null; then
            log "Stopping process with PID $pid"
            kill -TERM $pid
            
            # Wait for graceful shutdown
            local attempts=0
            while [[ $attempts -lt 10 ]] && kill -0 $pid 2>/dev/null; do
                sleep 1
                attempts=$((attempts + 1))
            done
            
            # Force kill if still running
            if kill -0 $pid 2>/dev/null; then
                warning "Force killing process $pid"
                kill -KILL $pid
            fi
            
            rm -f "$PID_FILE"
            success "vLLM service stopped"
        else
            warning "Process $pid is not running"
            rm -f "$PID_FILE"
        fi
    else
        warning "No PID file found"
    fi
}

# Generate systemd service
install_systemd_service() {
    log "Installing systemd service..."
    
    sudo cp "$DEPLOY_DIR/vllm-kimi.service" /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable vllm-kimi.service
    
    success "Systemd service installed"
}

# Test the deployment
test_deployment() {
    log "Testing deployment..."
    
    # Wait for service to be ready
    local attempts=0
    local max_attempts=10
    
    while [[ $attempts -lt $max_attempts ]]; do
        if curl -s -f http://localhost:8000/health > /dev/null 2>&1; then
            break
        fi
        attempts=$((attempts + 1))
        sleep 3
    done
    
    if [[ $attempts -eq $max_attempts ]]; then
        error "Service is not ready for testing"
        return 1
    fi
    
    # Test basic endpoint
    log "Testing basic endpoint..."
    local response=$(curl -s http://localhost:8000/)
    if [[ $? -eq 0 ]]; then
        success "Basic endpoint test passed: $response"
    else
        error "Basic endpoint test failed"
        return 1
    fi
    
    # Test health endpoint
    log "Testing health endpoint..."
    local health_response=$(curl -s http://localhost:8000/health)
    if [[ $? -eq 0 ]]; then
        success "Health endpoint test passed: $health_response"
    else
        error "Health endpoint test failed"
        return 1
    fi
    
    # Test chat completion
    log "Testing chat completion..."
    local chat_response=$(curl -s -X POST http://localhost:8000/v1/chat/completions \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [
                {"role": "user", "content": "Hello, how are you?"}
            ],
            "temperature": 0.7,
            "max_tokens": 50
        }')
    
    if [[ $? -eq 0 ]]; then
        success "Chat completion test passed"
        log "Response: ${chat_response:0:200}..."
    else
        error "Chat completion test failed"
        return 1
    fi
    
    success "All deployment tests passed!"
}

# Show usage information
show_usage() {
    echo "Usage: $0 {start|stop|restart|status|test|monitor|install}"
    echo ""
    echo "Commands:"
    echo "  start   - Start the vLLM service"
    echo "  stop    - Stop the vLLM service"
    echo "  restart - Restart the vLLM service"
    echo "  status  - Show service status"
    echo "  test    - Test the deployment"
    echo "  monitor - Monitor service health"
    echo "  install - Install systemd service"
    echo ""
    echo "Examples:"
    echo "  $0 start"
    echo "  $0 test"
    echo "  $0 monitor"
}

# Show status
show_status() {
    if [[ -f "$PID_FILE" ]] && kill -0 $(cat "$PID_FILE") 2>/dev/null; then
        local pid=$(cat "$PID_FILE")
        log "vLLM service is running with PID $pid"
        
        # Check health
        if curl -s -f http://localhost:8000/health > /dev/null 2>&1; then
            success "Service is healthy"
        else
            warning "Service is running but not responding to health checks"
        fi
    else
        error "vLLM service is not running"
    fi
}

# Main function
main() {
    case "$1" in
        start)
            check_dependencies && check_resources && create_deployment_config && start_vllm_service
            ;;
        stop)
            stop_vllm_service
            ;;
        restart)
            stop_vllm_service
            sleep 2
            check_dependencies && check_resources && create_deployment_config && start_vllm_service
            ;;
        status)
            show_status
            ;;
        test)
            test_deployment
            ;;
        monitor)
            monitor_service
            ;;
        install)
            install_systemd_service
            ;;
        *)
            show_usage
            exit 1
            ;;
    esac
}

# Make script executable
chmod +x "$0"

# Run main function with all arguments
main "$@"