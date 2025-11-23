import type { AIRequest, ModelInfo, ProviderConfig, TextGenRequest, ImageGenRequest } from '@/types';

export abstract class BaseAIProvider {
  protected config: ProviderConfig;

  constructor(config: ProviderConfig) {
    this.config = config;
  }

  abstract createStream(request: AIRequest): Promise<ReadableStream<Uint8Array>>;
  abstract cancelStream(streamId: string): Promise<void>;
  abstract getModels(): Promise<ModelInfo[]>;
  abstract testConnection(): Promise<boolean>;

  // Default implementations for text and image generation
  async generateText(_request: TextGenRequest): Promise<string> {
    throw new Error('generateText not implemented for this provider');
  }

  async streamText(_request: TextGenRequest): Promise<ReadableStream<string>> {
    throw new Error('streamText not implemented for this provider');
  }

  async generateImages(_request: ImageGenRequest): Promise<Blob[]> {
    throw new Error('generateImages not implemented for this provider');
  }

  async analyzeImage(_image: File, _prompt?: string, _modelId?: string): Promise<string> {
    throw new Error('analyzeImage not implemented for this provider');
  }

  protected buildHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.config.apiKey}`,
    };
  }

  protected parseSSEStream(stream: ReadableStream<Uint8Array>): ReadableStream<string> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();

    return new ReadableStream({
      start(controller) {
        function push() {
          reader.read().then(({ done, value }) => {
            if (done) {
              controller.close();
              return;
            }

            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split('\n');

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6);
                if (data === '[DONE]') {
                  controller.close();
                  return;
                }
                try {
                  const parsed = JSON.parse(data);
                  const content = parsed.choices?.[0]?.delta?.content || '';
                  if (content) {
                    controller.enqueue(content);
                  }
                } catch (error) {
                  console.warn('Failed to parse SSE data:', error);
                }
              }
            }

            push();
          }).catch(error => {
            controller.error(error);
          });
        }

        push();
      },

      cancel() {
        reader.cancel();
      }
    });
  }

  protected handleError(error: unknown): Error {
    if (error instanceof Error) {
      return error;
    }

    if (typeof error === 'string') {
      return new Error(error);
    }

    if (error && typeof error === 'object' && 'message' in error) {
      return new Error(String(error.message));
    }

    return new Error('Unknown error occurred');
  }
}

export interface AIStreamProvider extends BaseAIProvider {
  // Additional provider-specific methods can be added here
}

export const PROVIDER_TOKENS = {
  OPENAI: Symbol('OpenAIProvider'),
  GEMINI: Symbol('GeminiProvider'),
  DOUBAO: Symbol('DoubaoProvider'),
  KIMI: Symbol('KimiProvider'),
  CUSTOM: Symbol('CustomProvider'),
} as const;
