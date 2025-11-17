#!/usr/bin/env python3
"""
vLLM Monitoring Dashboard for Kimi Model
Real-time monitoring with web interface
"""

import asyncio
import json
import time
import logging
from datetime import datetime, timedelta
from collections import deque
from typing import Dict, List, Optional
import aiohttp
import aiohttp.web as web
import psutil
import subprocess
from prometheus_client import Counter, Histogram, Gauge, generate_latest

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Prometheus metrics
request_count = Counter('vllm_dashboard_requests_total', 'Total requests to dashboard')
response_time = Histogram('vllm_dashboard_response_time_seconds', 'Response time')
gpu_memory_usage = Gauge('vllm_gpu_memory_usage_mb', 'GPU memory usage in MB', ['gpu_index', 'gpu_name'])
gpu_utilization = Gauge('vllm_gpu_utilization_percent', 'GPU utilization percentage', ['gpu_index', 'gpu_name'])
service_status = Gauge('vllm_service_status', 'Service status (1=healthy, 0=unhealthy)')

class MetricsCollector:
    """Collect metrics from vLLM service and system"""
    
    def __init__(self, vllm_host: str = "localhost", vllm_port: int = 8000):
        self.vllm_host = vllm_host
        self.vllm_port = vllm_port
        self.base_url = f"http://{vllm_host}:{vllm_port}"
        self.metrics_history = deque(maxlen=1000)
        self.is_collecting = False
        
    async def collect_metrics(self) -> Dict:
        """Collect all metrics"""
        metrics = {
            "timestamp": datetime.now().isoformat(),
            "vllm": await self._collect_vllm_metrics(),
            "gpu": self._collect_gpu_metrics(),
            "system": self._collect_system_metrics(),
            "service": await self._collect_service_status()
        }
        
        self.metrics_history.append(metrics)
        self._update_prometheus_metrics(metrics)
        return metrics
    
    async def _collect_vllm_metrics(self) -> Dict:
        """Collect vLLM-specific metrics"""
        try:
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as session:
                # Get health status
                async with session.get(f"{self.base_url}/health") as response:
                    if response.status == 200:
                        health_data = await response.json()
                    else:
                        health_data = {"status": "error", "code": response.status}
                
                # Get metrics if available
                metrics_data = {}
                try:
                    async with session.get(f"{self.base_url}/metrics") as response:
                        if response.status == 200:
                            metrics_data = await response.json()
                except:
                    pass
                
                return {
                    "health": health_data,
                    "metrics": metrics_data
                }
        except Exception as e:
            logger.error(f"Failed to collect vLLM metrics: {e}")
            return {"health": {"status": "error", "error": str(e)}, "metrics": {}}
    
    def _collect_gpu_metrics(self) -> Dict:
        """Collect GPU metrics"""
        try:
            # Use nvidia-smi to get GPU metrics
            result = subprocess.run([
                "nvidia-smi", 
                "--query-gpu=index,name,memory.used,memory.total,utilization.gpu,temperature.gpu,power.draw",
                "--format=csv,noheader,nounits"
            ], capture_output=True, text=True, timeout=10)
            
            if result.returncode == 0:
                gpus = []
                for line in result.stdout.strip().split('\n'):
                    if line:
                        parts = line.split(', ')
                        if len(parts) >= 7:
                            gpus.append({
                                "index": int(parts[0]),
                                "name": parts[1],
                                "memory_used": int(parts[2]),
                                "memory_total": int(parts[3]),
                                "utilization": int(parts[4]),
                                "temperature": int(parts[5]),
                                "power_draw": float(parts[6])
                            })
                return {"gpus": gpus, "count": len(gpus)}
        except Exception as e:
            logger.error(f"Failed to collect GPU metrics: {e}")
            return {"gpus": [], "count": 0, "error": str(e)}
    
    def _collect_system_metrics(self) -> Dict:
        """Collect system metrics"""
        try:
            # CPU metrics
            cpu_percent = psutil.cpu_percent(interval=1)
            cpu_count = psutil.cpu_count()
            cpu_freq = psutil.cpu_freq()
            
            # Memory metrics
            memory = psutil.virtual_memory()
            swap = psutil.swap_memory()
            
            # Disk metrics
            disk = psutil.disk_usage('/')
            disk_io = psutil.disk_io_counters()
            
            # Network metrics
            network = psutil.net_io_counters()
            
            return {
                "cpu": {
                    "usage_percent": cpu_percent,
                    "count": cpu_count,
                    "frequency_mhz": cpu_freq.current if cpu_freq else None
                },
                "memory": {
                    "total": memory.total,
                    "available": memory.available,
                    "used": memory.used,
                    "percentage": memory.percent
                },
                "swap": {
                    "total": swap.total,
                    "used": swap.used,
                    "percentage": swap.percent
                },
                "disk": {
                    "total": disk.total,
                    "used": disk.used,
                    "free": disk.free,
                    "percentage": (disk.used / disk.total) * 100
                },
                "network": {
                    "bytes_sent": network.bytes_sent,
                    "bytes_recv": network.bytes_recv,
                    "packets_sent": network.packets_sent,
                    "packets_recv": network.packets_recv
                }
            }
        except Exception as e:
            logger.error(f"Failed to collect system metrics: {e}")
            return {"error": str(e)}
    
    async def _collect_service_status(self) -> Dict:
        """Collect service status"""
        try:
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=5)) as session:
                async with session.get(f"{self.base_url}/health") as response:
                    return {
                        "status": "healthy" if response.status == 200 else "unhealthy",
                        "http_code": response.status
                    }
        except Exception as e:
            return {"status": "unhealthy", "error": str(e)}
    
    def _update_prometheus_metrics(self, metrics: Dict):
        """Update Prometheus metrics"""
        try:
            # GPU metrics
            for gpu in metrics.get("gpu", {}).get("gpus", []):
                gpu_memory_usage.labels(
                    gpu_index=str(gpu["index"]), 
                    gpu_name=gpu["name"]
                ).set(gpu["memory_used"])
                
                gpu_utilization.labels(
                    gpu_index=str(gpu["index"]), 
                    gpu_name=gpu["name"]
                ).set(gpu["utilization"])
            
            # Service status
            service_healthy = 1 if metrics.get("service", {}).get("status") == "healthy" else 0
            service_status.set(service_healthy)
            
        except Exception as e:
            logger.error(f"Failed to update Prometheus metrics: {e}")

class DashboardHandler:
    """Handle dashboard web requests"""
    
    def __init__(self, metrics_collector: MetricsCollector):
        self.metrics_collector = metrics_collector
        
    async def handle_dashboard(self, request):
        """Serve main dashboard page"""
        request_count.inc()
        start_time = time.time()
        
        html_content = self._generate_dashboard_html()
        
        response_time.observe(time.time() - start_time)
        return web.Response(text=html_content, content_type='text/html')
    
    async def handle_metrics(self, request):
        """Serve current metrics as JSON"""
        request_count.inc()
        start_time = time.time()
        
        metrics = await self.metrics_collector.collect_metrics()
        
        response_time.observe(time.time() - start_time)
        return web.Response(text=json.dumps(metrics, indent=2), content_type='application/json')
    
    async def handle_metrics_history(self, request):
        """Serve metrics history"""
        request_count.inc()
        start_time = time.time()
        
        history = list(self.metrics_collector.metrics_history)
        
        response_time.observe(time.time() - start_time)
        return web.Response(text=json.dumps(history, indent=2), content_type='application/json')
    
    async def handle_prometheus_metrics(self, request):
        """Serve Prometheus metrics"""
        request_count.inc()
        return web.Response(text=generate_latest(), content_type='text/plain')
    
    async def handle_health(self, request):
        """Health check endpoint"""
        request_count.inc()
        
        health_status = {
            "status": "healthy",
            "timestamp": datetime.now().isoformat(),
            "version": "1.0.0"
        }
        
        return web.Response(text=json.dumps(health_status), content_type='application/json')
    
    def _generate_dashboard_html(self) -> str:
        """Generate dashboard HTML"""
        return f"""
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>vLLM Kimi Model Dashboard</title>
    <style>
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 20px;
            background-color: #f5f5f5;
        }}
        .container {{
            max-width: 1200px;
            margin: 0 auto;
        }}
        .header {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
            border-radius: 10px;
            margin-bottom: 30px;
            text-align: center;
        }}
        .metrics-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }}
        .metric-card {{
            background: white;
            padding: 20px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }}
        .metric-title {{
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 15px;
            color: #333;
        }}
        .metric-value {{
            font-size: 24px;
            font-weight: bold;
            color: #667eea;
        }}
        .status-healthy {{
            color: #28a745;
        }}
        .status-unhealthy {{
            color: #dc3545;
        }}
        .gpu-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 15px;
        }}
        .gpu-card {{
            background: white;
            padding: 15px;
            border-radius: 8px;
            border-left: 4px solid #667eea;
        }}
        .progress-bar {{
            width: 100%;
            height: 8px;
            background-color: #e9ecef;
            border-radius: 4px;
            overflow: hidden;
            margin-top: 10px;
        }}
        .progress-fill {{
            height: 100%;
            background: linear-gradient(90deg, #667eea, #764ba2);
            transition: width 0.3s ease;
        }}
        .refresh-info {{
            text-align: center;
            color: #666;
            margin-top: 20px;
        }}
        .endpoint-links {{
            background: white;
            padding: 20px;
            border-radius: 10px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            margin-top: 20px;
        }}
        .endpoint-links a {{
            display: inline-block;
            margin: 5px;
            padding: 8px 16px;
            background: #667eea;
            color: white;
            text-decoration: none;
            border-radius: 5px;
            font-size: 14px;
        }}
        .endpoint-links a:hover {{
            background: #5a6fd8;
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🚀 vLLM Kimi Model Dashboard</h1>
            <p>Real-time monitoring for Big Mama (368GB) model</p>
        </div>
        
        <div class="metrics-grid">
            <div class="metric-card">
                <div class="metric-title">Service Status</div>
                <div class="metric-value" id="service-status">Loading...</div>
            </div>
            <div class="metric-card">
                <div class="metric-title">GPU Count</div>
                <div class="metric-value" id="gpu-count">Loading...</div>
            </div>
            <div class="metric-card">
                <div class="metric-title">System Memory</div>
                <div class="metric-value" id="system-memory">Loading...</div>
            </div>
            <div class="metric-card">
                <div class="metric-title">CPU Usage</div>
                <div class="metric-value" id="cpu-usage">Loading...</div>
            </div>
        </div>
        
        <div class="metric-card">
            <div class="metric-title">GPU Details</div>
            <div class="gpu-grid" id="gpu-details">
                Loading...
            </div>
        </div>
        
        <div class="endpoint-links">
            <h3>API Endpoints</h3>
            <a href="/metrics" target="_blank">Current Metrics (JSON)</a>
            <a href="/metrics/history" target="_blank">Metrics History</a>
            <a href="/metrics/prometheus" target="_blank">Prometheus Metrics</a>
            <a href="/health" target="_blank">Health Check</a>
            <a href="http://localhost:8000/docs" target="_blank">vLLM API Docs</a>
        </div>
        
        <div class="refresh-info">
            <p>Dashboard refreshes every 30 seconds • Last updated: <span id="last-update">Loading...</span></p>
        </div>
    </div>
    
    <script>
        async function updateDashboard() {{
            try {{
                const response = await fetch('/metrics');
                const data = await response.json();
                
                // Update service status
                const serviceStatus = document.getElementById('service-status');
                const serviceHealth = data.service?.status || 'unknown';
                serviceStatus.textContent = serviceHealth.toUpperCase();
                serviceStatus.className = 'metric-value ' + (serviceHealth === 'healthy' ? 'status-healthy' : 'status-unhealthy');
                
                // Update GPU count
                const gpuCount = document.getElementById('gpu-count');
                gpuCount.textContent = data.gpu?.count || 0;
                
                // Update system memory
                const systemMemory = document.getElementById('system-memory');
                const mem = data.system?.memory;
                if (mem) {{
                    const usedGB = (mem.used / (1024**3)).toFixed(1);
                    const totalGB = (mem.total / (1024**3)).toFixed(1);
                    systemMemory.textContent = `${{usedGB}}GB / ${{totalGB}}GB (${{mem.percentage.toFixed(1)}}%)`;
                }}
                
                // Update CPU usage
                const cpuUsage = document.getElementById('cpu-usage');
                const cpu = data.system?.cpu;
                if (cpu) {{
                    cpuUsage.textContent = `${{cpu.usage_percent.toFixed(1)}}%`;
                }}
                
                // Update GPU details
                const gpuDetails = document.getElementById('gpu-details');
                const gpus = data.gpu?.gpus || [];
                gpuDetails.innerHTML = gpus.map(gpu => `
                    <div class="gpu-card">
                        <strong>${{gpu.name}}</strong><br>
                        Memory: ${{gpu.memory_used}}MB / ${{gpu.memory_total}}MB<br>
                        Utilization: ${{gpu.utilization}}%<br>
                        Temperature: ${{gpu.temperature}}°C<br>
                        Power: ${{gpu.power_draw}}W
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${{(gpu.memory_used / gpu.memory_total) * 100}}%"></div>
                        </div>
                    </div>
                `).join('');
                
                // Update last update time
                document.getElementById('last-update').textContent = new Date().toLocaleTimeString();
                
            }} catch (error) {{
                console.error('Failed to update dashboard:', error);
            }}
        }}
        
        // Initial update
        updateDashboard();
        
        // Update every 30 seconds
        setInterval(updateDashboard, 30000);
    </script>
</body>
</html>
"""

class MonitoringDashboard:
    """Main dashboard application"""
    
    def __init__(self, host: str = "0.0.0.0", port: int = 8080, vllm_host: str = "localhost", vllm_port: int = 8000):
        self.host = host
        self.port = port
        self.metrics_collector = MetricsCollector(vllm_host, vllm_port)
        self.dashboard_handler = DashboardHandler(self.metrics_collector)
        self.app = web.Application()
        self._setup_routes()
        
    def _setup_routes(self):
        """Setup web routes"""
        self.app.router.add_get('/', self.dashboard_handler.handle_dashboard)
        self.app.router.add_get('/metrics', self.dashboard_handler.handle_metrics)
        self.app.router.add_get('/metrics/history', self.dashboard_handler.handle_metrics_history)
        self.app.router.add_get('/metrics/prometheus', self.dashboard_handler.handle_prometheus_metrics)
        self.app.router.add_get('/health', self.dashboard_handler.handle_health)
        
    async def start_metrics_collection(self):
        """Start background metrics collection"""
        self.metrics_collector.is_collecting = True
        while self.metrics_collector.is_collecting:
            try:
                await self.metrics_collector.collect_metrics()
                await asyncio.sleep(30)  # Collect every 30 seconds
            except Exception as e:
                logger.error(f"Metrics collection error: {e}")
                await asyncio.sleep(30)
    
    async def start(self):
        """Start the dashboard"""
        # Start background metrics collection
        asyncio.create_task(self.start_metrics_collection())
        
        # Start web server
        runner = web.AppRunner(self.app)
        await runner.setup()
        site = web.TCPSite(runner, self.host, self.port)
        await site.start()
        
        logger.info(f"Dashboard started at http://{self.host}:{self.port}")
        
        # Keep running
        try:
            await asyncio.Event().wait()
        except KeyboardInterrupt:
            logger.info("Dashboard shutting down...")
            self.metrics_collector.is_collecting = False
            await runner.cleanup()

def main():
    """Main entry point"""
    import argparse
    
    parser = argparse.ArgumentParser(description="vLLM Monitoring Dashboard")
    parser.add_argument("--host", default="0.0.0.0", help="Dashboard host")
    parser.add_argument("--port", type=int, default=8080, help="Dashboard port")
    parser.add_argument("--vllm-host", default="localhost", help="vLLM service host")
    parser.add_argument("--vllm-port", type=int, default=8000, help="vLLM service port")
    
    args = parser.parse_args()
    
    # Create and start dashboard
    dashboard = MonitoringDashboard(
        host=args.host,
        port=args.port,
        vllm_host=args.vllm_host,
        vllm_port=args.vllm_port
    )
    
    # Run dashboard
    asyncio.run(dashboard.start())

if __name__ == "__main__":
    main()