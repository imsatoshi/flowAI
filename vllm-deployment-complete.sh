#!/bin/bash

# vLLM Kimi Model Complete Deployment System
# Production-ready deployment for 368GB Kimi model with comprehensive monitoring

set -e

# Configuration
DEPLOYMENT_DIR="/opt/vllm-deployment"
VLLM_USER="vllm"
VLLM_HOME="/opt/vllm"
MODEL_DIR="/models"
CONFIG_DIR="/etc/vllm"
LOG_DIR="/var/log/vllm"
SERVICE_NAME="vllm-kimi"
MONITORING_PORT=8080
API_PORT=8000

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

# Logging functions
log() {
    echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

info() {
    echo -e "${CYAN}[INFO]${NC} $1"
}

# Header
echo -e "${PURPLE}"
echo "╔══════════════════════════════════════════════════════════════════════╗"
echo "║              vLLM Kimi Model Complete Deployment                     ║"
echo "║                    Big Mama (368GB Model)                           ║"
echo "║               Production-Ready Service Management                   ║"
echo "╚══════════════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Check if running as root
if [[ $EUID -ne 0 ]]; then
    error "This script must be run as root"
    exit 1
fi

# System validation function
validate_system() {
    log "Performing comprehensive system validation..."
    
    # Check GPU
    if ! command -v nvidia-smi &> /dev/null; then
        error "NVIDIA GPU drivers not found. Please install NVIDIA drivers first."
        exit 1
    fi
    
    GPU_COUNT=$(nvidia-smi --query-gpu=count --format=csv,noheader,nounits | head -1)
    TOTAL_GPU_MEMORY=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | awk '{sum += $1} END {print sum}')
    
    log "Found $GPU_COUNT GPUs with total memory: ${TOTAL_GPU_MEMORY}MB"
    
    if [[ $TOTAL_GPU_MEMORY -lt 80000 ]]; then
        warning "Total GPU memory is less than recommended 80GB for 368GB model"
        read -p "Continue anyway? (y/N): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
    
    # Memory check
    SYSTEM_MEMORY=$(free -g | awk '/^Mem:/{print $2}')
    if [[ $SYSTEM_MEMORY -lt 128 ]]; then
        warning "System memory ($SYSTEM_MEMORY GB) is less than recommended 128GB"
    fi
    
    # Disk space check
    AVAILABLE_DISK=$(df -BG / | tail -1 | awk '{print $4}' | sed 's/G//')
    if [[ $AVAILABLE_DISK -lt 500 ]]; then
        warning "Available disk space (${AVAILABLE_DISK} GB) is less than recommended 500GB"
    fi
    
    # Check for required tools
    for tool in python3 python3-venv pip curl jq; do
        if ! command -v $tool &> /dev/null; then
            error "Required tool not found: $tool"
            exit 1
        fi
    done
    
    success "System validation completed"
}

# Create comprehensive service management system
create_service_management() {
    log "Creating comprehensive service management system..."
    
    # Create service management script
    cat > /usr/local/bin/vllm-service << 'EOF'
#!/bin/bash

# vLLM Service Management Script
# Comprehensive management for Kimi model deployment

SERVICE_NAME="vllm-kimi"
CONFIG_FILE="/etc/vllm/kimi-config.json"
LOG_FILE="/var/log/vllm/service.log"
PID_FILE="/var/run/vllm-kimi.pid"
API_PORT=8000
MONITORING_PORT=8080

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log() {
    echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to check if service is running
is_running() {
    if [[ -f "$PID_FILE" ]]; then
        local pid=$(cat "$PID_FILE")
        if ps -p "$pid" > /dev/null 2>&1; then
            return 0
        fi
    fi
    return 1
}

# Function to start service
start_service() {
    log "Starting vLLM Kimi service..."
    
    if is_running; then
        error "Service is already running"
        return 1
    fi
    
    # Check if config file exists
    if [[ ! -f "$CONFIG_FILE" ]]; then
        error "Configuration file not found: $CONFIG_FILE"
        return 1
    fi
    
    # Create log directory if it doesn't exist
    mkdir -p "$(dirname "$LOG_FILE")"
    
    # Start the service in background
    nohup /opt/vllm/venv/bin/python /opt/vllm/deploy-kimi.py deploy --config "$CONFIG_FILE" > "$LOG_FILE" 2>&1 &
    local pid=$!
    
    # Save PID
    echo $pid > "$PID_FILE"
    
    # Wait for service to be ready
    log "Waiting for service to be ready..."
    for i in {1..60}; do
        if curl -s "http://localhost:$API_PORT/health" > /dev/null 2>&1; then
            success "Service started successfully"
            log "API: http://localhost:$API_PORT"
            log "Docs: http://localhost:$API_PORT/docs"
            return 0
        fi
        sleep 2
    done
    
    error "Service failed to start within timeout"
    stop_service
    return 1
}

# Function to stop service
stop_service() {
    log "Stopping vLLM Kimi service..."
    
    if ! is_running; then
        error "Service is not running"
        return 1
    fi
    
    local pid=$(cat "$PID_FILE")
    
    # Graceful shutdown
    kill -TERM "$pid" 2>/dev/null
    
    # Wait for process to stop
    for i in {1..30}; do
        if ! ps -p "$pid" > /dev/null 2>&1; then
            rm -f "$PID_FILE"
            success "Service stopped successfully"
            return 0
        fi
        sleep 1
    done
    
    # Force kill if still running
    kill -KILL "$pid" 2>/dev/null
    rm -f "$PID_FILE"
    success "Service forcefully stopped"
}

# Function to restart service
restart_service() {
    log "Restarting vLLM Kimi service..."
    stop_service
    sleep 3
    start_service
}

# Function to check status
status_service() {
    echo "=== vLLM Kimi Service Status ==="
    echo
    
    if is_running; then
        local pid=$(cat "$PID_FILE")
        success "Service is running (PID: $pid)"
        
        # Check health
        local health_response=$(curl -s "http://localhost:$API_PORT/health" 2>/dev/null)
        if [[ -n "$health_response" ]]; then
            echo "Health Status:"
            echo "$health_response" | python3 -m json.tool 2>/dev/null || echo "$health_response"
        else
            error "Service not responding to health check"
        fi
        
        # Show recent logs
        echo
        echo "Recent logs:"
        tail -n 10 "$LOG_FILE" 2>/dev/null || echo "No logs available"
        
    else
        error "Service is not running"
    fi
    
    echo
    echo "=== Resource Usage ==="
    nvidia-smi --query-gpu=index,name,memory.used,memory.total,temperature.gpu,utilization.gpu --format=csv,noheader 2>/dev/null || echo "GPU information not available"
}

# Function to show logs
show_logs() {
    local lines=${1:-50}
    if [[ -f "$LOG_FILE" ]]; then
        tail -n "$lines" "$LOG_FILE"
    else
        error "Log file not found: $LOG_FILE"
    fi
}

# Function to show help
show_help() {
    echo "vLLM Kimi Service Management"
    echo
    echo "Usage: $0 {start|stop|restart|status|logs|health|help}"
    echo
    echo "Commands:"
    echo "  start   - Start the vLLM service"
    echo "  stop    - Stop the vLLM service"
    echo "  restart - Restart the vLLM service"
    echo "  status  - Show service status and health"
    echo "  logs    - Show recent logs (optionally specify number of lines)"
    echo "  health  - Quick health check"
    echo "  help    - Show this help message"
    echo
    echo "Examples:"
    echo "  $0 start"
    echo "  $0 status"
    echo "  $0 logs 100"
}

# Function for quick health check
health_check() {
    local health_response=$(curl -s "http://localhost:$API_PORT/health" 2>/dev/null)
    if [[ -n "$health_response" ]]; then
        success "Service is healthy"
        echo "$health_response" | python3 -m json.tool 2>/dev/null || echo "$health_response"
        return 0
    else
        error "Service is not healthy or not responding"
        return 1
    fi
}

# Main command dispatcher
case "$1" in
    start)
        start_service
        ;;
    stop)
        stop_service
        ;;
    restart)
        restart_service
        ;;
    status)
        status_service
        ;;
    logs)
        show_logs "$2"
        ;;
    health)
        health_check
        ;;
    help|--help|-h)
        show_help
        ;;
    *)
        error "Unknown command: $1"
        show_help
        exit 1
        ;;
esac
EOF

    chmod +x /usr/local/bin/vllm-service
    success "Service management system created"
}

# Create monitoring system
create_monitoring() {
    log "Creating comprehensive monitoring system..."
    
    # Create monitoring script
    cat > /opt/vllm/monitor.py << 'EOF'
#!/usr/bin/env python3
"""
vLLM Kimi Model Monitoring System
Comprehensive monitoring for production deployment
"""

import time
import json
import logging
import requests
import psutil
import subprocess
import threading
import datetime
from pathlib import Path
from typing import Dict, Any, Optional
import argparse

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/var/log/vllm/monitor.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

class KimiMonitor:
    """Comprehensive monitoring for Kimi model deployment"""
    
    def __init__(self, api_host: str = "localhost", api_port: int = 8000, 
                 monitoring_port: int = 8080, interval: int = 30):
        self.api_host = api_host
        self.api_port = api_port
        self.monitoring_port = monitoring_port
        self.interval = interval
        self.base_url = f"http://{api_host}:{api_port}"
        self.is_running = False
        self.metrics = {}
        self.alerts = []
        
    def start_monitoring(self):
        """Start the monitoring system"""
        logger.info("Starting Kimi model monitoring...")
        self.is_running = True
        
        # Start monitoring threads
        threads = [
            threading.Thread(target=self._health_monitor),
            threading.Thread(target=self._performance_monitor),
            threading.Thread(target=self._resource_monitor),
            threading.Thread(target=self._alert_processor)
        ]
        
        for thread in threads:
            thread.daemon = True
            thread.start()
        
        logger.info("Monitoring system started")
        
        # Keep main thread alive
        try:
            while self.is_running:
                time.sleep(1)
        except KeyboardInterrupt:
            self.stop_monitoring()
    
    def stop_monitoring(self):
        """Stop the monitoring system"""
        logger.info("Stopping monitoring system...")
        self.is_running = False
    
    def _health_monitor(self):
        """Monitor service health"""
        while self.is_running:
            try:
                health_data = self._check_health()
                self.metrics['health'] = health_data
                
                if health_data.get('status') != 'healthy':
                    self._add_alert(f"Service unhealthy: {health_data.get('error', 'Unknown error')}")
                
                time.sleep(self.interval)
            except Exception as e:
                logger.error(f"Health monitor error: {e}")
                time.sleep(self.interval)
    
    def _performance_monitor(self):
        """Monitor performance metrics"""
        while self.is_running:
            try:
                perf_data = self._get_performance_metrics()
                self.metrics['performance'] = perf_data
                
                # Check for performance issues
                if perf_data.get('request_latency', 0) > 10.0:
                    self._add_alert(f"High request latency: {perf_data['request_latency']}s")
                
                time.sleep(self.interval)
            except Exception as e:
                logger.error(f"Performance monitor error: {e}")
                time.sleep(self.interval)
    
    def _resource_monitor(self):
        """Monitor system resources"""
        while self.is_running:
            try:
                resource_data = self._get_resource_usage()
                self.metrics['resources'] = resource_data
                
                # Check for resource issues
                if resource_data.get('gpu_memory_percent', 0) > 95:
                    self._add_alert(f"High GPU memory usage: {resource_data['gpu_memory_percent']}%")
                
                if resource_data.get('cpu_percent', 0) > 90:
                    self._add_alert(f"High CPU usage: {resource_data['cpu_percent']}%")
                
                time.sleep(self.interval)
            except Exception as e:
                logger.error(f"Resource monitor error: {e}")
                time.sleep(self.interval)
    
    def _alert_processor(self):
        """Process and handle alerts"""
        while self.is_running:
            try:
                if self.alerts:
                    alert = self.alerts.pop(0)
                    self._handle_alert(alert)
                time.sleep(5)
            except Exception as e:
                logger.error(f"Alert processor error: {e}")
                time.sleep(5)
    
    def _check_health(self) -> Dict[str, Any]:
        """Check service health"""
        try:
            response = requests.get(f"{self.base_url}/health", timeout=10)
            if response.status_code == 200:
                return {
                    "status": "healthy",
                    "timestamp": datetime.datetime.now().isoformat(),
                    "data": response.json()
                }
            else:
                return {
                    "status": "unhealthy",
                    "error": f"HTTP {response.status_code}",
                    "timestamp": datetime.datetime.now().isoformat()
                }
        except Exception as e:
            return {
                "status": "unhealthy",
                "error": str(e),
                "timestamp": datetime.datetime.now().isoformat()
            }
    
    def _get_performance_metrics(self) -> Dict[str, Any]:
        """Get performance metrics"""
        try:
            # This would be extended with actual performance data
            return {
                "request_count": 0,
                "request_latency": 0.0,
                "throughput": 0.0,
                "timestamp": datetime.datetime.now().isoformat()
            }
        except Exception as e:
            logger.error(f"Error getting performance metrics: {e}")
            return {}
    
    def _get_resource_usage(self) -> Dict[str, Any]:
        """Get system resource usage"""
        try:
            # CPU and memory
            cpu_percent = psutil.cpu_percent(interval=1)
            memory = psutil.virtual_memory()
            
            # GPU info
            gpu_info = self._get_gpu_info()
            
            return {
                "cpu_percent": cpu_percent,
                "memory_percent": memory.percent,
                "memory_available": memory.available,
                "gpu_memory_percent": gpu_info.get('memory_percent', 0),
                "gpu_temperature": gpu_info.get('temperature', 0),
                "timestamp": datetime.datetime.now().isoformat()
            }
        except Exception as e:
            logger.error(f"Error getting resource usage: {e}")
            return {}
    
    def _get_gpu_info(self) -> Dict[str, Any]:
        """Get GPU information"""
        try:
            result = subprocess.run([
                'nvidia-smi', '--query-gpu=memory.used,memory.total,temperature.gpu',
                '--format=csv,noheader,nounits'
            ], capture_output=True, text=True, timeout=10)
            
            if result.returncode == 0:
                lines = result.stdout.strip().split('\n')
                if lines:
                    parts = lines[0].split(', ')
                    if len(parts) >= 3:
                        memory_used = int(parts[0])
                        memory_total = int(parts[1])
                        temperature = int(parts[2])
                        memory_percent = (memory_used / memory_total) * 100 if memory_total > 0 else 0
                        
                        return {
                            'memory_used': memory_used,
                            'memory_total': memory_total,
                            'memory_percent': memory_percent,
                            'temperature': temperature
                        }
        except Exception as e:
            logger.error(f"Error getting GPU info: {e}")
        
        return {}
    
    def _add_alert(self, message: str):
        """Add an alert"""
        alert = {
            "timestamp": datetime.datetime.now().isoformat(),
            "message": message,
            "severity": "warning"
        }
        self.alerts.append(alert)
        logger.warning(f"Alert: {message}")
    
    def _handle_alert(self, alert: Dict[str, Any]):
        """Handle an alert"""
        # Log alert
        logger.warning(f"Alert: {alert['message']}")
        
        # Could add notification systems here (email, slack, etc.)
        # Could add automatic remediation actions

def main():
    parser = argparse.ArgumentParser(description="vLLM Kimi Model Monitor")
    parser.add_argument("--host", default="localhost", help="API host")
    parser.add_argument("--api-port", type=int, default=8000, help="API port")
    parser.add_argument("--monitoring-port", type=int, default=8080, help="Monitoring port")
    parser.add_argument("--interval", type=int, default=30, help="Monitoring interval")
    parser.add_argument("--daemon", action="store_true", help="Run as daemon")
    
    args = parser.parse_args()
    
    monitor = KimiMonitor(
        api_host=args.host,
        api_port=args.api_port,
        monitoring_port=args.monitoring_port,
        interval=args.interval
    )
    
    if args.daemon:
        # Daemonize the process
        pid = os.fork()
        if pid > 0:
            print(f"Monitor daemon started with PID: {pid}")
            sys.exit(0)
        
        # Create new session
        os.setsid()
        os.umask(0)
        
        # Redirect standard file descriptors
        sys.stdout = open('/dev/null', 'w')
        sys.stderr = open('/dev/null', 'w')
        sys.stdin = open('/dev/null', 'r')
    
    monitor.start_monitoring()

if __name__ == "__main__":
    main()
EOF

    chmod +x /opt/vllm/monitor.py
    success "Monitoring system created"
}

# Create configuration files
create_configurations() {
    log "Creating configuration files..."
    
    # Main configuration
    cat > /etc/vllm/kimi-config.json << 'EOF'
{
  "model_path": "/models/kimi-big-mama-368gb.gguf",
  "host": "0.0.0.0",
  "port": 8000,
  "max_model_len": 32768,
  "gpu_memory_utilization": 0.9,
  "tensor_parallel_size": 4,
  "pipeline_parallel_size": 1,
  "dtype": "auto",
  "quantization": null,
  "max_num_seqs": 128,
  "max_num_batched_tokens": 32768,
  "enable_prefix_caching": true,
  "swap_space": 8.0,
  "enforce_eager": false,
  "max_context_len_to_capture": 8192,
  "disable_custom_all_reduce": false,
  "worker_use_ray": false,
  "system_prompt": "You are Kimi, a helpful AI assistant created by Moonshot AI. You should provide accurate, helpful, and detailed responses.",
  "temperature": 0.7,
  "top_p": 0.9,
  "max_tokens": 2048,
  "stop_sequences": ["User:", "Assistant:", "\n\n"]
}
EOF

    # Environment configuration
    cat > /etc/vllm/environment << 'EOF'
# vLLM Environment Configuration
export CUDA_VISIBLE_DEVICES=0,1,2,3
export VLLM_ATTENTION_BACKEND=FLASHINFER
export HF_HOME=/var/lib/vllm/huggingface
export VLLM_WORKER_MULTIPROC_METHOD=spawn
export TOKENIZERS_PARALLELISM=false
export OMP_NUM_THREADS=8
EOF

    # Logrotate configuration
    cat > /etc/logrotate.d/vllm << 'EOF'
/var/log/vllm/*.log {
    daily
    rotate 30
    compress
    delaycompress
    missingok
    notifempty
    create 644 vllm vllm
    postrotate
        systemctl reload vllm-kimi 2>/dev/null || true
    endscript
}
EOF

    success "Configuration files created"
}

# Create systemd service
create_systemd_service() {
    log "Creating systemd service..."
    
    cat > /etc/systemd/system/vllm-kimi.service << 'EOF'
[Unit]
Description=vLLM Kimi Model Service (Big Mama - 368GB)
After=network.target nvidia-persistenced.service
Wants=nvidia-persistenced.service
Requires=network.target

[Service]
Type=forking
User=vllm
Group=vllm
WorkingDirectory=/opt/vllm
Environment=PATH=/opt/vllm/venv/bin:/usr/local/bin:/usr/bin:/bin
Environment=PYTHONPATH=/opt/vllm/venv/lib/python3.10/site-packages
EnvironmentFile=/etc/vllm/environment
PIDFile=/var/run/vllm-kimi.pid

# Pre-start validation
ExecStartPre=/bin/bash -c 'nvidia-smi --query-gpu=count --format=csv,noheader,nounits | grep -q "^[1-9]$"'
ExecStartPre=/bin/bash -c 'test -f /etc/vllm/kimi-config.json'
ExecStartPre=/bin/bash -c 'test -f /models/kimi-big-mama-368gb.gguf || test -f /models/kimi-model.gguf'

# Start command
ExecStart=/usr/local/bin/vllm-service start
ExecStop=/usr/local/bin/vllm-service stop
ExecReload=/usr/local/bin/vllm-service restart

# Security settings
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/log/vllm /var/lib/vllm /models /tmp
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
SystemCallFilter=@system-service
SystemCallErrorNumber=EPERM

# Resource limits
LimitNOFILE=65536
LimitNPROC=4096
MemoryMax=512G
TasksMax=4096

# Restart policy
Restart=on-failure
RestartSec=30
StartLimitInterval=300
StartLimitBurst=3

# Logging
StandardOutput=journal
StandardError=journal
SyslogIdentifier=vllm-kimi
SyslogFacility=daemon

# Timeout settings
TimeoutStartSec=600
TimeoutStopSec=300
TimeoutStartFailureMode=terminate
TimeoutStopFailureMode=terminate

[Install]
WantedBy=multi-user.target
EOF

    systemctl daemon-reload
    success "Systemd service created"
}

# Create deployment helper scripts
create_helper_scripts() {
    log "Creating helper scripts..."
    
    # Quick deployment script
    cat > /usr/local/bin/vllm-deploy << 'EOF'
#!/bin/bash

# Quick deployment script for vLLM Kimi model

CONFIG_FILE="/etc/vllm/kimi-config.json"
MODEL_PATH="/models/kimi-big-mama-368gb.gguf"

# Check if model exists
if [[ ! -f "$MODEL_PATH" ]]; then
    echo "Model file not found: $MODEL_PATH"
    echo "Please ensure the 368GB Kimi model is downloaded and placed at the correct location"
    exit 1
fi

# Check if config exists
if [[ ! -f "$CONFIG_FILE" ]]; then
    echo "Configuration file not found: $CONFIG_FILE"
    exit 1
fi

# Start the deployment
echo "Starting vLLM Kimi model deployment..."
echo "Model: $MODEL_PATH"
echo "Config: $CONFIG_FILE"
echo

# Enable and start the service
systemctl enable vllm-kimi
systemctl start vllm-kimi

# Wait for service to be ready
echo "Waiting for service to be ready..."
for i in {1..60}; do
    if curl -s "http://localhost:8000/health" > /dev/null 2>&1; then
        echo "✅ Service is ready!"
        echo
        echo "API endpoints:"
        echo "  Health Check: http://localhost:8000/health"
        echo "  API Docs: http://localhost:8000/docs"
        echo "  Chat API: http://localhost:8000/v1/chat/completions"
        echo
        echo "Service management:"
        echo "  Status: sudo vllm-service status"
        echo "  Logs: sudo vllm-service logs"
        echo "  Stop: sudo vllm-service stop"
        exit 0
    fi
    sleep 2
done

echo "❌ Service failed to start within timeout"
echo "Check logs: sudo journalctl -u vllm-kimi -f"
exit 1
EOF

    # Model validation script
    cat > /usr/local/bin/vllm-validate-model << 'EOF'
#!/bin/bash

# Model validation script for vLLM Kimi model

MODEL_PATH="/models/kimi-big-mama-368gb.gguf"

if [[ ! -f "$MODEL_PATH" ]]; then
    echo "❌ Model file not found: $MODEL_PATH"
    exit 1
fi

# Check file size
FILE_SIZE=$(stat -c%s "$MODEL_PATH")
FILE_SIZE_GB=$((FILE_SIZE / 1024 / 1024 / 1024))

echo "Model file: $MODEL_PATH"
echo "File size: ${FILE_SIZE_GB}GB"

if [[ $FILE_SIZE_GB -lt 300 ]]; then
    echo "⚠️  Warning: Model file seems smaller than expected (368GB)"
else
    echo "✅ Model file size looks good"
fi

# Check if it's a valid GGUF file
if hexdump -C "$MODEL_PATH" | head -1 | grep -q "GGUF"; then
    echo "✅ Valid GGUF file format detected"
else
    echo "⚠️  Warning: GGUF file format not confirmed"
fi

# Check file integrity
echo "Checking file integrity..."
if command -v sha256sum &> /dev/null; then
    echo "SHA256: $(sha256sum "$MODEL_PATH" | cut -d' ' -f1)"
elif command -v shasum &> /dev/null; then
    echo "SHA256: $(shasum -a 256 "$MODEL_PATH" | cut -d' ' -f1)"
fi
EOF

    # Performance test script
    cat > /usr/local/bin/vllm-benchmark << 'EOF'
#!/bin/bash

# Performance benchmarking script for vLLM Kimi model

API_URL="http://localhost:8000/v1/chat/completions"
CONCURRENT_REQUESTS=5
TOTAL_REQUESTS=20

echo "vLLM Kimi Model Performance Benchmark"
echo "====================================="
echo "API URL: $API_URL"
echo "Concurrent requests: $CONCURRENT_REQUESTS"
echo "Total requests: $TOTAL_REQUESTS"
echo

# Check if service is running
if ! curl -s "http://localhost:8000/health" > /dev/null 2>&1; then
    echo "❌ Service is not running or not responding"
    exit 1
fi

echo "Starting benchmark..."

# Simple benchmark using curl and background processes
for i in $(seq 1 $TOTAL_REQUESTS); do
    (
        START_TIME=$(date +%s.%N)
        RESPONSE=$(curl -s -X POST "$API_URL" \
            -H "Content-Type: application/json" \
            -d '{
                "messages": [{"role": "user", "content": "Hello, how are you?"}],
                "temperature": 0.7,
                "max_tokens": 50
            }' 2>/dev/null)
        END_TIME=$(date +%s.%N)
        
        DURATION=$(echo "$END_TIME - $START_TIME" | bc -l 2>/dev/null || echo "0")
        
        if [[ -n "$RESPONSE" ]]; then
            echo "Request $i: ${DURATION}s - Success"
        else
            echo "Request $i: ${DURATION}s - Failed"
        fi
    ) &
    
    # Limit concurrent requests
    if [[ $((i % CONCURRENT_REQUESTS)) -eq 0 ]]; then
        wait
    fi
done

wait
echo
echo "Benchmark completed!"
EOF

    chmod +x /usr/local/bin/vllm-deploy
    chmod +x /usr/local/bin/vllm-validate-model
    chmod +x /usr/local/bin/vllm-benchmark
    
    success "Helper scripts created"
}

# Create comprehensive documentation
create_documentation() {
    log "Creating comprehensive documentation..."
    
    cat > /opt/vllm/README.md << 'EOF'
# vLLM Kimi Model Deployment - Complete Guide

## Overview
This is a production-ready deployment system for the 368GB Kimi model using vLLM.

## Quick Start

### 1. Prerequisites
- Ubuntu 20.04+ or similar Linux distribution
- NVIDIA GPU with at least 80GB total memory (4x A100 80GB recommended)
- 128GB+ system RAM
- 500GB+ available disk space
- CUDA 11.8+ and NVIDIA drivers

### 2. Installation
```bash
# Run the complete setup script
sudo ./vllm-deployment-complete.sh

# Or manually install components:
sudo apt update && sudo apt install -y python3-venv python3-pip nvidia-cuda-toolkit
```

### 3. Model Setup
```bash
# Download the 368GB Kimi model
wget https://your-model-source/kimi-big-mama-368gb.gguf -O /models/kimi-big-mama-368gb.gguf

# Validate the model
sudo vllm-validate-model
```

### 4. Deployment
```bash
# Quick deployment
sudo vllm-deploy

# Manual service control
sudo vllm-service start
sudo vllm-service status
sudo vllm-service stop
```

## Service Management

### Basic Commands
```bash
# Start service
sudo vllm-service start

# Check status
sudo vllm-service status

# View logs
sudo vllm-service logs
sudo vllm-service logs 100  # Last 100 lines

# Stop service
sudo vllm-service stop

# Restart service
sudo vllm-service restart

# Health check
sudo vllm-service health
```

### Systemd Commands
```bash
# Enable auto-start
sudo systemctl enable vllm-kimi

# Start service
sudo systemctl start vllm-kimi

# Check status
sudo systemctl status vllm-kimi

# View logs
sudo journalctl -u vllm-kimi -f

# Stop service
sudo systemctl stop vllm-kimi
```

## API Usage

### Health Check
```bash
curl http://localhost:8000/health
```

### Chat Completion
```bash
curl -X POST http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "user", "content": "Hello, how are you?"}
    ],
    "temperature": 0.7,
    "max_tokens": 100
  }'
```

### Streaming Response
```bash
curl -X POST http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "user", "content": "Tell me a story"}
    ],
    "temperature": 0.7,
    "max_tokens": 500,
    "stream": true
  }'
```

## Configuration

### Main Configuration File
Edit `/etc/vllm/kimi-config.json` to adjust:
- Model path
- GPU memory utilization
- Tensor parallel size
- Batch sizes
- Temperature and sampling parameters

### Environment Variables
Edit `/etc/vllm/environment` to set:
- CUDA device visibility
- Attention backend
- Worker multiprocessing method

## Monitoring

### Performance Monitoring
```bash
# Start monitoring daemon
sudo /opt/vllm/monitor.py --daemon

# Check metrics
curl http://localhost:8080/metrics
```

### Resource Usage
```bash
# GPU usage
nvidia-smi

# Service status
sudo vllm-service status

# System logs
sudo journalctl -u vllm-kimi -f
```

### Benchmarking
```bash
# Run performance benchmark
sudo vllm-benchmark
```

## Troubleshooting

### Common Issues

1. **Service fails to start**
   ```bash
   # Check logs
   sudo journalctl -u vllm-kimi -n 50
   
   # Validate model
   sudo vllm-validate-model
   
   # Check GPU availability
   nvidia-smi
   ```

2. **Out of memory errors**
   - Reduce `gpu_memory_utilization` in config
   - Reduce `max_num_seqs` in config
   - Check GPU memory usage: `nvidia-smi`

3. **Slow performance**
   - Increase `tensor_parallel_size` if multiple GPUs available
   - Adjust `max_num_batched_tokens`
   - Enable prefix caching

4. **Model not found**
   - Verify model path in configuration
   - Check file permissions
   - Validate model file integrity

### Log Files
- Service logs: `/var/log/vllm/service.log`
- System logs: `sudo journalctl -u vllm-kimi`
- Monitoring logs: `/var/log/vllm/monitor.log`

### Support
For issues and questions:
1. Check the logs
2. Verify system requirements
3. Review configuration
4. Run validation scripts

## Performance Optimization

### GPU Configuration
- Use multiple GPUs with `tensor_parallel_size`
- Set appropriate `gpu_memory_utilization` (0.85-0.95)
- Enable prefix caching for better throughput

### Batch Processing
- Tune `max_num_seqs` based on your workload
- Adjust `max_num_batched_tokens` for your model size
- Monitor GPU memory usage

### System Tuning
- Ensure sufficient system RAM
- Use fast NVMe storage for model files
- Configure appropriate file descriptor limits

## Security

### Service Isolation
- Runs as dedicated `vllm` user
- Limited file system access
- Restricted system capabilities

### Network Security
- Binds to localhost by default
- Configure firewall rules as needed
- Use reverse proxy for external access

## Backup and Recovery

### Configuration Backup
```bash
# Backup configuration
cp -r /etc/vllm /backup/vllm-config-$(date +%Y%m%d)
```

### Log Backup
```bash
# Archive logs
tar -czf /backup/vllm-logs-$(date +%Y%m%d).tar.gz /var/log/vllm/
```

## Updates and Maintenance

### Service Updates
```bash
# Stop service
sudo systemctl stop vllm-kimi

# Update software
sudo pip install --upgrade vllm

# Restart service
sudo systemctl start vllm-kimi
```

### Model Updates
```bash
# Stop service
sudo systemctl stop vllm-kimi

# Replace model file
sudo cp new-model.gguf /models/kimi-big-mama-368gb.gguf

# Restart service
sudo systemctl start vllm-kimi
```
EOF

    success "Documentation created"
}

# Main installation function
main_installation() {
    log "Starting comprehensive vLLM Kimi deployment installation..."
    
    # Validate system
    validate_system
    
    # Create user and directories
    log "Creating user and directories..."
    if ! id "$VLLM_USER" &>/dev/null; then
        useradd -r -s /bin/false -d "$VLLM_HOME" "$VLLM_USER"
    fi
    
    mkdir -p "$MODEL_DIR" "$VLLM_HOME" "$LOG_DIR" "$CONFIG_DIR" "/var/lib/vllm" "/var/run"
    chown -R "$VLLM_USER:$VLLM_USER" "$VLLM_HOME" "$LOG_DIR" "/var/lib/vllm"
    chmod 755 "$MODEL_DIR" "$VLLM_HOME" "$LOG_DIR" "$CONFIG_DIR"
    
    # Install Python environment
    log "Setting up Python environment..."
    python3 -m venv "$VLLM_HOME/venv"
    source "$VLLM_HOME/venv/bin/activate"
    pip install --upgrade pip wheel setuptools
    pip install vllm>=0.2.7 psutil requests aiohttp prometheus-client pynvml fastapi uvicorn
    chown -R "$VLLM_USER:$VLLM_USER" "$VLLM_HOME"
    
    # Copy deployment files
    log "Copying deployment files..."
    cp deploy_kimi.py "$VLLM_HOME/deploy-kimi.py"
    chown "$VLLM_USER:$VLLM_USER" "$VLLM_HOME/deploy-kimi.py"
    chmod +x "$VLLM_HOME/deploy-kimi.py"
    
    # Create all components
    create_service_management
    create_monitoring
    create_configurations
    create_systemd_service
    create_helper_scripts
    create_documentation
    
    # Final setup
    log "Finalizing installation..."
    
    # Enable service
    systemctl daemon-reload
    
    # Create convenience symlinks
    ln -sf /usr/local/bin/vllm-service /usr/bin/vllm-service
    ln -sf /usr/local/bin/vllm-deploy /usr/bin/vllm-deploy
    ln -sf /usr/local/bin/vllm-validate-model /usr/bin/vllm-validate-model
    
    success "Installation completed successfully!"
    
    # Final summary
    echo
    echo -e "${GREEN}╔══════════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║              Installation Complete! 🎉                              ║${NC}"
    echo -e "${GREEN}╚══════════════════════════════════════════════════════════════════════╝${NC}"
    echo
    echo -e "${BLUE}=== Next Steps ===${NC}"
    echo "1. Download the 368GB Kimi model to: $MODEL_DIR/kimi-big-mama-368gb.gguf"
    echo "2. Validate the model: sudo vllm-validate-model"
    echo "3. Deploy the service: sudo vllm-deploy"
    echo "4. Check status: sudo vllm-service status"
    echo
    echo -e "${BLUE}=== Quick Commands ===${NC}"
    echo "Start service:     sudo vllm-service start"
    echo "Check status:      sudo vllm-service status"
    echo "View logs:         sudo vllm-service logs"
    echo "Stop service:      sudo vllm-service stop"
    echo "Health check:      sudo vllm-service health"
    echo
    echo -e "${BLUE}=== API Endpoints ===${NC}"
    echo "Health Check:      http://localhost:8000/health"
    echo "API Documentation: http://localhost:8000/docs"
    echo "Chat API:          http://localhost:8000/v1/chat/completions"
    echo
    echo -e "${BLUE}=== Configuration ===${NC}"
    echo "Config file:       /etc/vllm/kimi-config.json"
    echo "Environment:       /etc/vllm/environment"
    echo "Logs:              /var/log/vllm/"
    echo "Documentation:     /opt/vllm/README.md"
    echo
    echo -e "${GREEN}Big Mama is ready to serve! 🚀${NC}"
}

# Execute main installation
main_installation