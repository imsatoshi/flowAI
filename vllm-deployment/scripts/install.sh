#!/bin/bash

# vLLM Installation Script for Kimi Model Deployment
# This script sets up the complete environment for running vLLM with the Kimi model

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PYTHON_VERSION="3.10"
CUDA_VERSION="12.1"
VLLM_VERSION="0.2.7"
MODEL_DIR="/models"
SERVICE_USER="vllm"
SERVICE_GROUP="vllm"

# Logging
LOG_FILE="/var/log/vllm-installation.log"

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1" | tee -a "$LOG_FILE"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
}

# Function to check if running as root
check_root() {
    if [[ $EUID -ne 0 ]]; then
        print_error "This script must be run as root"
        exit 1
    fi
}

# Function to check system requirements
check_system_requirements() {
    print_status "Checking system requirements..."
    
    # Check if NVIDIA GPU is available
    if ! command -v nvidia-smi &> /dev/null; then
        print_error "NVIDIA GPU drivers not found. Please install NVIDIA drivers first."
        exit 1
    fi
    
    # Check GPU memory (minimum 80GB for 368GB model with tensor parallelism)
    GPU_MEMORY=$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | head -1)
    GPU_COUNT=$(nvidia-smi --query-gpu=count --format=csv,noheader,nounits | head -1)
    TOTAL_GPU_MEMORY=$((GPU_MEMORY * GPU_COUNT))
    
    print_status "Found $GPU_COUNT GPUs with ${GPU_MEMORY}MB memory each (Total: ${TOTAL_GPU_MEMORY}MB)"
    
    if [[ $TOTAL_GPU_MEMORY -lt 80000 ]]; then
        print_warning "Total GPU memory is less than 80GB. The 368GB model may not fit properly."
        print_warning "Consider using more GPUs or reducing model size."
    fi
    
    # Check system memory (minimum 128GB recommended)
    SYSTEM_MEMORY=$(free -g | awk '/^Mem:/{print $2}')
    if [[ $SYSTEM_MEMORY -lt 128 ]]; then
        print_warning "System memory is less than 128GB. Consider adding more RAM for optimal performance."
    fi
    
    print_success "System requirements check completed"
}

# Function to install system dependencies
install_system_dependencies() {
    print_status "Installing system dependencies..."
    
    # Update package list
    apt-get update
    
    # Install essential packages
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
        jq
    
    print_success "System dependencies installed"
}

# Function to create service user
create_service_user() {
    print_status "Creating service user..."
    
    if ! id "$SERVICE_USER" &>/dev/null; then
        useradd -r -s /bin/false -d /opt/vllm "$SERVICE_USER"
        print_success "Service user created: $SERVICE_USER"
    else
        print_warning "Service user already exists: $SERVICE_USER"
    fi
}

# Function to setup Python environment
setup_python_environment() {
    print_status "Setting up Python environment..."
    
    # Install Python 3.10 if not available
    if ! command -v python3.10 &> /dev/null; then
        apt-get install -y software-properties-common
        add-apt-repository -y ppa:deadsnakes/ppa
        apt-get update
        apt-get install -y python3.10 python3.10-dev python3.10-venv
    fi
    
    # Create virtual environment
    VENV_PATH="/opt/vllm/venv"
    python3.10 -m venv "$VENV_PATH"
    
    # Activate virtual environment and install packages
    source "$VENV_PATH/bin/activate"
    
    # Upgrade pip
    pip install --upgrade pip wheel setuptools
    
    # Install vLLM and dependencies
    pip install vllm==$VLLM_VERSION
    pip install psutil requests argparse
    
    # Install additional monitoring tools
    pip install prometheus-client
    
    # Set ownership
    chown -R "$SERVICE_USER:$SERVICE_GROUP" /opt/vllm
    
    print_success "Python environment setup completed"
}

# Function to create directory structure
create_directories() {
    print_status "Creating directory structure..."
    
    directories=(
        "$MODEL_DIR"
        "/opt/vllm"
        "/var/log/vllm"
        "/etc/vllm"
        "/var/lib/vllm"
        "/opt/vllm/scripts"
        "/opt/vllm/config"
        "/opt/vllm/monitoring"
    )
    
    for dir in "${directories[@]}"; do
        mkdir -p "$dir"
        chown "$SERVICE_USER:$SERVICE_GROUP" "$dir"
        chmod 755 "$dir"
    done
    
    print_success "Directory structure created"
}

# Function to setup log rotation
setup_log_rotation() {
    print_status "Setting up log rotation..."
    
    cat > /etc/logrotate.d/vllm << EOF
/var/log/vllm/*.log {
    daily
    rotate 30
    compress
    delaycompress
    missingok
    notifempty
    create 644 $SERVICE_USER $SERVICE_GROUP
    postrotate
        systemctl reload vllm 2>/dev/null || true
    endscript
}
EOF
    
    print_success "Log rotation configured"
}

# Function to install monitoring tools
install_monitoring() {
    print_status "Installing monitoring tools..."
    
    # Install Node Exporter for Prometheus
    NODE_EXPORTER_VERSION="1.6.1"
    wget -q "https://github.com/prometheus/node_exporter/releases/download/v${NODE_EXPORTER_VERSION}/node_exporter-${NODE_EXPORTER_VERSION}.linux-amd64.tar.gz"
    tar -xzf "node_exporter-${NODE_EXPORTER_VERSION}.linux-amd64.tar.gz"
    cp "node_exporter-${NODE_EXPORTER_VERSION}.linux-amd64/node_exporter" /usr/local/bin/
    chown root:root /usr/local/bin/node_exporter
    chmod 755 /usr/local/bin/node_exporter
    rm -rf "node_exporter-${NODE_EXPORTER_VERSION}.linux-amd64"*
    
    # Install NVIDIA GPU exporter
    git clone https://github.com/nvidia/dcgm-exporter.git /opt/dcgm-exporter
    cd /opt/dcgm-exporter
    make binary
    cp dcgm-exporter /usr/local/bin/
    chown root:root /usr/local/bin/dcgm-exporter
    chmod 755 /usr/local/bin/dcgm-exporter
    
    print_success "Monitoring tools installed"
}

# Function to create systemd services
create_systemd_services() {
    print_status "Creating systemd services..."
    
    # Main vLLM service
    cat > /etc/systemd/system/vllm.service << EOF
[Unit]
Description=vLLM Kimi Model Service
After=network.target nvidia-persistenced.service
Wants=nvidia-persistenced.service

[Service]
Type=simple
User=$SERVICE_USER
Group=$SERVICE_GROUP
WorkingDirectory=/opt/vllm
Environment=PATH=/opt/vllm/venv/bin:/usr/local/bin:/usr/bin:/bin
Environment=PYTHONPATH=/opt/vllm/venv/lib/python3.10/site-packages
ExecStart=/opt/vllm/venv/bin/python /opt/vllm/deploy-kimi.py deploy --config /etc/vllm/kimi-config.json
ExecReload=/bin/kill -HUP \$MAINPID
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF

    # Health check service
    cat > /etc/systemd/system/vllm-health.service << EOF
[Unit]
Description=vLLM Health Check Service
After=vllm.service
Requires=vllm.service

[Service]
Type=simple
User=$SERVICE_USER
Group=$SERVICE_GROUP
WorkingDirectory=/opt/vllm
Environment=PATH=/opt/vllm/venv/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=/opt/vllm/venv/bin/python /opt/vllm/health-monitor.py
Restart=always
RestartSec=30
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

    # Node exporter service
    cat > /etc/systemd/system/node-exporter.service << EOF
[Unit]
Description=Node Exporter
After=network.target

[Service]
Type=simple
User=$SERVICE_USER
Group=$SERVICE_GROUP
ExecStart=/usr/local/bin/node_exporter --web.listen-address=:9100
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

    # Reload systemd
    systemctl daemon-reload
    
    print_success "Systemd services created"
}

# Function to copy deployment files
copy_deployment_files() {
    print_status "Copying deployment files..."
    
    # Copy main deployment script
    cp deploy-kimi.py /opt/vllm/
    chown "$SERVICE_USER:$SERVICE_GROUP" /opt/vllm/deploy-kimi.py
    chmod 755 /opt/vllm/deploy-kimi.py
    
    # Copy configuration
    cp config/kimi-config.json /etc/vllm/
    chown "$SERVICE_USER:$SERVICE_GROUP" /etc/vllm/kimi-config.json
    chmod 644 /etc/vllm/kimi-config.json
    
    # Copy additional scripts
    cp scripts/*.py /opt/vllm/scripts/ 2>/dev/null || true
    chown -R "$SERVICE_USER:$SERVICE_GROUP" /opt/vllm/scripts
    chmod -R 755 /opt/vllm/scripts
    
    print_success "Deployment files copied"
}

# Function to create health monitor script
create_health_monitor() {
    print_status "Creating health monitor script..."
    
    cat > /opt/vllm/health-monitor.py << 'EOF'
#!/usr/bin/env python3
"""
Health monitoring script for vLLM service
"""

import time
import logging
import requests
import json
import smtplib
from datetime import datetime
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

# Configuration
HEALTH_CHECK_URL = "http://localhost:8000/health"
CHECK_INTERVAL = 30  # seconds
ALERT_THRESHOLD = 3  # consecutive failures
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

class HealthMonitor:
    def __init__(self):
        self.consecutive_failures = 0
        self.last_alert_time = None
        
    def check_health(self):
        """Check vLLM service health"""
        try:
            response = requests.get(HEALTH_CHECK_URL, timeout=10)
            if response.status_code == 200:
                health_data = response.json()
                logger.info(f"Service healthy: {health_data}")
                self.consecutive_failures = 0
                return True
            else:
                logger.warning(f"Service unhealthy: HTTP {response.status_code}")
                self.consecutive_failures += 1
                return False
        except Exception as e:
            logger.error(f"Health check failed: {e}")
            self.consecutive_failures += 1
            return False
    
    def send_alert(self, message):
        """Send alert notification"""
        # Implement your alerting mechanism here
        logger.error(f"ALERT: {message}")
        # Could send email, Slack, PagerDuty, etc.
    
    def run(self):
        """Main monitoring loop"""
        logger.info("Health monitor started")
        
        while True:
            try:
                is_healthy = self.check_health()
                
                if not is_healthy:
                    if self.consecutive_failures >= ALERT_THRESHOLD:
                        self.send_alert(f"vLLM service is down for {self.consecutive_failures} consecutive checks")
                
                time.sleep(CHECK_INTERVAL)
                
            except KeyboardInterrupt:
                logger.info("Health monitor stopped")
                break
            except Exception as e:
                logger.error(f"Monitor error: {e}")
                time.sleep(CHECK_INTERVAL)

if __name__ == "__main__":
    monitor = HealthMonitor()
    monitor.run()
EOF

    chown "$SERVICE_USER:$SERVICE_GROUP" /opt/vllm/health-monitor.py
    chmod 755 /opt/vllm/health-monitor.py
    
    print_success "Health monitor script created"
}

# Function to enable and start services
enable_services() {
    print_status "Enabling services..."
    
    systemctl enable vllm.service
    systemctl enable vllm-health.service
    systemctl enable node-exporter.service
    
    print_success "Services enabled"
}

# Function to print installation summary
print_installation_summary() {
    print_success "Installation completed successfully!"
    echo
    echo -e "${BLUE}=== Installation Summary ===${NC}"
    echo -e "Service User: $SERVICE_USER"
    echo -e "Model Directory: $MODEL_DIR"
    echo -e "Configuration: /etc/vllm/kimi-config.json"
    echo -e "Logs: /var/log/vllm/"
    echo -e "Service Status: systemctl status vllm"
    echo
    echo -e "${YELLOW}Next Steps:${NC}"
    echo -e "1. Place your GGUF model file in: $MODEL_DIR/kimi-big-mama-368gb.gguf"
    echo -e "2. Update configuration in: /etc/vllm/kimi-config.json"
    echo -e "3. Start the service: systemctl start vllm"
    echo -e "4. Check service status: systemctl status vllm"
    echo -e "5. Monitor logs: journalctl -u vllm -f"
    echo
    echo -e "${YELLOW}Service Commands:${NC}"
    echo -e "Start:   systemctl start vllm"
    echo -e "Stop:    systemctl stop vllm"
    echo -e "Restart: systemctl restart vllm"
    echo -e "Status:  systemctl status vllm"
    echo -e "Logs:    journalctl -u vllm -f"
}

# Main installation function
main() {
    print_status "Starting vLLM installation for Kimi model..."
    
    check_root
    check_system_requirements
    install_system_dependencies
    create_service_user
    setup_python_environment
    create_directories
    setup_log_rotation
    install_monitoring
    create_systemd_services
    copy_deployment_files
    create_health_monitor
    enable_services
    
    print_installation_summary
}

# Run main function
main "$@"