#!/usr/bin/env python3
"""
Final vLLM Deployment Script for Kimi Model (368GB)
Production-ready with comprehensive error handling and monitoring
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
from typing import Dict, Optional, List, Tuple, Any
from dataclasses import dataclass, asdict
from concurrent.futures import ThreadPoolExecutor
import threading
import queue
import asyncio
from contextlib import asynccontextmanager

# Configure comprehensive logging
try:
    log_dir = Path('/var/log/vllm')
    log_dir.mkdir(parents=True, exist_ok=True)
    log_handlers = [
        logging.FileHandler('/var/log/vllm/kimi-deployment.log'),
        logging.StreamHandler()
    ]
except PermissionError:
    # Fallback to current directory if no permission
    log_handlers = [
        logging.FileHandler('kimi-deployment.log'),
        logging.StreamHandler()
    ]

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=log_handlers
)
logger = logging.getLogger(__name__)

@dataclass
class KimiDeploymentConfig:
    """Configuration for Kimi model deployment"""
    model_path: str = "/models/kimi-big-mama-368gb.gguf"
    host: str = "0.0.0.0"
    port: int = 8000
    max_model_len: int = 32768
    gpu_memory_utilization: float = 0.9
    tensor_parallel_size: int = 4
    pipeline_parallel_size: int = 1
    dtype: str = "auto"
    quantization: Optional[str] = None
    max_num_seqs: int = 128
    max_num_batched_tokens: int = 32768
    enable_prefix_caching: bool = True
    swap_space: float = 8.0
    enforce_eager: bool = False
    max_context_len_to_capture: int = 8192
    disable_custom_all_reduce: bool = False
    worker_use_ray: bool = False
    system_prompt: str = "You are Kimi, a helpful AI assistant created by Moonshot AI. You should provide accurate, helpful, and detailed responses."
    temperature: float = 0.7
    top_p: float = 0.9
    max_tokens: int = 2048
    stop_sequences: List[str] = None
    
    def __post_init__(self):
        if self.stop_sequences is None:
            self.stop_sequences = ["User:", "Assistant:", "\n\n"]

class SystemValidator:
    """Comprehensive system validation for deployment"""
    
    def __init__(self):
        self.validation_results = []
        self.is_valid = True
    
    def validate_all(self) -> bool:
        """Perform all system validations"""
        logger.info("Starting comprehensive system validation...")
        
        validations = [
            self._validate_gpu,
            self._validate_memory,
            self._validate_disk_space,
            self._validate_model_file,
            self._validate_dependencies,
            self._validate_permissions
        ]
        
        for validation in validations:
            try:
                result = validation()
                self.validation_results.append(result)
                if not result.get('passed', False):
                    self.is_valid = False
            except Exception as e:
                logger.error(f"Validation error: {e}")
                self.validation_results.append({
                    'test': validation.__name__,
                    'passed': False,
                    'error': str(e)
                })
                self.is_valid = False
        
        self._log_validation_summary()
        return self.is_valid
    
    def _validate_gpu(self) -> Dict[str, Any]:
        """Validate GPU availability and memory"""
        try:
            result = subprocess.run(['nvidia-smi', '--query-gpu=count,memory.total', 
                                   '--format=csv,noheader,nounits'], 
                                  capture_output=True, text=True, timeout=10)
            
            if result.returncode != 0:
                return {
                    'test': 'GPU Validation',
                    'passed': False,
                    'error': 'NVIDIA drivers not found or not working'
                }
            
            lines = result.stdout.strip().split('\n')
            gpu_count = len(lines)
            total_memory = 0
            
            for line in lines:
                parts = line.split(', ')
                if len(parts) >= 2:
                    total_memory += int(parts[1])
            
            if gpu_count < 1:
                return {
                    'test': 'GPU Validation',
                    'passed': False,
                    'error': 'No GPUs found'
                }
            
            if total_memory < 80000:  # Less than 80GB
                return {
                    'test': 'GPU Validation',
                    'passed': True,
                    'warning': f'Low GPU memory: {total_memory}MB total (recommended: 80GB+)'
                }
            
            return {
                'test': 'GPU Validation',
                'passed': True,
                'info': f'{gpu_count} GPUs with {total_memory}MB total memory'
            }
            
        except Exception as e:
            return {
                'test': 'GPU Validation',
                'passed': False,
                'error': str(e)
            }
    
    def _validate_memory(self) -> Dict[str, Any]:
        """Validate system memory"""
        try:
            memory = psutil.virtual_memory()
            total_gb = memory.total / (1024**3)
            
            if total_gb < 128:
                return {
                    'test': 'Memory Validation',
                    'passed': True,
                    'warning': f'Low system memory: {total_gb:.1f}GB (recommended: 128GB+)'
                }
            
            return {
                'test': 'Memory Validation',
                'passed': True,
                'info': f'{total_gb:.1f}GB system memory'
            }
            
        except Exception as e:
            return {
                'test': 'Memory Validation',
                'passed': False,
                'error': str(e)
            }
    
    def _validate_disk_space(self) -> Dict[str, Any]:
        """Validate disk space"""
        try:
            disk = psutil.disk_usage('/')
            free_gb = disk.free / (1024**3)
            
            if free_gb < 500:
                return {
                    'test': 'Disk Space Validation',
                    'passed': True,
                    'warning': f'Low disk space: {free_gb:.1f}GB free (recommended: 500GB+)'
                }
            
            return {
                'test': 'Disk Space Validation',
                'passed': True,
                'info': f'{free_gb:.1f}GB free disk space'
            }
            
        except Exception as e:
            return {
                'test': 'Disk Space Validation',
                'passed': False,
                'error': str(e)
            }
    
    def _validate_model_file(self) -> Dict[str, Any]:
        """Validate model file"""
        try:
            model_path = Path("/models/kimi-big-mama-368gb.gguf")
            
            if not model_path.exists():
                # Check for alternative locations
                alt_paths = [
                    "/models/kimi-model.gguf",
                    "/opt/vllm/models/kimi-big-mama-368gb.gguf",
                    "./kimi-big-mama-368gb.gguf"
                ]
                
                for alt_path in alt_paths:
                    if Path(alt_path).exists():
                        model_path = Path(alt_path)
                        break
                else:
                    return {
                        'test': 'Model File Validation',
                        'passed': False,
                        'error': 'Model file not found'
                    }
            
            file_size_gb = model_path.stat().st_size / (1024**3)
            
            if file_size_gb < 300:
                return {
                    'test': 'Model File Validation',
                    'passed': True,
                    'warning': f'Model file seems small: {file_size_gb:.1f}GB (expected: ~368GB)'
                }
            
            return {
                'test': 'Model File Validation',
                'passed': True,
                'info': f'Model file: {model_path} ({file_size_gb:.1f}GB)'
            }
            
        except Exception as e:
            return {
                'test': 'Model File Validation',
                'passed': False,
                'error': str(e)
            }
    
    def _validate_dependencies(self) -> Dict[str, Any]:
        """Validate system dependencies"""
        try:
            required_commands = ['python3', 'pip3', 'nvidia-smi', 'curl']
            missing_commands = []
            
            for cmd in required_commands:
                if not self._command_exists(cmd):
                    missing_commands.append(cmd)
            
            if missing_commands:
                return {
                    'test': 'Dependencies Validation',
                    'passed': False,
                    'error': f'Missing commands: {", ".join(missing_commands)}'
                }
            
            # Check vLLM installation
            try:
                result = subprocess.run(['python3', '-c', 'import vllm'], 
                                      capture_output=True, timeout=10)
                if result.returncode != 0:
                    return {
                        'test': 'Dependencies Validation',
                        'passed': False,
                        'error': 'vLLM not installed'
                    }
            except:
                return {
                    'test': 'Dependencies Validation',
                    'passed': False,
                    'error': 'vLLM not installed'
                }
            
            return {
                'test': 'Dependencies Validation',
                'passed': True,
                'info': 'All dependencies available'
            }
            
        except Exception as e:
            return {
                'test': 'Dependencies Validation',
                'passed': False,
                'error': str(e)
            }
    
    def _validate_permissions(self) -> Dict[str, Any]:
        """Validate file permissions"""
        try:
            test_paths = ['/var/log/vllm', '/tmp', '/models']
            permission_issues = []
            
            for path in test_paths:
                path_obj = Path(path)
                if path_obj.exists():
                    if not os.access(path, os.W_OK):
                        permission_issues.append(f'No write access to {path}')
            
            if permission_issues:
                return {
                    'test': 'Permissions Validation',
                    'passed': False,
                    'error': '; '.join(permission_issues)
                }
            
            return {
                'test': 'Permissions Validation',
                'passed': True,
                'info': 'Permissions OK'
            }
            
        except Exception as e:
            return {
                'test': 'Permissions Validation',
                'passed': False,
                'error': str(e)
            }
    
    def _command_exists(self, command: str) -> bool:
        """Check if command exists"""
        try:
            result = subprocess.run(['which', command], capture_output=True, timeout=5)
            return result.returncode == 0
        except:
            return False
    
    def _log_validation_summary(self):
        """Log validation summary"""
        logger.info("=== System Validation Summary ===")
        for result in self.validation_results:
            status = "✅ PASS" if result.get('passed') else "❌ FAIL"
            logger.info(f"{status} {result['test']}")
            if 'info' in result:
                logger.info(f"   Info: {result['info']}")
            if 'warning' in result:
                logger.warning(f"   Warning: {result['warning']}")
            if 'error' in result:
                logger.error(f"   Error: {result['error']}")

class KimiModelService:
    """Main service class for Kimi model deployment"""
    
    def __init__(self, config: KimiDeploymentConfig):
        self.config = config
        self.process = None
        self.pid_file = Path("/var/run/vllm-kimi.pid")
        self.log_file = Path("/var/log/vllm/service.log")
        self.is_running = False
        self.start_time = None
        self.health_checker = HealthChecker(config.host, config.port)
        
    def start(self) -> bool:
        """Start the Kimi model service"""
        try:
            if self.is_service_running():
                logger.warning("Service is already running")
                return True
            
            logger.info("Starting Kimi model service...")
            
            # Validate prerequisites
            validator = SystemValidator()
            if not validator.validate_all():
                logger.error("System validation failed")
                return False
            
            # Build vLLM command
            cmd = self._build_vllm_command()
            logger.info(f"Starting vLLM with command: {' '.join(cmd)}")
            
            # Create log directory
            self.log_file.parent.mkdir(parents=True, exist_ok=True)
            
            # Start process
            with open(self.log_file, 'a') as log_file:
                self.process = subprocess.Popen(
                    cmd,
                    stdout=log_file,
                    stderr=subprocess.STDOUT,
                    preexec_fn=os.setsid,
                    env=self._get_environment()
                )
            
            # Save PID
            with open(self.pid_file, 'w') as f:
                f.write(str(self.process.pid))
            
            # Wait for service to be ready
            if self._wait_for_service():
                self.is_running = True
                self.start_time = datetime.now()
                logger.info("Kimi model service started successfully!")
                return True
            else:
                logger.error("Failed to start service within timeout")
                self.stop()
                return False
                
        except Exception as e:
            logger.error(f"Error starting service: {e}")
            return False
    
    def stop(self) -> bool:
        """Stop the service"""
        try:
            logger.info("Stopping Kimi model service...")
            
            if self.process:
                # Graceful shutdown
                os.killpg(os.getpgid(self.process.pid), signal.SIGTERM)
                
                # Wait for process to stop
                for i in range(30):
                    if self.process.poll() is not None:
                        break
                    time.sleep(1)
                else:
                    # Force kill if still running
                    os.killpg(os.getpgid(self.process.pid), signal.SIGKILL)
                    self.process.wait()
                
                self.process = None
            
            # Clean up PID file
            if self.pid_file.exists():
                self.pid_file.unlink()
            
            self.is_running = False
            logger.info("Service stopped successfully")
            return True
            
        except Exception as e:
            logger.error(f"Error stopping service: {e}")
            return False
    
    def restart(self) -> bool:
        """Restart the service"""
        logger.info("Restarting Kimi model service...")
        self.stop()
        time.sleep(5)
        return self.start()
    
    def status(self) -> Dict[str, Any]:
        """Get service status"""
        return {
            'running': self.is_service_running(),
            'pid': self._get_pid(),
            'uptime': self._get_uptime(),
            'health': self.health_checker.check_health() if self.is_service_running() else None,
            'config': asdict(self.config)
        }
    
    def is_service_running(self) -> bool:
        """Check if service is running"""
        try:
            if self.pid_file.exists():
                pid = int(self.pid_file.read_text().strip())
                return psutil.pid_exists(pid)
            return False
        except:
            return False
    
    def _get_pid(self) -> Optional[int]:
        """Get service PID"""
        try:
            if self.pid_file.exists():
                return int(self.pid_file.read_text().strip())
        except:
            pass
        return None
    
    def _get_uptime(self) -> Optional[str]:
        """Get service uptime"""
        if self.start_time:
            uptime = datetime.now() - self.start_time
            return str(uptime).split('.')[0]
        return None
    
    def _build_vllm_command(self) -> List[str]:
        """Build vLLM command"""
        cmd = [
            'python3', '-m', 'vllm.entrypoints.openai.api_server',
            '--model', self.config.model_path,
            '--host', self.config.host,
            '--port', str(self.config.port),
            '--max-model-len', str(self.config.max_model_len),
            '--gpu-memory-utilization', str(self.config.gpu_memory_utilization),
            '--max-num-seqs', str(self.config.max_num_seqs),
            '--max-num-batched-tokens', str(self.config.max_num_batched_tokens),
        ]
        
        # Add optional parameters
        if self.config.tensor_parallel_size > 1:
            cmd.extend(['--tensor-parallel-size', str(self.config.tensor_parallel_size)])
        
        if self.config.pipeline_parallel_size > 1:
            cmd.extend(['--pipeline-parallel-size', str(self.config.pipeline_parallel_size)])
        
        if self.config.dtype != 'auto':
            cmd.extend(['--dtype', self.config.dtype])
        
        if self.config.quantization:
            cmd.extend(['--quantization', self.config.quantization])
        
        if self.config.enable_prefix_caching:
            cmd.append('--enable-prefix-caching')
        
        if self.config.swap_space > 0:
            cmd.extend(['--swap-space', str(self.config.swap_space)])
        
        if self.config.enforce_eager:
            cmd.append('--enforce-eager')
        
        if self.config.max_context_len_to_capture > 0:
            cmd.extend(['--max-context-len-to-capture', str(self.config.max_context_len_to_capture)])
        
        if self.config.disable_custom_all_reduce:
            cmd.append('--disable-custom-all-reduce')
        
        if self.config.worker_use_ray:
            cmd.append('--worker-use-ray')
        
        return cmd
    
    def _get_environment(self) -> Dict[str, str]:
        """Get environment variables"""
        env = os.environ.copy()
        env.update({
            'CUDA_VISIBLE_DEVICES': '0,1,2,3',
            'VLLM_ATTENTION_BACKEND': 'FLASHINFER',
            'HF_HOME': '/var/lib/vllm/huggingface',
            'VLLM_WORKER_MULTIPROC_METHOD': 'spawn',
            'TOKENIZERS_PARALLELISM': 'false',
            'OMP_NUM_THREADS': '8'
        })
        return env
    
    def _wait_for_service(self, timeout: int = 300) -> bool:
        """Wait for service to be ready"""
        logger.info(f"Waiting for service to be ready (timeout: {timeout}s)...")
        start_time = time.time()
        
        while time.time() - start_time < timeout:
            try:
                health_status = self.health_checker.check_health()
                if health_status.get('status') == 'healthy':
                    logger.info("Service is ready!")
                    return True
            except:
                pass
            
            time.sleep(5)
        
        logger.error("Service failed to become ready within timeout")
        return False

class HealthChecker:
    """Health checking for the service"""
    
    def __init__(self, host: str, port: int, timeout: int = 30):
        self.host = host
        self.port = port
        self.timeout = timeout
        self.base_url = f"http://{host}:{port}"
    
    def check_health(self) -> Dict[str, Any]:
        """Perform health check"""
        try:
            response = requests.get(f"{self.base_url}/health", timeout=self.timeout)
            if response.status_code == 200:
                return {
                    'status': 'healthy',
                    'data': response.json(),
                    'timestamp': datetime.now().isoformat()
                }
            else:
                return {
                    'status': 'unhealthy',
                    'error': f'HTTP {response.status_code}',
                    'timestamp': datetime.now().isoformat()
                }
        except Exception as e:
            return {
                'status': 'unhealthy',
                'error': str(e),
                'timestamp': datetime.now().isoformat()
            }

class DeploymentMonitor:
    """Monitor for deployment status and performance"""
    
    def __init__(self, service: KimiModelService):
        self.service = service
        self.is_monitoring = False
        self.monitor_thread = None
        self.metrics = {}
    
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
                if self.service.is_service_running():
                    status = self.service.status()
                    self.metrics = status
                    
                    # Log status periodically
                    logger.info(f"Service status: Running (Uptime: {status.get('uptime', 'Unknown')})")
                    
                    # Check for issues
                    health = status.get('health', {})
                    if health.get('status') != 'healthy':
                        logger.warning(f"Service health issue: {health.get('error', 'Unknown error')}")
                
                time.sleep(30)  # Check every 30 seconds
                
            except Exception as e:
                logger.error(f"Monitoring error: {e}")
                time.sleep(30)

def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description='Deploy Kimi model with vLLM')
    parser.add_argument('command', choices=['deploy', 'stop', 'status', 'restart', 'validate'],
                       help='Command to execute')
    parser.add_argument('--config', default='/etc/vllm/kimi-config.json',
                       help='Configuration file path')
    parser.add_argument('--model-path', help='Path to GGUF model file')
    parser.add_argument('--host', default='0.0.0.0', help='Host to bind to')
    parser.add_argument('--port', type=int, default=8000, help='Port to bind to')
    parser.add_argument('--tensor-parallel', type=int, help='Tensor parallel size')
    parser.add_argument('--daemon', action='store_true', help='Run as daemon')
    
    args = parser.parse_args()
    
    # Handle daemon mode
    if args.daemon and args.command == 'deploy':
        pid = os.fork()
        if pid > 0:
            print(f"Deployment daemon started with PID: {pid}")
            sys.exit(0)
        
        # Create new session
        os.setsid()
        os.umask(0)
        
        # Redirect standard file descriptors
        sys.stdout = open('/dev/null', 'w')
        sys.stderr = open('/dev/null', 'w')
        sys.stdin = open('/dev/null', 'r')
    
    # Load configuration
    config_file = Path(args.config)
    if config_file.exists():
        with open(config_file, 'r') as f:
            config_data = json.load(f)
        config = KimiDeploymentConfig(**config_data)
    else:
        config = KimiDeploymentConfig()
    
    # Override config with command line arguments
    if args.model_path:
        config.model_path = args.model_path
    if args.host:
        config.host = args.host
    if args.port:
        config.port = args.port
    if args.tensor_parallel:
        config.tensor_parallel_size = args.tensor_parallel
    
    # Create service
    service = KimiModelService(config)
    
    # Execute command
    if args.command == 'validate':
        validator = SystemValidator()
        is_valid = validator.validate_all()
        sys.exit(0 if is_valid else 1)
    
    elif args.command == 'deploy':
        success = service.start()
        if success:
            # Start monitoring
            monitor = DeploymentMonitor(service)
            monitor.start_monitoring()
            
            # Keep running
            try:
                while service.is_service_running():
                    time.sleep(1)
            except KeyboardInterrupt:
                logger.info("Received interrupt signal")
                service.stop()
                monitor.stop_monitoring()
        
        sys.exit(0 if success else 1)
    
    elif args.command == 'stop':
        success = service.stop()
        sys.exit(0 if success else 1)
    
    elif args.command == 'status':
        status = service.status()
        print(json.dumps(status, indent=2))
        sys.exit(0)
    
    elif args.command == 'restart':
        success = service.restart()
        sys.exit(0 if success else 1)

if __name__ == '__main__':
    main()