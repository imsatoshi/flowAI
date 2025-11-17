import type { AIRequest, ModelInfo, ProviderConfig } from '@/types';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

export class KimiProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://api.moonshot.cn/v1';
  }

  async createStream(request: AIRequest): Promise<ReadableStream<Uint8Array>> {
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

  async cancelStream(streamId: string): Promise<void> {
    return Promise.resolve();
  }

  async getModels(): Promise<ModelInfo[]> {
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
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
        description: 'Kimi 最新 Turbo 模型，128K上下文，性能优异'
      },
      {
        id: 'kimi-latest',
        name: 'Kimi 最新版',
        type: 'text',
        contextLength: 128000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
        description: 'Kimi 最新版本，自动指向最新模型'
      },
      // 原有的 Moonshot 模型（向后兼容）
      {
        id: 'moonshot-v1-8k',
        name: 'Moonshot V1 8K',
        type: 'text',
        contextLength: 8000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 2000,
        description: 'Moonshot V1 8K 模型'
      },
      {
        id: 'moonshot-v1-32k',
        name: 'Moonshot V1 32K',
        type: 'text',
        contextLength: 32000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
        description: 'Moonshot V1 32K 模型'
      },
      {
        id: 'moonshot-v1-128k',
        name: 'Moonshot V1 128K',
        type: 'text',
        contextLength: 128000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
        description: 'Moonshot V1 128K 模型'
      },
    ];
  }

  async testConnection(): Promise<boolean> {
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
      content: '你是Kimi，一个由Moonshot AI训练的大语言模型。',
    });

    if (request.noteContext && request.noteContext.length > 0) {
      const noteContent = request.noteContext
        .map(note => `笔记: ${note.basename}\n${note}`)
        .join('\n\n');
      messages.push({
        role: 'system',
        content: `参考上下文：\n${noteContent}`,
      });
    }

    if (request.folderContext) {
      messages.push({
        role: 'system',
        content: `知识库内容：${request.folderContext.path}`,
      });
    }

    messages.push({
      role: 'user',
      content: request.prompt,
    });

    return messages;
  }
}