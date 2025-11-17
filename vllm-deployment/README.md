# vLLM Kimi Model Deployment

Production-ready deployment system for the Kimi model (Big Mama - 368GB) using vLLM with comprehensive monitoring, error handling, and service management.

## 🚀 Features

- **Complete Deployment Automation**: One-command deployment with comprehensive setup
- **GGUF Model Support**: Optimized for large GGUF model loading (368GB)
- **Production-Ready**: Enterprise-grade error handling and logging
- **Service Management**: Systemd integration with automatic restarts
- **Health Monitoring**: Real-time health checks and alerting
- **GPU Monitoring**: Comprehensive GPU utilization and memory tracking
- **Web Dashboard**: Real-time monitoring dashboard at localhost:8080
- **Prometheus Metrics**: Built-in metrics export for monitoring systems
- **Automatic Recovery**: Self-healing with automatic service restarts
- **Resource Management**: Optimized memory and GPU utilization

## 📋 Prerequisites

### Hardware Requirements
- **GPUs**: Minimum 4x NVIDIA GPUs with 80GB+ memory total
- **System Memory**: 128GB+ RAM recommended
- **Storage**: 500GB+ available space for model and logs
- **Network**: Stable network connection for downloads

### Software Requirements
- **Operating System**: Ubuntu 20.04+ or similar Linux distribution
- **CUDA**: 12.1+ with NVIDIA drivers
- **Python**: 3.10+
- **GPU Drivers**: NVIDIA drivers 535+ recommended

### Model Requirements
- **Kimi Model**: GGUF format (368GB Big Mama model)
- **Model Path**: `/models/kimi-big-mama-368gb.gguf`

## 🔧 Installation

### Quick Install
```bash
# Clone or download the deployment scripts
chmod +x scripts/install.sh
sudo ./scripts/install.sh
```

### Manual Installation
1. **Install System Dependencies**
   ```bash
   sudo apt-get update
   sudo apt-get install -y build-essential cmake git wget curl python3-dev python3-pip nvidia-cuda-toolkit
   ```

2. **Create Service User**
   ```bash
   sudo useradd -r -s /bin/false -d /opt/vllm vllm
   ```

3. **Setup Python Environment**
   ```bash
   python3.10 -m venv /opt/vllm/venv
   source /opt/vllm/venv/bin/activate
   pip install vllm psutil requests aiohttp prometheus-client
   ```

4. **Install Deployment Files**
   ```bash
   sudo cp deploy-kimi.py /opt/vllm/
   sudo cp config/kimi-config.json /etc/vllm/
   sudo chown -R vllm:vllm /opt/vllm /etc/vllm
   ```

## 🚀 Deployment

### Quick Start
```bash
# Start the deployment
sudo ./scripts/start-deployment.sh

# Check status
sudo systemctl status vllm

# Monitor logs
sudo journalctl -u vllm -f
```

### Manual Deployment
```bash
# Deploy the model
sudo -u vllm /opt/vllm/venv/bin/python /opt/vllm/deploy-kimi.py deploy

# Check health
curl http://localhost:8000/health

# Stop deployment
sudo -u vllm /opt/vllm/venv/bin/python /opt/vllm/deploy-kimi.py stop
```

## ⚙️ Configuration

### Main Configuration File
Edit `/etc/vllm/kimi-config.json`:

```json
{
  "model_path": "/models/kimi-big-mama-368gb.gguf",
  "host": "localhost",
  "port": 8000,
  "max_model_len": 32768,
  "gpu_memory_utilization": 0.9,
  "tensor_parallel_size": 4,
  "max_num_seqs": 128,
  "max_num_batched_tokens": 32768,
  "enable_prefix_caching": true,
  "swap_space": 8.0
}
```

### Key Configuration Parameters

| Parameter | Description | Default |
|-----------|-------------|---------|
| `model_path` | Path to GGUF model file | `/models/kimi-big-mama-368gb.gguf` |
| `tensor_parallel_size` | Number of GPUs for tensor parallelism | 4 |
| `max_model_len` | Maximum sequence length | 32768 |
| `gpu_memory_utilization` | GPU memory utilization fraction | 0.9 |
| `max_num_seqs` | Maximum concurrent sequences | 128 |
| `enable_prefix_caching` | Enable prefix caching | true |

## 📊 Monitoring

### Web Dashboard
Access the monitoring dashboard at: `http://localhost:8080`

Features:
- Real-time GPU utilization and memory usage
- Service health status
- System resource monitoring
- Historical metrics
- API endpoint links

### Health Checks
```bash
# Service health
curl http://localhost:8000/health

# Detailed metrics
curl http://localhost:8080/metrics

# Metrics history
curl http://localhost:8080/metrics/history

# Prometheus metrics
curl http://localhost:8080/metrics/prometheus
```

### Systemd Service Management
```bash
# Start service
sudo systemctl start vllm

# Stop service
sudo systemctl stop vllm

# Restart service
sudo systemctl restart vllm

# Check status
sudo systemctl status vllm

# Enable auto-start
sudo systemctl enable vllm
```

## 🔍 Logging

### Service Logs
```bash
# View real-time logs
sudo journalctl -u vllm -f

# View recent logs
sudo journalctl -u vllm -n 100

# View logs since boot
sudo journalctl -u vllm -b
```

### Log Files
- **Main logs**: `/var/log/vllm/vllm-service.log`
- **Health monitor**: `/var/log/vllm/health-monitor.log`
- **Startup logs**: `/var/log/vllm/startup.log`

### Log Rotation
Logs are automatically rotated daily with 30-day retention.

## 🛠️ Troubleshooting

### Common Issues

#### 1. Service Won't Start
```bash
# Check service status
sudo systemctl status vllm

# Check logs
sudo journalctl -u vllm -n 50

# Verify prerequisites
nvidia-smi
python3 -m vllm --version
```

#### 2. GPU Memory Issues
```bash
# Check GPU memory
nvidia-smi

# Reduce batch size in config
# Edit /etc/vllm/kimi-config.json
```

#### 3. Model Loading Issues
```bash
# Verify model file
ls -la /models/kimi-big-mama-368gb.gguf

# Check file permissions
sudo chown vllm:vllm /models/kimi-big-mama-368gb.gguf
```

#### 4. Health Check Failures
```bash
# Test health endpoint
curl -v http://localhost:8000/health

# Check if service is listening
sudo netstat -tlnp | grep 8000

# Check firewall
sudo ufw status
```

### Performance Optimization

#### GPU Optimization
- Ensure GPUs are in persistence mode: `sudo nvidia-smi -pm 1`
- Set GPU memory clocks for optimal performance
- Monitor GPU temperatures and adjust cooling if needed

#### Memory Optimization
- Adjust `gpu_memory_utilization` based on your GPU memory
- Tune `max_num_seqs` for your workload
- Enable `enable_prefix_caching` for better throughput

#### System Optimization
- Disable swap for better performance: `sudo swapoff -a`
- Set CPU governor to performance mode
- Ensure sufficient system memory for model loading

## 🔒 Security

### Service Security
- Runs as dedicated `vllm` user with minimal privileges
- Systemd security hardening with restricted capabilities
- Private temporary directories
- Protected system files

### Network Security
- Binds to localhost by default
- Optional firewall configuration
- No external dependencies during runtime

### File Permissions
- Model files owned by `vllm` user
- Configuration files protected (644 permissions)
- Log files with appropriate permissions

## 📈 Scaling

### Multi-GPU Setup
- Automatically detects available GPUs
- Configures tensor parallelism based on GPU count
- Optimizes memory distribution across GPUs

### Load Balancing
- Consider multiple vLLM instances behind a load balancer
- Use nginx or HAProxy for production deployments
- Monitor individual instance health

### Resource Management
- Automatic GPU memory management
- Configurable resource limits
- Graceful degradation under load

## 🔧 Maintenance

### Regular Maintenance Tasks
```bash
# Check service health
sudo systemctl status vllm

# Monitor disk space
df -h /models /var/log

# Check GPU health
nvidia-smi

# Update logs
sudo logrotate -f /etc/logrotate.d/vllm
```

### Updates
```bash
# Update vLLM
source /opt/vllm/venv/bin/activate
pip install --upgrade vllm

# Restart service
sudo systemctl restart vllm
```

### Backup
- Backup configuration files: `/etc/vllm/`
- Backup model files (if modified)
- Backup custom scripts and modifications

## 📚 API Usage

### OpenAI-Compatible API
```bash
# List models
curl http://localhost:8000/v1/models

# Generate completion
curl http://localhost:8000/v1/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "kimi-big-mama-368gb",
    "prompt": "Hello, how are you?",
    "max_tokens": 100
  }'

# Generate chat completion
curl http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "kimi-big-mama-368gb",
    "messages": [
      {"role": "user", "content": "Hello, how are you?"}
    ],
    "max_tokens": 100
  }'
```

## 🤝 Support

### Getting Help
1. Check logs first: `sudo journalctl -u vllm -n 100`
2. Verify prerequisites and configuration
3. Check the troubleshooting section
4. Review GitHub issues for similar problems

### Contributing
- Submit bug reports with detailed logs
- Provide system information and configuration
- Include steps to reproduce issues
- Suggest improvements and features

## 📄 License

This deployment system is provided under the same license as the main FlowAI project.

## 🙏 Acknowledgments

- vLLM team for the excellent inference engine
- Kimi/Moonshot AI for the model
- Obsidian team for the plugin platform
- Contributors to the deployment system