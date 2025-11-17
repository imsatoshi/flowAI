#!/usr/bin/env python3

import asyncio
import json
import os
import sys
import logging
from datetime import datetime
from typing import List, Dict, Any, Optional
from pathlib import Path

# Add the vLLM environment to path
vllm_env_path = "/media/the-architect/DATA1/kimi-deploy/vllm-env"
if os.path.exists(f"{vllm_env_path}/lib/python3.12/site-packages"):
    sys.path.insert(0, f"{vllm_env_path}/lib/python3.12/site-packages")

# Now import vLLM components
try:
    from vllm import AsyncLLMEngine, AsyncEngineArgs, SamplingParams
    from vllm.utils import FlexibleArgumentParser
    from vllm.entrypoints.openai.api_server import build_async_engine_client_from_engine_args
    import uvicorn
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.responses import StreamingResponse
    from pydantic import BaseModel, Field
    from contextlib import asynccontextmanager
    VLLM_AVAILABLE = True
except ImportError as e:
    print(f"❌ vLLM import error: {e}")
    print("Please ensure vLLM is properly installed in the virtual environment")
    VLLM_AVAILABLE = False

# Configure logging with more detail
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('/tmp/vllm_kimi.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# Kimi-specific configuration
KIMI_CONFIG = {
    "model_name": "kimi-8b-gguf",
    "model_path": "/media/the-architect/DATA1/kimi-deploy/kimi-model",
    "temperature": 0.7,
    "top_p": 0.9,
    "max_tokens": 2048,
    "stop_sequences": ["User:", "Assistant:", "\n\n"],
    "system_prompt": "You are Kimi, a helpful AI assistant created by Moonshot AI. You should provide accurate, helpful, and detailed responses."
}

# FastAPI app
app = FastAPI(
    title="Kimi Model API",
    version="1.0.0",
    description="High-performance API for Kimi model with vLLM"
)

# Global engine
engine = None

class ChatMessage(BaseModel):
    role: str = Field(..., description="Role of the message sender")
    content: str = Field(..., description="Content of the message")

class ChatRequest(BaseModel):
    messages: List[ChatMessage] = Field(..., description="List of messages in the conversation")
    temperature: float = Field(0.7, ge=0.0, le=2.0, description="Sampling temperature")
    top_p: float = Field(0.9, ge=0.0, le=1.0, description="Top-p sampling parameter")
    max_tokens: int = Field(2048, ge=1, le=8192, description="Maximum number of tokens to generate")
    stream: bool = Field(False, description="Whether to stream the response")

class ChatResponse(BaseModel):
    id: str = Field(..., description="Unique ID for the response")
    object: str = Field("chat.completion", description="Object type")
    created: int = Field(..., description="Timestamp of creation")
    model: str = Field(..., description="Model used")
    choices: List[Dict[str, Any]] = Field(..., description="Generated choices")
    usage: Dict[str, int] = Field(..., description="Token usage statistics")

class HealthResponse(BaseModel):
    status: str = Field(..., description="Health status")
    model: str = Field(..., description="Model name")
    version: str = Field(..., description="API version")
    timestamp: str = Field(..., description="Current timestamp")

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage vLLM engine lifecycle"""
    global engine
    logger.info("🚀 Initializing vLLM engine for Kimi model...")
    
    try:
        # Configure engine arguments
        engine_args = AsyncEngineArgs(
            model=KIMI_CONFIG["model_path"],
            model_id=KIMI_CONFIG["model_name"],
            dtype="float16",
            max_model_len=8192,
            gpu_memory_utilization=0.85,
            tensor_parallel_size=1,
            pipeline_parallel_size=1,
            enable_prefix_caching=True,
            swap_space=8,
            max_num_batched_tokens=8192,
            max_num_seqs=512,
            quantization="gguf",
            disable_log_stats=False,
            log_level="INFO",
            enable_chunked_prefill=True,
            block_size=16,
            enable_lora=False,
            max_lora_rank=64,
            max_cpu_loras=8,
            max_loras=4
        )
        
        engine = AsyncLLMEngine.from_engine_args(engine_args)
        logger.info("✅ vLLM engine initialized successfully!")
        
        yield
        
    except Exception as e:
        logger.error(f"❌ Failed to initialize vLLM engine: {e}")
        raise
    finally:
        logger.info("🛑 Shutting down vLLM engine...")
        if engine:
            # Clean up resources
            logger.info("✅ vLLM engine shutdown complete")

# Apply lifespan to app
app.router.lifespan_context = lifespan

@app.post("/v1/chat/completions", response_model=ChatResponse)
async def chat_completions(request: ChatRequest):
    """Chat completions endpoint - OpenAI compatible"""
    logger.info(f"📝 Processing chat request with {len(request.messages)} messages")
    
    try:
        # Build prompt from messages
        prompt_parts = []
        for message in request.messages:
            if message.role == "system":
                prompt_parts.append(f"System: {message.content}")
            elif message.role == "user":
                prompt_parts.append(f"User: {message.content}")
            elif message.role == "assistant":
                prompt_parts.append(f"Assistant: {message.content}")
        
        # Add system prompt if not present
        if not any(msg.role == "system" for msg in request.messages):
            prompt_parts.insert(0, f"System: {KIMI_CONFIG['system_prompt']}")
        
        # Add assistant prompt
        prompt_parts.append("Assistant: ")
        
        prompt = "\n".join(prompt_parts)
        logger.debug(f"Built prompt: {prompt[:200]}...")
        
        # Create sampling parameters
        sampling_params = SamplingParams(
            temperature=request.temperature,
            top_p=request.top_p,
            max_tokens=request.max_tokens,
            stop=KIMI_CONFIG["stop_sequences"],
            repetition_penalty=1.05,
            frequency_penalty=0.1,
            presence_penalty=0.1
        )
        
        # Generate response
        request_id = f"req_{asyncio.current_task().get_name()}_{datetime.now().timestamp()}"
        
        if request.stream:
            return StreamingResponse(
                generate_stream(prompt, sampling_params, request_id),
                media_type="text/event-stream"
            )
        else:
            results = []
            async for result in engine.generate(prompt, sampling_params, request_id):
                results.append(result)
            
            if not results:
                raise HTTPException(status_code=500, detail="No results generated")
            
            final_result = results[-1]
            response_text = final_result.outputs[0].text
            
            response = ChatResponse(
                id=f"chatcmpl-{request_id}",
                object="chat.completion",
                created=int(datetime.now().timestamp()),
                model=KIMI_CONFIG["model_name"],
                choices=[
                    {
                        "index": 0,
                        "message": {
                            "role": "assistant",
                            "content": response_text.strip()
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
        logger.error(f"❌ Error processing chat request: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

async def generate_stream(prompt: str, sampling_params: SamplingParams, request_id: str):
    """Generate streaming response"""
    logger.info(f"🌊 Starting stream generation for request {request_id}")
    
    try:
        async for result in engine.generate(prompt, sampling_params, request_id):
            if result.outputs:
                text = result.outputs[0].text
                
                # Send SSE formatted response
                response_data = {
                    "id": f"chatcmpl-{request_id}",
                    "object": "chat.completion.chunk",
                    "created": int(datetime.now().timestamp()),
                    "model": KIMI_CONFIG["model_name"],
                    "choices": [
                        {
                            "index": 0,
                            "delta": {"content": text},
                            "finish_reason": None
                        }
                    ]
                }
                
                yield f"data: {json.dumps(response_data)}\n\n"
        
        # Send final chunk
        final_data = {
            "id": f"chatcmpl-{request_id}",
            "object": "chat.completion.chunk",
            "created": int(datetime.now().timestamp()),
            "model": KIMI_CONFIG["model_name"],
            "choices": [
                {
                    "index": 0,
                    "delta": {},
                    "finish_reason": "stop"
                }
            ]
        }
        
        yield f"data: {json.dumps(final_data)}\n\n"
        yield "data: [DONE]\n\n"
        
    except Exception as e:
        logger.error(f"❌ Error in stream generation: {e}", exc_info=True)
        error_data = {
            "error": {
                "message": str(e),
                "type": "stream_error"
            }
        }
        yield f"data: {json.dumps(error_data)}\n\n"

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    return HealthResponse(
        status="healthy",
        model=KIMI_CONFIG["model_name"],
        version="1.0.0",
        timestamp=datetime.now().isoformat()
    )

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "Kimi Model API with vLLM",
        "version": "1.0.0",
        "model": KIMI_CONFIG["model_name"],
        "endpoints": [
            "/v1/chat/completions",
            "/health"
        ]
    }

# Error handlers
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    logger.error(f"HTTP Exception: {exc.detail}")
    return {
        "error": {
            "message": exc.detail,
            "type": "http_exception",
            "status_code": exc.status_code
        }
    }

@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unexpected error: {exc}", exc_info=True)
    return {
        "error": {
            "message": "An unexpected error occurred",
            "type": "internal_error",
            "detail": str(exc)
        }
    }

async def main():
    """Main deployment function"""
    logger.info("🚀 Starting Kimi Model API with vLLM...")
    
    # Check if model exists
    model_path = Path(KIMI_CONFIG["model_path"])
    if not model_path.exists():
        logger.error(f"❌ Model not found at {model_path}")
        logger.info("📝 Please update the model path in the configuration")
        return
    
    logger.info(f"📁 Model path: {model_path}")
    logger.info(f"🤖 Model name: {KIMI_CONFIG['model_name']}")
    logger.info(f"🎯 Max model length: {KIMI_CONFIG['max_model_len']}")
    logger.info(f"🌡️ Temperature: {KIMI_CONFIG['temperature']}")
    
    # Start the server
    config = uvicorn.Config(
        app,
        host="0.0.0.0",
        port=8000,
        log_level="info",
        reload=False,
        access_log=True
    )
    
    server = uvicorn.Server(config)
    await server.serve()

if __name__ == "__main__":
    if not VLLM_AVAILABLE:
        logger.error("vLLM is not available. Please install it first.")
        sys.exit(1)
    
    asyncio.run(main())