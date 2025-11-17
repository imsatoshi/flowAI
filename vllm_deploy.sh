#!/bin/bash

# VLLM Deployment Script
# This script deploys vLLM with the Kimi model

set -e

echo "🚀 Starting VLLM deployment with Kimi model..."

# Check if we're in the correct directory
if [ ! -f "main.py" ]; then
    echo "❌ Error: main.py not found. Please run from the project root directory."
    exit 1
fi

# Create deployment directory
DEPLOY_DIR="deployment"
mkdir -p $DEPLOY_DIR
cd $DEPLOY_DIR

# Create virtual environment
echo "📦 Creating virtual environment..."
python3 -m venv vllm-env
source vllm-env/bin/activate

# Upgrade pip
echo "⬆️ Upgrading pip..."
pip install --upgrade pip

# Install vLLM with GGUF support
echo "🛠️ Installing vLLM with GGUF support..."
pip install vllm[gguf]

# Create deployment configuration
echo "⚙️ Creating deployment configuration..."
cat > config.json << 'EOF'
{
  "model": "/path/to/kimi/model",
  "model_id": "kimi-8b",
  "dtype": "float16",
  "max_model_len": 4096,
  "gpu_memory_utilization": 0.9,
  "tensor_parallel_size": 1,
  "pipeline_parallel_size": 1,
  "enable_prefix_caching": true,
  "swap_space": 4,
  "max_num_batched_tokens": 4096,
  "max_num_seqs": 256,
  "disable_log_stats": false,
  "log_level": "INFO"
}
EOF

# Create the main deployment script
cat > deploy.py << 'EOF'
#!/usr/bin/env python3

import asyncio
import json
import sys
from vllm import AsyncLLMEngine, AsyncEngineArgs, SamplingParams
from vllm.utils import FlexibleArgumentParser
import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Kimi Model API", version="1.0.0")

# Global engine variable
engine = None

class ChatRequest(BaseModel):
    messages: list
    temperature: float = 0.7
    top_p: float = 0.9
    max_tokens: int = 2048
    stream: bool = False

class ChatResponse(BaseModel):
    id: str
    object: str
    created: int
    model: str
    choices: list
    usage: dict

@app.on_event("startup")
async def startup_event():
    """Initialize the vLLM engine on startup"""
    global engine
    try:
        logger.info("🚀 Initializing vLLM engine...")
        
        # Engine arguments
        engine_args = AsyncEngineArgs(
            model="/path/to/kimi/model",  # Update this path
            model_id="kimi-8b",
            dtype="float16",
            max_model_len=4096,
            gpu_memory_utilization=0.9,
            tensor_parallel_size=1,
            pipeline_parallel_size=1,
            enable_prefix_caching=True,
            swap_space=4,
            max_num_batched_tokens=4096,
            max_num_seqs=256,
            disable_log_stats=False,
            log_level="INFO",
            quantization="gguf"  # Enable GGUF support
        )
        
        engine = AsyncLLMEngine.from_engine_args(engine_args)
        logger.info("✅ vLLM engine initialized successfully")
        
    except Exception as e:
        logger.error(f"❌ Failed to initialize vLLM engine: {e}")
        raise

@app.post("/v1/chat/completions")
async def chat_completions(request: ChatRequest):
    """Chat completions endpoint compatible with OpenAI API"""
    try:
        logger.info(f"📝 Processing chat request with {len(request.messages)} messages")
        
        # Convert messages to prompt
        prompt = ""
        for message in request.messages:
            if message.get("role") == "user":
                prompt += f"User: {message.get('content', '')}\n"
            elif message.get("role") == "assistant":
                prompt += f"Assistant: {message.get('content', '')}\n"
        
        # Add assistant prompt
        prompt += "Assistant: "
        
        # Create sampling parameters
        sampling_params = SamplingParams(
            temperature=request.temperature,
            top_p=request.top_p,
            max_tokens=request.max_tokens,
            stop=["User:", "Assistant:"]  # Stop sequences
        )
        
        # Generate response
        results = []
        async for result in engine.generate(prompt, sampling_params, request_id=f"req_{asyncio.current_task().get_name()}"):
            results.append(result)
            if not request.stream:
                break
        
        if not results:
            raise HTTPException(status_code=500, detail="No results generated")
        
        final_result = results[-1]
        response_text = final_result.outputs[0].text
        
        # Create response
        response = ChatResponse(
            id=f"chatcmpl-{asyncio.current_task().get_name()}",
            object="chat.completion",
            created=int(asyncio.get_event_loop().time()),
            model="kimi-8b",
            choices=[
                {
                    "index": 0,
                    "message": {
                        "role": "assistant",
                        "content": response_text
                    },
                    "finish_reason": "stop"
                }
            ],
            usage={
                "prompt_tokens": len(final_result.prompt_token_ids),
                "completion_tokens": len(final_result.outputs[0].token_ids),
                "total_tokens": len(final_result.prompt_token_ids) + len(final_result.outputs[0].token_ids)
            }
        )
        
        logger.info(f"✅ Generated response with {len(final_result.outputs[0].token_ids)} tokens")
        return response
        
    except Exception as e:
        logger.error(f"❌ Error processing chat request: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "model": "kimi-8b", "engine": "vllm"}

@app.get("/")
async def root():
    return {"message": "Kimi Model API with vLLM", "version": "1.0.0"}

async def main():
    """Main deployment function"""
    logger.info("🚀 Starting Kimi Model API with vLLM...")
    
    # Start the server
    config = uvicorn.Config(
        app,
        host="0.0.0.0",
        port=8000,
        log_level="info",
        reload=False
    )
    
    server = uvicorn.Server(config)
    await server.serve()

if __name__ == "__main__":
    asyncio.run(main())
EOF

# Create systemd service file
cat > vllm-kimi.service << 'EOF'
[Unit]
Description=VLLM Kimi Model API
After=network.target

[Service]
Type=simple
User=vllm
Group=vllm
WorkingDirectory=/home/vllm/deployment
Environment="PATH=/home/vllm/deployment/vllm-env/bin"
ExecStart=/home/vllm/deployment/vllm-env/bin/python /home/vllm/deployment/deploy.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# Create environment file
cat > .env << 'EOF'
VLLM_MODEL_PATH=/path/to/kimi/model
VLLM_PORT=8000
VLLM_HOST=0.0.0.0
VLLM_MAX_MODEL_LEN=4096
VLLM_GPU_MEMORY_UTILIZATION=0.9
VLLM_TENSOR_PARALLEL_SIZE=1
VLLM_PIPELINE_PARALLEL_SIZE=1
VLLM_ENABLE_PREFIX_CACHING=true
VLLM_SWAP_SPACE=4
VLLM_MAX_NUM_BATCHED_TOKENS=4096
VLLM_MAX_NUM_SEQS=256
VLLM_LOG_LEVEL=INFO
EOF

echo "✅ vLLM deployment setup completed!"
echo "📋 Next steps:"
echo "1. Update the model path in deploy.py and config.json"
echo "2. Install the systemd service: sudo cp vllm-kimi.service /etc/systemd/system/"
echo "3. Start the service: sudo systemctl start vllm-kimi"
echo "4. Enable on boot: sudo systemctl enable vllm-kimi"
echo "5. Check logs: sudo journalctl -u vllm-kimi -f"