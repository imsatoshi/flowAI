#!/usr/bin/env python3

"""
VLLM Kimi Model Monitoring Dashboard
Real-time monitoring and analytics for the Kimi model deployment
"""

import asyncio
import json
import time
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
from dataclasses import dataclass, asdict
from pathlib import Path
import websockets
import aiohttp
from aiohttp import web
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from collections import deque, defaultdict
import numpy as np
import psutil
import GPUtil

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@dataclass
class MetricsSnapshot:
    """Snapshot of system and model metrics"""
    timestamp: datetime
    cpu_percent: float
    memory_percent: float
    gpu_memory_used: int
    gpu_memory_total: int
    gpu_utilization: float
    requests_per_second: float
    average_response_time: float
    token_throughput: float
    active_requests: int
    queue_size: int
    error_rate: float

@dataclass
class ModelMetrics:
    """Model-specific metrics"""
    total_requests: int
    successful_requests: int
    failed_requests: int
    average_tokens_per_request: float
    average_response_time: float
    token_throughput: float
    cache_hit_rate: float
    model_load_time: float

class MetricsCollector:
    """Collects metrics from vLLM service and system"""
    
    def __init__(self, vllm_url: str = "http://localhost:8000"):
        self.vllm_url = vllm_url
        self.metrics_history: deque[MetricsSnapshot] = deque(maxlen=1000)
        self.model_metrics = ModelMetrics(0, 0, 0, 0.0, 0.0, 0.0, 0.0, 0.0)
        self.request_times: deque[float] = deque(maxlen=100)
        self.token_counts: deque[int] = deque(maxlen=100)
        
    async def collect_system_metrics(self) -> Dict[str, Any]:
        """Collect system-level metrics"""
        try:
            # CPU and Memory
            cpu_percent = psutil.cpu_percent(interval=1)
            memory = psutil.virtual_memory()
            
            # GPU metrics
            gpu_metrics = {}
            try:
                gpus = GPUtil.getGPUs()
                if gpus:
                    gpu = gpus[0]  # Assume first GPU
                    gpu_metrics = {
                        'memory_used': gpu.memoryUsed,
                        'memory_total': gpu.memoryTotal,
                        'utilization': gpu.load * 100,
                        'temperature': gpu.temperature
                    }
            except Exception as e:
                logger.warning(f"Could not get GPU metrics: {e}")
            
            return {
                'cpu_percent': cpu_percent,
                'memory_percent': memory.percent,
                'gpu_metrics': gpu_metrics,
                'timestamp': datetime.now()
            }
        except Exception as e:
            logger.error(f"Error collecting system metrics: {e}")
            return {}
    
    async def collect_vllm_metrics(self) -> Dict[str, Any]:
        """Collect metrics from vLLM service"""
        try:
            async with aiohttp.ClientSession() as session:
                # Get health status
                try:
                    async with session.get(f"{self.vllm_url}/health") as response:
                        health_data = await response.json()
                except:
                    health_data = {"status": "unknown"}
                
                # Get metrics (if available)
                metrics_data = {}
                try:
                    async with session.get(f"{self.vllm_url}/metrics") as response:
                        metrics_text = await response.text()
                        # Parse Prometheus metrics
                        metrics_data = self._parse_prometheus_metrics(metrics_text)
                except:
                    pass
                
                return {
                    'health': health_data,
                    'metrics': metrics_data,
                    'timestamp': datetime.now()
                }
        except Exception as e:
            logger.error(f"Error collecting vLLM metrics: {e}")
            return {}
    
    def _parse_prometheus_metrics(self, metrics_text: str) -> Dict[str, float]:
        """Parse Prometheus metrics text"""
        metrics = {}
        for line in metrics_text.split('\n'):
            if line and not line.startswith('#'):
                try:
                    parts = line.split(' ')
                    if len(parts) >= 2:
                        metric_name = parts[0]
                        metric_value = float(parts[1])
                        metrics[metric_name] = metric_value
                except:
                    continue
        return metrics
    
    async def collect_metrics(self) -> Optional[MetricsSnapshot]:
        """Collect all metrics and create a snapshot"""
        try:
            system_metrics = await self.collect_system_metrics()
            vllm_metrics = await self.collect_vllm_metrics()
            
            # Calculate derived metrics
            requests_per_second = self._calculate_requests_per_second()
            avg_response_time = self._calculate_average_response_time()
            token_throughput = self._calculate_token_throughput()
            error_rate = self._calculate_error_rate()
            
            snapshot = MetricsSnapshot(
                timestamp=datetime.now(),
                cpu_percent=system_metrics.get('cpu_percent', 0.0),
                memory_percent=system_metrics.get('memory_percent', 0.0),
                gpu_memory_used=system_metrics.get('gpu_metrics', {}).get('memory_used', 0),
                gpu_memory_total=system_metrics.get('gpu_metrics', {}).get('memory_total', 1),
                gpu_utilization=system_metrics.get('gpu_metrics', {}).get('utilization', 0.0),
                requests_per_second=requests_per_second,
                average_response_time=avg_response_time,
                token_throughput=token_throughput,
                active_requests=vllm_metrics.get('metrics', {}).get('vllm:request_queue_size', 0),
                queue_size=vllm_metrics.get('metrics', {}).get('vllm:request_queue_size', 0),
                error_rate=error_rate
            )
            
            self.metrics_history.append(snapshot)
            return snapshot
            
        except Exception as e:
            logger.error(f"Error collecting metrics snapshot: {e}")
            return None
    
    def _calculate_requests_per_second(self) -> float:
        """Calculate requests per second from recent data"""
        if len(self.request_times) < 2:
            return 0.0
        
        recent_times = list(self.request_times)[-10:]
        if len(recent_times) < 2:
            return 0.0
        
        time_diff = recent_times[-1] - recent_times[0]
        if time_diff > 0:
            return (len(recent_times) - 1) / time_diff
        return 0.0
    
    def _calculate_average_response_time(self) -> float:
        """Calculate average response time"""
        if not self.request_times:
            return 0.0
        return sum(self.request_times) / len(self.request_times)
    
    def _calculate_token_throughput(self) -> float:
        """Calculate token throughput"""
        if not self.token_counts:
            return 0.0
        
        recent_tokens = list(self.token_counts)[-10:]
        if len(recent_tokens) < 2:
            return 0.0
        
        total_tokens = sum(recent_tokens)
        time_span = 10  # Assume 10 seconds of data
        return total_tokens / time_span
    
    def _calculate_error_rate(self) -> float:
        """Calculate error rate"""
        if self.model_metrics.total_requests == 0:
            return 0.0
        return self.model_metrics.failed_requests / self.model_metrics.total_requests

class DashboardServer:
    """Web dashboard server"""
    
    def __init__(self, host: str = "0.0.0.0", port: int = 8080):
        self.host = host
        self.port = port
        self.metrics_collector = MetricsCollector()
        self.app = web.Application()
        self.setup_routes()
        
    def setup_routes(self):
        """Setup web routes"""
        self.app.router.add_get('/', self.index_handler)
        self.app.router.add_get('/api/metrics', self.metrics_handler)
        self.app.router.add_get('/api/metrics/history', self.metrics_history_handler)
        self.app.router.add_get('/api/health', self.health_handler)
        self.app.router.add_static('/static', Path(__file__).parent / 'static')
        
    async def index_handler(self, request):
        """Serve the dashboard HTML"""
        html_content = self.generate_dashboard_html()
        return web.Response(text=html_content, content_type='text/html')
    
    async def metrics_handler(self, request):
        """Return current metrics"""
        metrics = await self.metrics_collector.collect_metrics()
        if metrics:
            return web.json_response(asdict(metrics))
        else:
            return web.json_response({"error": "No metrics available"}, status=503)
    
    async def metrics_history_handler(self, request):
        """Return metrics history"""
        history = list(self.metrics_collector.metrics_history)[-100:]  # Last 100 snapshots
        return web.json_response([asdict(snapshot) for snapshot in history])
    
    async def health_handler(self, request):
        """Health check endpoint"""
        return web.json_response({
            "status": "healthy",
            "timestamp": datetime.now().isoformat(),
            "service": "kimi-model-monitoring"
        })
    
    def generate_dashboard_html(self) -> str:
        """Generate dashboard HTML"""
        return f"""
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Kimi Model Monitoring Dashboard</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        body {{
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            margin: 0;
            padding: 20px;
            background: #f5f5f5;
        }}
        .header {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 10px;
            margin-bottom: 20px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }}
        .metrics-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin-bottom: 20px;
        }}
        .metric-card {{
            background: white;
            padding: 20px;
            border-radius: 10px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            border-left: 4px solid #667eea;
        }}
        .metric-value {{
            font-size: 2em;
            font-weight: bold;
            color: #333;
            margin: 10px 0;
        }}
        .metric-label {{
            color: #666;
            font-size: 0.9em;
            text-transform: uppercase;
            letter-spacing: 1px;
        }}
        .chart-container {{
            background: white;
            padding: 20px;
            border-radius: 10px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            margin-bottom: 20px;
        }}
        .status-indicator {{
            display: inline-block;
            width: 12px;
            height: 12px;
            border-radius: 50%;
            margin-right: 8px;
        }}
        .status-healthy {{ background: #4CAF50; }}
        .status-warning {{ background: #FF9800; }}
        .status-error {{ background: #F44336; }}
        .refresh-button {{
            background: #667eea;
            color: white;
            border: none;
            padding: 10px 20px;
            border-radius: 5px;
            cursor: pointer;
            font-size: 14px;
        }}
        .refresh-button:hover {{
            background: #5a6fd8;
        }}
    </style>
</head>
<body>
    <div class="header">
        <h1>🚀 Kimi Model Monitoring Dashboard</h1>
        <p>Real-time monitoring and analytics for vLLM deployment</p>
        <button class="refresh-button" onclick="refreshData()">🔄 Refresh</button>
    </div>
    
    <div class="metrics-grid" id="metricsGrid">
        <!-- Metrics will be populated here -->
    </div>
    
    <div class="chart-container">
        <h3>📊 Performance Metrics Over Time</h3>
        <canvas id="performanceChart"></canvas>
    </div>
    
    <div class="chart-container">
        <h3>🎯 System Resource Usage</h3>
        <canvas id="resourceChart"></canvas>
    </div>
    
    <script>
        let performanceChart, resourceChart;
        
        // Initialize charts
        function initCharts() {{
            const perfCtx = document.getElementById('performanceChart').getContext('2d');
            performanceChart = new Chart(perfCtx, {{
                type: 'line',
                data: {{
                    labels: [],
                    datasets: [
                        {{
                            label: 'Requests/sec',
                            data: [],
                            borderColor: '#667eea',
                            backgroundColor: 'rgba(102, 126, 234, 0.1)',
                            tension: 0.4
                        }},
                        {{
                            label: 'Avg Response Time (ms)',
                            data: [],
                            borderColor: '#764ba2',
                            backgroundColor: 'rgba(118, 75, 162, 0.1)',
                            tension: 0.4
                        }},
                        {{
                            label: 'Token Throughput',
                            data: [],
                            borderColor: '#f093fb',
                            backgroundColor: 'rgba(240, 147, 251, 0.1)',
                            tension: 0.4
                        }}
                    ]
                }},
                options: {{
                    responsive: true,
                    scales: {{
                        x: {{
                            type: 'time',
                            time: {{
                                unit: 'minute'
                            }}
                        }},
                        y: {{
                            beginAtZero: true
                        }}
                    }}
                }}
            }});
            
            const resourceCtx = document.getElementById('resourceChart').getContext('2d');
            resourceChart = new Chart(resourceCtx, {{
                type: 'line',
                data: {{
                    labels: [],
                    datasets: [
                        {{
                            label: 'CPU Usage (%)',
                            data: [],
                            borderColor: '#4CAF50',
                            backgroundColor: 'rgba(76, 175, 80, 0.1)',
                            tension: 0.4
                        }},
                        {{
                            label: 'Memory Usage (%)',
                            data: [],
                            borderColor: '#FF9800',
                            backgroundColor: 'rgba(255, 152, 0, 0.1)',
                            tension: 0.4
                        }},
                        {{
                            label: 'GPU Utilization (%)',
                            data: [],
                            borderColor: '#9C27B0',
                            backgroundColor: 'rgba(156, 39, 176, 0.1)',
                            tension: 0.4
                        }}
                    ]
                }},
                options: {{
                    responsive: true,
                    scales: {{
                        x: {{
                            type: 'time',
                            time: {{
                                unit: 'minute'
                            }}
                        }},
                        y: {{
                            beginAtZero: true,
                            max: 100
                        }}
                    }}
                }}
            }});
        }}
        
        // Update metrics display
        async function updateMetrics(metrics) {{
            const metricsGrid = document.getElementById('metricsGrid');
            metricsGrid.innerHTML = '';
            
            const metricItems = [
                {{
                    label: 'Service Status',
                    value: metrics.status || 'Unknown',
                    status: metrics.status === 'healthy' ? 'healthy' : 'error'
                }},
                {{
                    label: 'Requests/sec',
                    value: (metrics.requests_per_second || 0).toFixed(2),
                    status: 'healthy'
                }},
                {{
                    label: 'Avg Response Time',
                    value: `${(metrics.average_response_time || 0).toFixed(0)}ms`,
                    status: 'healthy'
                }},
                {{
                    label: 'Token Throughput',
                    value: (metrics.token_throughput || 0).toFixed(1),
                    status: 'healthy'
                }},
                {{
                    label: 'CPU Usage',
                    value: `${(metrics.cpu_percent || 0).toFixed(1)}%`,
                    status: metrics.cpu_percent > 80 ? 'warning' : 'healthy'
                }},
                {{
                    label: 'Memory Usage',
                    value: `${(metrics.memory_percent || 0).toFixed(1)}%`,
                    status: metrics.memory_percent > 85 ? 'warning' : 'healthy'
                }},
                {{
                    label: 'GPU Utilization',
                    value: `${(metrics.gpu_utilization || 0).toFixed(1)}%`,
                    status: metrics.gpu_utilization > 90 ? 'warning' : 'healthy'
                }},
                {{
                    label: 'Active Requests',
                    value: (metrics.active_requests || 0).toString(),
                    status: metrics.active_requests > 100 ? 'warning' : 'healthy'
                }},
                {{
                    label: 'Error Rate',
                    value: `${(metrics.error_rate * 100 || 0).toFixed(2)}%`,
                    status: metrics.error_rate > 0.05 ? 'error' : 'healthy'
                }}
            ];
            
            metricItems.forEach(item => {{
                const card = document.createElement('div');
                card.className = 'metric-card';
                card.innerHTML = `
                    <div class="metric-label">
                        <span class="status-indicator status-${item.status}"></span>
                        ${item.label}
                    </div>
                    <div class="metric-value">${item.value}</div>
                `;
                metricsGrid.appendChild(card);
            }});
        }}
        
        // Fetch and update data
        async function refreshData() {{
            try {{
                // Get current metrics
                const response = await fetch('/api/metrics');
                const metrics = await response.json();
                
                if (metrics.error) {{
                    console.error('Error fetching metrics:', metrics.error);
                    return;
                }}
                
                // Update metrics display
                await updateMetrics(metrics);
                
                // Get metrics history
                const historyResponse = await fetch('/api/metrics/history');
                const history = await historyResponse.json();
                
                // Update charts with historical data
                if (history.length > 0) {{
                    const labels = history.map(h => new Date(h.timestamp));
                    
                    performanceChart.data.labels = labels;
                    performanceChart.data.datasets[0].data = history.map(h => h.requests_per_second || 0);
                    performanceChart.data.datasets[1].data = history.map(h => h.average_response_time * 1000 || 0);
                    performanceChart.data.datasets[2].data = history.map(h => h.token_throughput || 0);
                    
                    resourceChart.data.labels = labels;
                    resourceChart.data.datasets[0].data = history.map(h => h.cpu_percent || 0);
                    resourceChart.data.datasets[1].data = history.map(h => h.memory_percent || 0);
                    resourceChart.data.datasets[2].data = history.map(h => h.gpu_utilization || 0);
                    
                    performanceChart.update();
                    resourceChart.update();
                }}
                
            }} catch (error) {{
                console.error('Error refreshing data:', error);
            }}
        }}
        
        // Initialize and start
        document.addEventListener('DOMContentLoaded', function() {{
            initCharts();
            refreshData();
            
            // Auto-refresh every 5 seconds
            setInterval(refreshData, 5000);
        }});
    </script>
</body>
</html>
"""

    async def start_server(self):
        """Start the dashboard server"""
        runner = web.AppRunner(self.app)
        await runner.setup()
        site = web.TCPSite(runner, self.host, self.port)
        await site.start()
        logger.info(f"🚀 Dashboard server started at http://{self.host}:{self.port}")
        
        # Start metrics collection loop
        asyncio.create_task(self.metrics_collection_loop())
        
        # Keep server running
        await asyncio.Event().wait()
    
    async def metrics_collection_loop(self):
        """Continuous metrics collection loop"""
        while True:
            try:
                metrics = await self.metrics_collector.collect_metrics()
                if metrics:
                    logger.info(f"Collected metrics - CPU: {metrics.cpu_percent:.1f}%, GPU: {metrics.gpu_utilization:.1f}%")
            except Exception as e:
                logger.error(f"Error in metrics collection loop: {e}")
            
            await asyncio.sleep(5)  # Collect every 5 seconds

async def main():
    """Main function"""
 dashboard = DashboardServer()
    await dashboard.start_server()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logger.info("\n👋 Shutting down monitoring dashboard...")
    except Exception as e:
        logger.error(f"Unexpected error: {e}", exc_info=True)