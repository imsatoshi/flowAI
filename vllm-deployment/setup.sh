#!/bin/bash

# vLLM Kimi Model Deployment - Complete Setup Script
# This script sets up everything needed for production deployment

set -e

# Configuration
DEPLOYMENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VLLM_USER="vllm"
VLLM_HOME="/opt/vllm"
MODEL_DIR="/models"
CONFIG_DIR="/etc/vllm"
LOG_DIR="/var/log/vllm"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Logging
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

# Header
echo -e "${BLUE}"
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║                vLLM Kimi Model Deployment                    ║"
echo "║                  Big Mama (368GB Model)                     ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Check if running as root
if [[ $EUID -ne 0 ]]; then
    error "This script must be run as root"
    exit 1
fi

# Welcome message
log "Welcome to the vLLM Kimi Model Deployment setup!"
log "This will set up a production-ready deployment system for the 368GB Kimi model."
echo

# System check
log "Performing system check..."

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

success "System check completed"
echo

# Interactive setup
log "Starting interactive setup..."

# Model path
read -p "Enter the path to your Kimi GGUF model file [${MODEL_DIR}/kimi-big-mama-368gb.gguf]: " MODEL_PATH
MODEL_PATH=${MODEL_PATH:-${MODEL_DIR}/kimi-big-mama-368gb.gguf}

# Check if model exists
if [[ ! -f "$MODEL_PATH" ]]; then
    error "Model file not found: $MODEL_PATH"
    log "Please ensure you have downloaded the 368GB Kimi model in GGUF format"
    log "You can download it later and update the configuration"
fi

# Configuration
read -p "Enter tensor parallel size (number of GPUs to use) [$GPU_COUNT]: " TENSOR_PARALLEL
TENSOR_PARALLEL=${TENSOR_PARALLEL:-$GPU_COUNT}

read -p "Enter service port [8000]: " SERVICE_PORT
SERVICE_PORT=${SERVICE_PORT:-8000}

read -p "Enter dashboard port [8080]: " DASHBOARD_PORT
DASHBOARD_PORT=${DASHBOARD_PORT:-8080}

# Installation confirmation
echo
echo -e "${BLUE}=== Installation Summary ===${NC}"
echo "Model Path: $MODEL_PATH"
echo "Tensor Parallel: $TENSOR_PARALLEL"
echo "Service Port: $SERVICE_PORT"
echo "Dashboard Port: $DASHBOARD_PORT"
echo

read -p "Proceed with installation? (y/N): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    log "Installation cancelled"
    exit 0
fi

# Installation process
log "Starting installation process..."

# 1. Install system dependencies
log "Installing system dependencies..."
apt-get update
apt-get install -y \
    build-essential \
    cmake \
    git \
    wget \
    curl \
    unzip \
    pkg-config \
    libssl-dev \
    libffi-dev \
    python3-dev \
    python3-pip \
    python3-venv \
    nvidia-cuda-toolkit \
    htop \
    iotop \
    tree \
    jq \
    logrotate

success "System dependencies installed"

# 2. Create service user
log "Creating service user..."
if ! id "$VLLM_USER" &>/dev/null; then
    useradd -r -s /bin/false -d "$VLLM_HOME" "$VLLM_USER"
    success "Service user created: $VLLM_USER"
else
    warning "Service user already exists: $VLLM_USER"
fi

# 3. Create directories
log "Creating directory structure..."
directories=(
    "$MODEL_DIR"
    "$VLLM_HOME"
    "$LOG_DIR"
    "$CONFIG_DIR"
    "/var/lib/vllm"
    "$VLLM_HOME/scripts"
    "$VLLM_HOME/config"
    "$VLLM_HOME/monitoring"
)

for dir in "${directories[@]}"; do
    mkdir -p "$dir"
    chown "$VLLM_USER:$VLLM_USER" "$dir"
    chmod 755 "$dir"
done

success "Directory structure created"

# 4. Setup Python environment
log "Setting up Python environment..."
python3.10 -m venv "$VLLM_HOME/venv"
source "$VLLM_HOME/venv/bin/activate"
pip install --upgrade pip wheel setuptools

# Install requirements
if [[ -f "$DEPLOYMENT_DIR/requirements.txt" ]]; then
    pip install -r "$DEPLOYMENT_DIR/requirements.txt"
else
    pip install vllm>=0.2.7 psutil requests aiohttp prometheus-client pynvml
fi

chown -R "$VLLM_USER:$VLLM_USER" "$VLLM_HOME"
success "Python environment setup completed"

# 5. Copy deployment files
log "Copying deployment files..."
cp "$DEPLOYMENT_DIR/deploy-kimi.py" "$VLLM_HOME/"
cp "$DEPLOYMENT_DIR/monitoring/dashboard.py" "$VLLM_HOME/monitoring/"
cp "$DEPLOYMENT_DIR/scripts/"*.sh "$VLLM_HOME/scripts/" 2>/dev/null || true

# Make scripts executable
chmod +x "$VLLM_HOME/deploy-kimi.py"
chmod +x "$VLLM_HOME/scripts/"*.sh 2>/dev/null || true

chown -R "$VLLM_USER:$VLLM_USER" "$VLLM_HOME"
success "Deployment files copied"

# 6. Create configuration
log "Creating configuration..."
cat > "$CONFIG_DIR/kimi-config.json" << EOF
{
  "model_path": "$MODEL_PATH",
  "host": "localhost",
  "port": $SERVICE_PORT,
  "max_model_len": 32768,
  "gpu_memory_utilization": 0.9,
  "tensor_parallel_size": $TENSOR_PARALLEL,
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
  "worker_use_ray": false
}
EOF

chown "$VLLM_USER:$VLLM_USER" "$CONFIG_DIR/kimi-config.json"
chmod 644 "$CONFIG_DIR/kimi-config.json"
success "Configuration created"

# 7. Create systemd services
log "Creating systemd services..."
cat > /etc/systemd/system/vllm.service << EOF
[Unit]
Description=vLLM Kimi Model Service (Big Mama - 368GB)
After=network.target nvidia-persistenced.service
Wants=nvidia-persistenced.service

[Service]
Type=simple
User=$VLLM_USER
Group=$VLLM_USER
WorkingDirectory=$VLLM_HOME
Environment=PATH=$VLLM_HOME/venv/bin:/usr/local/bin:/usr/bin:/bin
Environment=PYTHONPATH=$VLLM_HOME/venv/lib/python3.10/site-packages
Environment=CUDA_VISIBLE_DEVICES=0,1,2,3
Environment=HF_HOME=/var/lib/vllm/huggingface
Environment=VLLM_ATTENTION_BACKEND=FLASHINFER

# Security settings
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$LOG_DIR /var/lib/vllm $MODEL_DIR
CapabilityBoundingSet=
SystemCallFilter=@system-service
SystemCallErrorNumber=EPERM

# Resource limits
LimitNOFILE=65536
LimitNPROC=4096
MemoryMax=512G
TasksMax=4096

# Restart policy
Restart=always
RestartSec=10
StartLimitInterval=60
StartLimitBurst=3

# Logging
StandardOutput=journal
StandardError=journal
SyslogIdentifier=vllm-kimi

# Health check
ExecStartPre=/bin/bash -c 'nvidia-smi --query-gpu=count --format=csv,noheader,nounits | grep -q "^[4-9]$"'
ExecStart=$VLLM_HOME/venv/bin/python $VLLM_HOME/deploy-kimi.py deploy --config $CONFIG_DIR/kimi-config.json
ExecReload=/bin/kill -HUP \$MAINPID
ExecStop=$VLLM_HOME/venv/bin/python $VLLM_HOME/deploy-kimi.py stop

# Timeout settings
TimeoutStartSec=600
TimeoutStopSec=300

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/vllm-dashboard.service << EOF
[Unit]
Description=vLLM Monitoring Dashboard
After=vllm.service
Wants=vllm.service

[Service]
Type=simple
User=$VLLM_USER
Group=$VLLM_USER
WorkingDirectory=$VLLM_HOME
Environment=PATH=$VLLM_HOME/venv/bin:/usr/local/bin:/usr/bin:/bin

ExecStart=$VLLM_HOME/venv/bin/python $VLLM_HOME/monitoring/dashboard.py --host 0.0.0.0 --port $DASHBOARD_PORT --vllm-host localhost --vllm-port $SERVICE_PORT
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
success "Systemd services created"

# 8. Setup log rotation
log "Setting up log rotation..."
cat > /etc/logrotate.d/vllm << EOF
$LOG_DIR/*.log {
    daily
    rotate 30
    compress
    delaycompress
    missingok
    notifempty
    create 644 $VLLM_USER $VLLM_USER
    postrotate
        systemctl reload vllm 2>/dev/null || true
    endscript
}
EOF
success "Log rotation configured"

# 9. Create health monitor script
log "Creating health monitor..."
cat > "$VLLM_HOME/health-monitor.py" << 'EOF'
#!/usr/bin/env python3
import time
import logging
import requests
import json
import sys

# Configuration
HEALTH_CHECK_URL = "http://localhost:8000/health"
CHECK_INTERVAL = 30
LOG_FILE = "/var/log/vllm/health-monitor.log"

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(LOG_FILE),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

def check_health():
    try:
        response = requests.get(HEALTH_CHECK_URL, timeout=10)
        if response.status_code == 200:
            health_data = response.json()
            logger.info(f"Service healthy: {health_data}")
            return True
        else:
            logger.warning(f"Service unhealthy: HTTP {response.status_code}")
            return False
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        return False

if __name__ == "__main__":
    logger.info("Health monitor started")
    while True:
        try:
            check_health()
            time.sleep(CHECK_INTERVAL)
        except KeyboardInterrupt:
            logger.info("Health monitor stopped")
            break
        except Exception as e:
            logger.error(f"Monitor error: {e}")
            time.sleep(CHECK_INTERVAL)
EOF

chmod +x "$VLLM_HOME/health-monitor.py"
chown "$VLLM_USER:$VLLM_USER" "$VLLM_HOME/health-monitor.py"
success "Health monitor created"

# 10. Final setup
log "Finalizing setup..."

# Enable services
systemctl enable vllm.service
systemctl enable vllm-dashboard.service

# Create startup script
cat > /usr/local/bin/vllm-start << 'EOF'
#!/bin/bash
systemctl start vllm
systemctl start vllm-dashboard
echo "vLLM services started"
echo "Dashboard: http://localhost:8080"
echo "API: http://localhost:8000"
EOF

chmod +x /usr/local/bin/vllm-start

# Create status script
cat > /usr/local/bin/vllm-status << 'EOF'
#!/bin/bash
echo "=== vLLM Service Status ==="
systemctl status vllm --no-pager -l
echo
echo "=== Dashboard Status ==="
systemctl status vllm-dashboard --no-pager -l
echo
echo "=== Health Check ==="
curl -s http://localhost:8000/health | python3 -m json.tool 2>/dev/null || echo "Service not responding"
EOF

chmod +x /usr/local/bin/vllm-status

# Create stop script
cat > /usr/local/bin/vllm-stop << 'EOF'
#!/bin/bash
systemctl stop vllm-dashboard
systemctl stop vllm
echo "vLLM services stopped"
EOF

chmod +x /usr/local/bin/vllm-stop

success "Final setup completed"

# Summary
echo
echo -e "${GREEN}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                  Installation Complete!                      ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════════╝${NC}"
echo
echo -e "${BLUE}=== Configuration ===${NC}"
echo "Model Path: $MODEL_PATH"
echo "Service Port: $SERVICE_PORT"
echo "Dashboard Port: $DASHBOARD_PORT"
echo "Tensor Parallel: $TENSOR_PARALLEL"
echo
echo -e "${BLUE}=== Quick Commands ===${NC}"
echo "Start services:   sudo vllm-start"
echo "Check status:     sudo vllm-status"
echo "Stop services:    sudo vllm-stop"
echo "View logs:        sudo journalctl -u vllm -f"
echo
echo -e "${BLUE}=== URLs ===${NC}"
echo "API Documentation: http://localhost:$SERVICE_PORT/docs"
echo "Monitoring Dashboard: http://localhost:$DASHBOARD_PORT"
echo "Health Check: http://localhost:$SERVICE_PORT/health"
echo
echo -e "${YELLOW}Next Steps:${NC}"
if [[ ! -f "$MODEL_PATH" ]]; then
    echo "1. Download the 368GB Kimi model and place it at: $MODEL_PATH"
fi
echo "2. Start the services: sudo vllm-start"
echo "3. Monitor the deployment: sudo vllm-status"
echo "4. Check the dashboard: http://localhost:$DASHBOARD_PORT"
echo
success "Setup completed successfully!"
echo -e "${GREEN}Big Mama is ready to serve! 🚀${NC}"