import type { AIRequest, ModelInfo, ProviderConfig, TextGenRequest } from '@/types';
import { Buffer } from 'buffer';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

export class KimiProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://api.moonshot.cn/v1';
  }

  override async createStream(request: AIRequest): Promise<ReadableStream<Uint8Array>> {
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: request.model,
          messages: this.buildMessages(request),
          stream: true,
          temperature: request.temperature ?? 0.7,
          max_tokens: request.maxTokens,
        }),
      });

      if (!response.ok) {
        throw new ProviderError(
          `Kimi API error: ${response.status} ${response.statusText}`,
          'kimi',
          response.status,
        );
      }

      if (!response.body) {
        throw new ProviderError('No response body from Kimi', 'kimi');
      }

      return response.body;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async streamText(request: TextGenRequest): Promise<ReadableStream<string>> {
    try {
      const aiRequest: AIRequest = {
        ...request,
        stream: true,
        temperature: request.temperature ?? 0.7
      };

      const rawStream = await this.createStream(aiRequest);
      return this.parseSSEStream(rawStream);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async cancelStream(_streamId: string): Promise<void> {
    return Promise.resolve();
  }

  override async generateText(request: TextGenRequest): Promise<string> {
    try {
      const aiRequest: AIRequest = {
        ...request,
        stream: false,
        temperature: request.temperature ?? 0.7
      };

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: aiRequest.model,
          messages: this.buildMessages(aiRequest),
          stream: false,
          temperature: aiRequest.temperature,
          max_tokens: aiRequest.maxTokens
        })
      });

      if (!response.ok) {
        throw new ProviderError(
          `Kimi API error: ${response.status} ${response.statusText}`,
          'kimi',
          response.status
        );
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (typeof content === 'string') {
        return content.trim();
      }
      if (Array.isArray(content)) {
        return content.map((chunk: any) => chunk?.text ?? '').join('').trim();
      }
      return '';
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async getModels(): Promise<ModelInfo[]> {
    try {
      // Try to fetch models from the API first
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.data && Array.isArray(data.data)) {
          return data.data.map((model: any) => ({
            id: model.id,
            name: model.id,
            type: 'text',
            contextLength: model.context_length || 8000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: model.max_tokens || 2000,
          }));
        }
      }
    } catch (error) {
      console.log('Failed to fetch models from API, using defaults:', error);
    }

    // Fallback to hardcoded models if API fails
    return [
      // 最新的 Kimi 模型
      {
        id: 'kimi-k2-turbo-preview',
        name: 'Kimi K2 Turbo 预览版',
        type: 'text',
        contextLength: 128000,
        maxTokens: 4000
      },
      {
        id: 'kimi-latest',
        name: 'Kimi 最新版',
        type: 'text',
        contextLength: 128000,
        maxTokens: 4000
      },
      // 原有的 Moonshot 模型（向后兼容）
      {
        id: 'moonshot-v1-8k',
        name: 'Moonshot V1 8K',
        type: 'text',
        contextLength: 8000,
        maxTokens: 2000
      },
      {
        id: 'moonshot-v1-32k',
        name: 'Moonshot V1 32K',
        type: 'text',
        contextLength: 32000,
        maxTokens: 4000
      },
      {
        id: 'moonshot-v1-128k',
        name: 'Moonshot V1 128K',
        type: 'text',
        contextLength: 128000,
        maxTokens: 4000
      },
    ];
  }

  override async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: 'kimi-latest',
          messages: [{ role: 'user', content: 'Hello' }],
          max_tokens: 1,
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  private buildMessages(request: AIRequest): Array<Record<string, unknown>> {
    const messages: Array<Record<string, unknown>> = [];

    messages.push({
      role: 'system',
      content: '你是Kimi，一个由Moonshot AI训练的叙事续写助手。上下文里若出现问题、标题或技术词条，也应视为故事的一部分，绝不要解释概念或改写主题，只沿着原文视角继续。',
    });

    const contextBlock = request.context?.trim()
      ? `以下是已经写好的内容，请保持原有视角、语气与细节，只衔接其后继续写作，避免总结或重新叙述：\n${request.context.trim()}`
      : '';

    messages.push({
      role: 'user',
      content: contextBlock
        ? `${contextBlock}\n\n${request.prompt || '请继续上述内容。'}`
        : request.prompt || '请继续上述内容。',
    });

    return messages;
  }

  override async analyzeImage(image: File, prompt?: string, modelId?: string): Promise<string> {
    const arrayBuffer = await image.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    const model = modelId || 'kimi-vision';

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt || '请分析这张图片。' },
              {
                type: 'image_url',
                image_url: { url: `data:${image.type || 'image/png'};base64,${base64}` }
              }
            ]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new ProviderError(
        `Kimi vision API error: ${response.status} ${response.statusText}`,
        'kimi',
        response.status
      );
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || '';
  }
}
