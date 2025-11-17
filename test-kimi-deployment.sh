#!/bin/bash

# vLLM Kimi Model Deployment Test Script
# Comprehensive testing for the 368GB Kimi model deployment

set -e

# Configuration
API_URL="http://localhost:8000"
TEST_TIMEOUT=60
MAX_RETRIES=5
RETRY_DELAY=10

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Test results
TESTS_PASSED=0
TESTS_FAILED=0

# Logging functions
log() {
    echo -e "${BLUE}[$(date '+%Y-%m-%d %H:%M:%S')]${NC} $1"
}

success() {
    echo -e "${GREEN}[PASS]${NC} $1"
    ((TESTS_PASSED++))
}

failure() {
    echo -e "${RED}[FAIL]${NC} $1"
    ((TESTS_FAILED++))
}

warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

# Header
echo -e "${BLUE}"
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              vLLM Kimi Model Deployment Test                 ║"
echo "║                    Big Mama (368GB Model)                   ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Check if service is running
check_service_status() {
    log "Checking service status..."
    
    if systemctl is-active --quiet vllm-kimi; then
        success "vLLM service is running"
        return 0
    else
        failure "vLLM service is not running"
        return 1
    fi
}

# Test health endpoint
test_health_endpoint() {
    log "Testing health endpoint..."
    
    local retry_count=0
    while [[ $retry_count -lt $MAX_RETRIES ]]; do
        if curl -s -f -m 10 "${API_URL}/health" > /dev/null 2>&1; then
            local health_response=$(curl -s -m 10 "${API_URL}/health" 2>/dev/null)
            success "Health endpoint is responding"
            echo "Health data: $health_response"
            return 0
        fi
        
        ((retry_count++))
        warning "Health check failed, retrying in ${RETRY_DELAY}s... (attempt $retry_count/$MAX_RETRIES)"
        sleep $RETRY_DELAY
    done
    
    failure "Health endpoint is not responding after $MAX_RETRIES attempts"
    return 1
}

# Test API documentation
test_api_docs() {
    log "Testing API documentation..."
    
    if curl -s -f -m 10 "${API_URL}/docs" > /dev/null 2>&1; then
        success "API documentation is available"
        return 0
    else
        failure "API documentation is not available"
        return 1
    fi
}

# Test basic chat completion
test_basic_chat() {
    log "Testing basic chat completion..."
    
    local test_prompt="Hello, how are you?"
    local response=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d "{
            \"messages\": [{\"role\": \"user\", \"content\": \"$test_prompt\"}],
            \"temperature\": 0.7,
            \"max_tokens\": 50
        }" 2>/dev/null)
    
    if [[ -n "$response" ]] && echo "$response" | grep -q "choices"; then
        success "Basic chat completion is working"
        echo "Response preview: $(echo "$response" | python3 -m json.tool 2>/dev/null | head -10)"
        return 0
    else
        failure "Basic chat completion failed"
        echo "Response: $response"
        return 1
    fi
}

# Test streaming chat completion
test_streaming_chat() {
    log "Testing streaming chat completion..."
    
    local temp_file=$(mktemp)
    
    curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [{"role": "user", "content": "Say hello"}],
            "temperature": 0.7,
            "max_tokens": 20,
            "stream": true
        }' > "$temp_file" 2>/dev/null
    
    if [[ -s "$temp_file" ]] && grep -q "data:" "$temp_file"; then
        success "Streaming chat completion is working"
        echo "Stream preview: $(head -3 "$temp_file")"
    else
        failure "Streaming chat completion failed"
        echo "Response file content: $(cat "$temp_file")"
    fi
    
    rm -f "$temp_file"
}

# Test system prompt
test_system_prompt() {
    log "Testing system prompt functionality..."
    
    local response=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [
                {"role": "system", "content": "You are a helpful assistant named Kimi."},
                {"role": "user", "content": "What is your name?"}
            ],
            "temperature": 0.7,
            "max_tokens": 50
        }' 2>/dev/null)
    
    if [[ -n "$response" ]] && echo "$response" | grep -q "choices"; then
        local content=$(echo "$response" | python3 -c "import sys, json; print(json.load(sys.stdin)['choices'][0]['message']['content'])" 2>/dev/null)
        if echo "$content" | grep -qi "kimi"; then
            success "System prompt is working correctly"
            echo "Assistant response: $content"
            return 0
        else
            warning "System prompt may not be working as expected"
            echo "Assistant response: $content"
            return 1
        fi
    else
        failure "System prompt test failed"
        echo "Response: $response"
        return 1
    fi
}

# Test temperature parameter
test_temperature_parameter() {
    log "Testing temperature parameter..."
    
    # Test with high temperature (should be more random)
    local response1=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [{"role": "user", "content": "Tell me a joke"}],
            "temperature": 1.5,
            "max_tokens": 50
        }' 2>/dev/null)
    
    # Test with low temperature (should be more deterministic)
    local response2=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [{"role": "user", "content": "Tell me a joke"}],
            "temperature": 0.1,
            "max_tokens": 50
        }' 2>/dev/null)
    
    if [[ -n "$response1" && -n "$response2" ]] && echo "$response1" | grep -q "choices" && echo "$response2" | grep -q "choices"; then
        success "Temperature parameter is working"
        return 0
    else
        failure "Temperature parameter test failed"
        return 1
    fi
}

# Test max_tokens parameter
test_max_tokens() {
    log "Testing max_tokens parameter..."
    
    local response=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [{"role": "user", "content": "Write a long story"}],
            "temperature": 0.7,
            "max_tokens": 10
        }' 2>/dev/null)
    
    if [[ -n "$response" ]] && echo "$response" | grep -q "choices"; then
        local token_count=$(echo "$response" | python3 -c "import sys, json; data=json.load(sys.stdin); print(data['usage']['completion_tokens'])" 2>/dev/null)
        if [[ "$token_count" -le 15 ]]; then  # Allow some margin
            success "max_tokens parameter is working (generated $token_count tokens)"
            return 0
        else
            failure "max_tokens parameter not respected (generated $token_count tokens, expected ~10)"
            return 1
        fi
    else
        failure "max_tokens test failed"
        return 1
    fi
}

# Test concurrent requests
test_concurrent_requests() {
    log "Testing concurrent requests..."
    
    local temp_dir=$(mktemp -d)
    local concurrent_requests=3
    
    # Launch concurrent requests
    for i in $(seq 1 $concurrent_requests); do
        (
            curl -s -X POST "${API_URL}/v1/chat/completions" \
                -H "Content-Type: application/json" \
                -d "{
                    \"messages\": [{\"role\": \"user\", \"content\": \"Request $i\"}],
                    \"temperature\": 0.7,
                    \"max_tokens\": 20
                }" > "$temp_dir/response_$i.json" 2>/dev/null
        ) &
    done
    
    # Wait for all requests to complete
    wait
    
    # Check results
    local successful_requests=0
    for i in $(seq 1 $concurrent_requests); do
        if [[ -f "$temp_dir/response_$i.json" ]] && grep -q "choices" "$temp_dir/response_$i.json"; then
            ((successful_requests++))
        fi
    done
    
    rm -rf "$temp_dir"
    
    if [[ $successful_requests -eq $concurrent_requests ]]; then
        success "All concurrent requests completed successfully"
        return 0
    else
        failure "Only $successful_requests/$concurrent_requests concurrent requests succeeded"
        return 1
    fi
}

# Test GPU memory usage
test_gpu_memory() {
    log "Testing GPU memory usage..."
    
    # Get initial GPU memory usage
    local initial_memory=$(nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits | head -1)
    
    # Make a request
    curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [{"role": "user", "content": "Explain quantum computing"}],
            "temperature": 0.7,
            "max_tokens": 200
        }' > /dev/null 2>&1
    
    # Get final GPU memory usage
    local final_memory=$(nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits | head -1)
    
    local memory_increase=$((final_memory - initial_memory))
    
    if [[ $memory_increase -gt 0 ]]; then
        success "GPU memory usage increased by ${memory_increase}MB during inference"
        return 0
    else
        warning "GPU memory usage did not increase significantly"
        return 1
    fi
}

# Test error handling
test_error_handling() {
    log "Testing error handling..."
    
    # Test invalid JSON
    local response1=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d 'invalid json' 2>/dev/null)
    
    # Test missing required field
    local response2=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{}' 2>/dev/null)
    
    # Test invalid parameter value
    local response3=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
        -H "Content-Type: application/json" \
        -d '{
            "messages": [{"role": "user", "content": "Hello"}],
            "temperature": 5.0
        }' 2>/dev/null)
    
    local error_count=0
    
    if [[ -n "$response1" ]] && echo "$response1" | grep -q "error"; then
        success "Invalid JSON handled correctly"
    else
        failure "Invalid JSON not handled properly"
        ((error_count++))
    fi
    
    if [[ -n "$response2" ]] && echo "$response2" | grep -q "error"; then
        success "Missing required field handled correctly"
    else
        failure "Missing required field not handled properly"
        ((error_count++))
    fi
    
    if [[ -n "$response3" ]] && echo "$response3" | grep -q "error"; then
        success "Invalid parameter value handled correctly"
    else
        failure "Invalid parameter value not handled properly"
        ((error_count++))
    fi
    
    return $error_count
}

# Performance benchmark
test_performance() {
    log "Running performance benchmark..."
    
    local test_prompt="What is artificial intelligence?"
    local total_time=0
    local request_count=5
    
    for i in $(seq 1 $request_count); do
        local start_time=$(date +%s.%N)
        
        local response=$(curl -s -X POST "${API_URL}/v1/chat/completions" \
            -H "Content-Type: application/json" \
            -d "{
                \"messages\": [{\"role\": \"user\", \"content\": \"$test_prompt\"}],
                \"temperature\": 0.7,
                \"max_tokens\": 100
            }" 2>/dev/null)
        
        local end_time=$(date +%s.%N)
        local request_time=$(echo "$end_time - $start_time" | bc -l 2>/dev/null || echo "0")
        total_time=$(echo "$total_time + $request_time" | bc -l 2>/dev/null || echo "0")
        
        if [[ -z "$response" ]] || ! echo "$response" | grep -q "choices"; then
            failure "Performance test request $i failed"
            return 1
        fi
    done
    
    local avg_time=$(echo "scale=3; $total_time / $request_count" | bc -l 2>/dev/null || echo "0")
    success "Average response time: ${avg_time}s ($request_count requests)"
    
    if (( $(echo "$avg_time < 5.0" | bc -l 2>/dev/null || echo "0") )); then
        success "Performance is good (< 5s average)"
    else
        warning "Performance may be slow (${avg_time}s average)"
    fi
    
    return 0
}

# Test service logs
test_service_logs() {
    log "Checking service logs..."
    
    if [[ -f "/var/log/vllm/service.log" ]]; then
        local recent_logs=$(tail -n 20 "/var/log/vllm/service.log" 2>/dev/null)
        if [[ -n "$recent_logs" ]]; then
            success "Service logs are being written"
            echo "Recent log entries:"
            echo "$recent_logs" | head -5
            return 0
        else
            warning "Service log file is empty"
            return 1
        fi
    else
        failure "Service log file not found"
        return 1
    fi
}

# Test systemd service
test_systemd_service() {
    log "Testing systemd service integration..."
    
    if systemctl is-enabled --quiet vllm-kimi 2>/dev/null; then
        success "vLLM service is enabled"
    else
        warning "vLLM service is not enabled for auto-start"
    fi
    
    if systemctl is-active --quiet vllm-kimi; then
        success "vLLM service is active"
        return 0
    else
        failure "vLLM service is not active"
        return 1
    fi
}

# Main test execution
main() {
    log "Starting comprehensive deployment tests..."
    echo
    
    # Service status tests
    check_service_status
    test_systemd_service
    test_service_logs
    echo
    
    # API endpoint tests
    test_health_endpoint
    test_api_docs
    echo
    
    # Core functionality tests
    test_basic_chat
    test_streaming_chat
    test_system_prompt
    echo
    
    # Parameter tests
    test_temperature_parameter
    test_max_tokens
    echo
    
    # Advanced tests
    test_concurrent_requests
    test_gpu_memory
    test_error_handling
    echo
    
    # Performance test
    test_performance
    echo
    
    # Summary
    echo
    echo -e "${BLUE}╔══════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${BLUE}║                      Test Summary                           ║${NC}"
    echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
    echo
    echo -e "${GREEN}Tests Passed: $TESTS_PASSED${NC}"
    echo -e "${RED}Tests Failed: $TESTS_FAILED${NC}"
    echo
    
    if [[ $TESTS_FAILED -eq 0 ]]; then
        echo -e "${GREEN}🎉 All tests passed! The vLLM Kimi deployment is working correctly.${NC}"
        echo
        echo "Next steps:"
        echo "1. Monitor the service: sudo vllm-service status"
        echo "2. Check logs: sudo vllm-service logs"
        echo "3. Run performance benchmark: sudo vllm-benchmark"
        echo "4. Access API docs: http://localhost:8000/docs"
        exit 0
    else
        echo -e "${YELLOW}⚠️  Some tests failed. Please check the output above for details.${NC}"
        echo
        echo "Troubleshooting:"
        echo "1. Check service status: sudo systemctl status vllm-kimi"
        echo "2. View logs: sudo journalctl -u vllm-kimi -f"
        echo "3. Validate model: sudo vllm-validate-model"
        echo "4. Restart service: sudo vllm-service restart"
        exit 1
    fi
}

# Help function
show_help() {
    echo "vLLM Kimi Model Deployment Test Script"
    echo
    echo "Usage: $0 [options]"
    echo
    echo "Options:"
    echo "  --api-url URL    API base URL (default: http://localhost:8000)"
    echo "  --timeout SECS   Test timeout in seconds (default: 60)"
    echo "  --retries NUM    Number of retries for failed tests (default: 5)"
    echo "  --help           Show this help message"
    echo
    echo "Examples:"
    echo "  $0                                    # Run all tests with defaults"
    echo "  $0 --api-url http://192.168.1.100:8000  # Test remote deployment"
    echo "  $0 --timeout 120 --retries 10         # Longer timeout and more retries"
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --api-url)
            API_URL="$2"
            shift 2
            ;;
        --timeout)
            TEST_TIMEOUT="$2"
            shift 2
            ;;
        --retries)
            MAX_RETRIES="$2"
            shift 2
            ;;
        --help|-h)
            show_help
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            show_help
            exit 1
            ;;
    esac
done

# Run main function
main