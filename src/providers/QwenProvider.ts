import type { AIRequest, ModelInfo, ProviderConfig, TextGenRequest } from '@/types';
import { Buffer } from 'buffer';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

const DEFAULT_QWEN_MODELS: ModelInfo[] = [
  {
    id: 'qwen-plus',
    name: 'Qwen Plus',
    type: 'text',
    contextLength: 32768,
    maxTokens: 8192
  },
  {
    id: 'qwen-max',
    name: 'Qwen Max',
    type: 'text',
    contextLength: 65536,
    maxTokens: 8192
  }
];

export class QwenProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://dashscope.aliyuncs.com/api/v1';
  }

  override async createStream(_request: AIRequest): Promise<ReadableStream<Uint8Array>> {
    throw new Error('Qwen streaming API is not implemented');
  }

  override async streamText(request: TextGenRequest): Promise<ReadableStream<string>> {
    const text = await this.generateText(request);
    return new ReadableStream<string>({
      start(controller) {
        controller.enqueue(text);
        controller.close();
      }
    });
  }

  override async generateText(request: TextGenRequest): Promise<string> {
    try {
      const prompt = request.context ? `${request.context}\n\n${request.prompt}` : request.prompt;
      const response = await fetch(`${this.baseUrl}/services/aigc/text-generation/generation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`
        },
        body: JSON.stringify({
          model: request.model,
          input: {
            messages: [
              ...(request.systemPrompt
                ? [{ role: 'system', content: request.systemPrompt }]
                : []),
              { role: 'user', content: prompt }
            ]
          },
          parameters: {
            temperature: request.temperature ?? 0.7,
            max_tokens: request.maxTokens ?? 1024
          }
        })
      });

      if (!response.ok) {
        throw new ProviderError(
          `Qwen API error: ${response.status} ${response.statusText}`,
          'qwen',
          response.status
        );
      }

      const data = await response.json();
      const text = data.output?.text
        || data.output?.choices?.[0]?.message?.content
        || data.choices?.[0]?.message?.content
        || '';
      return text.trim();
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async cancelStream(): Promise<void> {
    return Promise.resolve();
  }

  override async getModels(): Promise<ModelInfo[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`
        }
      });
      if (!response.ok) {
        throw new ProviderError(
          `Failed to fetch Qwen models: ${response.status} ${response.statusText}`,
          'qwen',
          response.status
        );
      }
      const data = await response.json();
      if (!Array.isArray(data.data)) {
        return DEFAULT_QWEN_MODELS;
      }
      return data.data.map((model: any) => ({
        id: model.model || model.id,
        name: model.display_name || model.model || model.id,
        type: 'text',
        contextLength: model.context_length || 32768,
        maxTokens: model.max_tokens || 4096
      }));
    } catch (error) {
      console.warn('Failed to fetch Qwen models, using defaults', error);
      return DEFAULT_QWEN_MODELS;
    }
  }

  override async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`
        }
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  override async analyzeImage(image: File, prompt?: string, modelId?: string): Promise<string> {
    const arrayBuffer = await image.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    const model = modelId || 'qwen-vl-plus';

    const response = await fetch(`${this.baseUrl}/services/aigc/multimodal-generation/generation`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        input: {
          messages: [
            {
              role: 'user',
              content: [
                { text: prompt || '请描述图片。' },
                {
                  image: {
                    format: image.type || 'png',
                    data: base64
                  }
                }
              ]
            }
          ]
        }
      })
    });

    if (!response.ok) {
      throw new ProviderError(
        `Qwen vision API error: ${response.status} ${response.statusText}`,
        'qwen',
        response.status
      );
    }

    const data = await response.json();
    return data.output?.text || data.output?.choices?.[0]?.message?.content || '';
  }
}
