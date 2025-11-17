#!/usr/bin/env python3
"""
vLLM Deployment Script for Kimi Model (Big Mama - 368GB)
Production-ready deployment with comprehensive monitoring and error handling
"""

import os
import sys
import json
import time
import logging
import subprocess
import signal
import psutil
import requests
import argparse
from pathlib import Path
from datetime import datetime
from typing import Dict, Optional, List, Tuple
from dataclasses import dataclass
from concurrent.futures import ThreadPoolExecutor
import threading
import queue

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('vllm-deployment.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

@dataclass
class DeploymentConfig:
    """Configuration for vLLM deployment"""
    model_path: str
    host: str = "localhost"
    port: int = 8000
    max_model_len: int = 32768
    gpu_memory_utilization: float = 0.9
    tensor_parallel_size: int = 1
    pipeline_parallel_size: int = 1
    dtype: str = "auto"
    quantization: Optional[str] = None
    max_num_seqs: int = 256
    max_num_batched_tokens: int = 32768
    enable_prefix_caching: bool = True
    swap_space: float = 4.0
    enforce_eager: bool = False
    max_context_len_to_capture: int = 8192
    disable_custom_all_reduce: bool = False
    worker_use_ray: bool = False

class HealthChecker:
    """Health check system for vLLM service"""
    
    def __init__(self, host: str, port: int, timeout: int = 30):
        self.host = host
        self.port = port
        self.timeout = timeout
        self.base_url = f"http://{host}:{port}"
        self.is_healthy = False
        self.last_check = None
        self.health_history = []
        
    def check_health(self) -> Dict[str, any]:
        """Perform comprehensive health check"""
        try:
            # Check if service is responding
            response = requests.get(
                f"{self.base_url}/health",
                timeout=self.timeout
            )
            
            if response.status_code == 200:
                health_data = response.json()
                self.is_healthy = True
                self.last_check = datetime.now()
                
                # Additional checks
                metrics = self._get_metrics()
                gpu_status = self._check_gpu_status()
                memory_status = self._check_memory_status()
                
                status = {
                    "status": "healthy",
                    "timestamp": self.last_check.isoformat(),
                    "service": health_data,
                    "metrics": metrics,
                    "gpu": gpu_status,
                    "memory": memory_status
                }
                
                self.health_history.append(status)
                if len(self.health_history) > 100:
                    self.health_history.pop(0)
                
                return status
            else:
                self.is_healthy = False
                return {
                    "status": "unhealthy",
                    "error": f"HTTP {response.status_code}",
                    "timestamp": datetime.now().isoformat()
                }
                
        except requests.exceptions.ConnectionError:
            self.is_healthy = False
            return {
                "status": "unhealthy",
                "error": "Connection refused",
                "timestamp": datetime.now().isoformat()
            }
        except Exception as e:
            self.is_healthy = False
            return {
                "status": "unhealthy",
                "error": str(e),
                "timestamp": datetime.now().isoformat()
            }
    
    def _get_metrics(self) -> Dict[str, any]:
        """Get service metrics"""
        try:
            response = requests.get(f"{self.base_url}/metrics", timeout=10)
            if response.status_code == 200:
                return response.json()
        except:
            pass
        return {}
    
    def _check_gpu_status(self) -> Dict[str, any]:
        """Check GPU status"""
        try:
            result = subprocess.run(
                ["nvidia-smi", "--query-gpu=index,name,memory.used,memory.total,utilization.gpu", "--format=csv,noheader,nounits"],
                capture_output=True,
                text=True,
                timeout=10
            )
            if result.returncode == 0:
                gpu_info = []
                for line in result.stdout.strip().split('\n'):
                    parts = line.split(', ')
                    if len(parts) >= 5:
                        gpu_info.append({
                            "index": int(parts[0]),
                            "name": parts[1],
                            "memory_used": int(parts[2]),
                            "memory_total": int(parts[3]),
                            "utilization": int(parts[4])
                        })
                return {"gpus": gpu_info}
        except:
            pass
        return {}
    
    def _check_memory_status(self) -> Dict[str, any]:
        """Check system memory status"""
        try:
            memory = psutil.virtual_memory()
            return {
                "total": memory.total,
                "available": memory.available,
                "used": memory.used,
                "percentage": memory.percent
            }
        except:
            return {}

class ServiceManager:
    """Service management for vLLM process"""
    
    def __init__(self, config: DeploymentConfig):
        self.config = config
        self.process = None
        self.pid_file = Path("vllm-service.pid")
        self.log_file = Path("vllm-service.log")
        self.is_running = False
        self.start_time = None
        
    def start_service(self) -> bool:
        """Start vLLM service"""
        try:
            if self.is_service_running():
                logger.warning("Service is already running")
                return True
            
            # Build vLLM command
            cmd = self._build_vllm_command()
            logger.info(f"Starting vLLM service with command: {' '.join(cmd)}")
            
            # Start process
            with open(self.log_file, 'w') as log_file:
                self.process = subprocess.Popen(
                    cmd,
                    stdout=log_file,
                    stderr=subprocess.STDOUT,
                    preexec_fn=os.setsid
                )
            
            # Save PID
            with open(self.pid_file, 'w') as f:
                f.write(str(self.process.pid))
            
            # Wait for service to start
            if self._wait_for_service():
                self.is_running = True
                self.start_time = datetime.now()
                logger.info("vLLM service started successfully")
                return True
            else:
                logger.error("Failed to start vLLM service")
                self.stop_service()
                return False
                
        except Exception as e:
            logger.error(f"Error starting service: {e}")
            return False
    
    def stop_service(self) -> bool:
        """Stop vLLM service"""
        try:
            if self.process:
                logger.info("Stopping vLLM service...")
                os.killpg(os.getpgid(self.process.pid), signal.SIGTERM)
                self.process.wait(timeout=30)
                self.process = None
            
            # Clean up PID file
            if self.pid_file.exists():
                self.pid_file.unlink()
            
            self.is_running = False
            logger.info("vLLM service stopped")
            return True
            
        except Exception as e:
            logger.error(f"Error stopping service: {e}")
            return False
    
    def restart_service(self) -> bool:
        """Restart vLLM service"""
        logger.info("Restarting vLLM service...")
        self.stop_service()
        time.sleep(5)
        return self.start_service()
    
    def is_service_running(self) -> bool:
        """Check if service is running"""
        try:
            if self.pid_file.exists():
                pid = int(self.pid_file.read_text().strip())
                return psutil.pid_exists(pid)
            return False
        except:
            return False
    
    def _build_vllm_command(self) -> List[str]:
        """Build vLLM command with configuration"""
        cmd = [
            "python", "-m", "vllm.entrypoints.openai.api_server",
            "--model", self.config.model_path,
            "--host", self.config.host,
            "--port", str(self.config.port),
            "--max-model-len", str(self.config.max_model_len),
            "--gpu-memory-utilization", str(self.config.gpu_memory_utilization),
            "--max-num-seqs", str(self.config.max_num_seqs),
            "--max-num-batched-tokens", str(self.config.max_num_batched_tokens),
        ]
        
        # Add optional parameters
        if self.config.tensor_parallel_size > 1:
            cmd.extend(["--tensor-parallel-size", str(self.config.tensor_parallel_size)])
        
        if self.config.pipeline_parallel_size > 1:
            cmd.extend(["--pipeline-parallel-size", str(self.config.pipeline_parallel_size)])
        
        if self.config.dtype != "auto":
            cmd.extend(["--dtype", self.config.dtype])
        
        if self.config.quantization:
            cmd.extend(["--quantization", self.config.quantization])
        
        if self.config.enable_prefix_caching:
            cmd.append("--enable-prefix-caching")
        
        if self.config.swap_space > 0:
            cmd.extend(["--swap-space", str(self.config.swap_space)])
        
        if self.config.enforce_eager:
            cmd.append("--enforce-eager")
        
        if self.config.max_context_len_to_capture > 0:
            cmd.extend(["--max-context-len-to-capture", str(self.config.max_context_len_to_capture)])
        
        if self.config.disable_custom_all_reduce:
            cmd.append("--disable-custom-all-reduce")
        
        if self.config.worker_use_ray:
            cmd.append("--worker-use-ray")
        
        return cmd
    
    def _wait_for_service(self, timeout: int = 300) -> bool:
        """Wait for service to be ready"""
        logger.info("Waiting for service to be ready...")
        start_time = time.time()
        
        while time.time() - start_time < timeout:
            try:
                response = requests.get(
                    f"http://{self.config.host}:{self.config.port}/health",
                    timeout=5
                )
                if response.status_code == 200:
                    logger.info("Service is ready")
                    return True
            except:
                pass
            
            time.sleep(5)
        
        logger.error("Service failed to start within timeout")
        return False

class DeploymentMonitor:
    """Monitor for deployment status and performance"""
    
    def __init__(self, config: DeploymentConfig):
        self.config = config
        self.health_checker = HealthChecker(config.host, config.port)
        self.is_monitoring = False
        self.monitor_thread = None
        self.alert_queue = queue.Queue()
        
    def start_monitoring(self):
        """Start monitoring"""
        if self.is_monitoring:
            return
        
        self.is_monitoring = True
        self.monitor_thread = threading.Thread(target=self._monitor_loop)
        self.monitor_thread.daemon = True
        self.monitor_thread.start()
        logger.info("Deployment monitoring started")
    
    def stop_monitoring(self):
        """Stop monitoring"""
        self.is_monitoring = False
        if self.monitor_thread:
            self.monitor_thread.join()
        logger.info("Deployment monitoring stopped")
    
    def _monitor_loop(self):
        """Main monitoring loop"""
        while self.is_monitoring:
            try:
                health_status = self.health_checker.check_health()
                
                # Check for issues
                if health_status["status"] != "healthy":
                    self._handle_unhealthy_service(health_status)
                
                # Log status
                if health_status["status"] == "healthy":
                    logger.info(f"Service healthy - GPU: {health_status.get('gpu', {})}, Memory: {health_status.get('memory', {})}")
                else:
                    logger.warning(f"Service unhealthy: {health_status.get('error', 'Unknown error')}")
                
                time.sleep(30)  # Check every 30 seconds
                
            except Exception as e:
                logger.error(f"Monitoring error: {e}")
                time.sleep(30)
    
    def _handle_unhealthy_service(self, health_status: Dict):
        """Handle unhealthy service"""
        logger.error(f"Service unhealthy: {health_status}")
        # Could implement auto-restart, notifications, etc.

class KimiDeployment:
    """Main deployment class for Kimi model"""
    
    def __init__(self, config_file: str = "kimi-config.json"):
        self.config_file = Path(config_file)
        self.config = self._load_config()
        self.service_manager = ServiceManager(self.config)
        self.monitor = DeploymentMonitor(self.config)
        
    def _load_config(self) -> DeploymentConfig:
        """Load configuration from file"""
        if self.config_file.exists():
            with open(self.config_file, 'r') as f:
                config_data = json.load(f)
            return DeploymentConfig(**config_data)
        else:
            # Default configuration for Kimi model
            return DeploymentConfig(
                model_path="/models/kimi-big-mama-368gb.gguf",
                max_model_len=32768,
                gpu_memory_utilization=0.9,
                tensor_parallel_size=4,  # For 368GB model
                max_num_seqs=128,
                max_num_batched_tokens=32768,
                enable_prefix_caching=True,
                swap_space=8.0
            )
    
    def deploy(self) -> bool:
        """Deploy the Kimi model"""
        logger.info("Starting Kimi model deployment...")
        
        try:
            # Validate prerequisites
            if not self._validate_prerequisites():
                return False
            
            # Start service
            if not self.service_manager.start_service():
                return False
            
            # Start monitoring
            self.monitor.start_monitoring()
            
            logger.info("Kimi model deployment completed successfully")
            return True
            
        except Exception as e:
            logger.error(f"Deployment failed: {e}")
            return False
    
    def stop(self) -> bool:
        """Stop the deployment"""
        logger.info("Stopping Kimi model deployment...")
        
        try:
            # Stop monitoring
            self.monitor.stop_monitoring()
            
            # Stop service
            success = self.service_manager.stop_service()
            
            if success:
                logger.info("Kimi model deployment stopped successfully")
            else:
                logger.error("Failed to stop deployment")
            
            return success
            
        except Exception as e:
            logger.error(f"Error stopping deployment: {e}")
            return False
    
    def status(self) -> Dict[str, any]:
        """Get deployment status"""
        return {
            "service_running": self.service_manager.is_service_running(),
            "health": self.monitor.health_checker.check_health(),
            "uptime": self._get_uptime(),
            "config": self.config.__dict__
        }
    
    def _validate_prerequisites(self) -> bool:
        """Validate deployment prerequisites"""
        logger.info("Validating prerequisites...")
        
        # Check if model file exists
        if not Path(self.config.model_path).exists():
            logger.error(f"Model file not found: {self.config.model_path}")
            return False
        
        # Check if vLLM is installed
        try:
            result = subprocess.run(["python", "-m", "vllm", "--version"], 
                                  capture_output=True, text=True, timeout=10)
            if result.returncode != 0:
                logger.error("vLLM is not installed or not working")
                return False
        except:
            logger.error("vLLM is not installed")
            return False
        
        # Check GPU availability
        try:
            result = subprocess.run(["nvidia-smi"], capture_output=True, text=True, timeout=10)
            if result.returncode != 0:
                logger.error("NVIDIA GPU not available")
                return False
        except:
            logger.error("NVIDIA GPU not available")
            return False
        
        logger.info("Prerequisites validated successfully")
        return True
    
    def _get_uptime(self) -> Optional[str]:
        """Get service uptime"""
        if self.service_manager.start_time:
            uptime = datetime.now() - self.service_manager.start_time
            return str(uptime).split('.')[0]
        return None

def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description="Deploy Kimi model with vLLM")
    parser.add_argument("command", choices=["deploy", "stop", "status", "restart"],
                       help="Command to execute")
    parser.add_argument("--config", default="kimi-config.json",
                       help="Configuration file path")
    parser.add_argument("--model-path", 
                       help="Path to GGUF model file")
    parser.add_argument("--host", default="localhost",
                       help="Host to bind to")
    parser.add_argument("--port", type=int, default=8000,
                       help="Port to bind to")
    
    args = parser.parse_args()
    
    # Create deployment instance
    deployment = KimiDeployment(args.config)
    
    # Override config with command line arguments
    if args.model_path:
        deployment.config.model_path = args.model_path
    if args.host:
        deployment.config.host = args.host
    if args.port:
        deployment.config.port = args.port
    
    # Execute command
    if args.command == "deploy":
        success = deployment.deploy()
        sys.exit(0 if success else 1)
    elif args.command == "stop":
        success = deployment.stop()
        sys.exit(0 if success else 1)
    elif args.command == "status":
        status = deployment.status()
        print(json.dumps(status, indent=2))
        sys.exit(0)
    elif args.command == "restart":
        deployment.stop()
        time.sleep(5)
        success = deployment.deploy()
        sys.exit(0 if success else 1)

if __name__ == "__main__":
    main()