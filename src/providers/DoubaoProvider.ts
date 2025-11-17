import type { AIRequest, ModelInfo, ProviderConfig } from '@/types';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

interface DoubaoModel {
  id: string;
  name: string;
  type: 'text' | 'vision';
  context_length: number;
  max_tokens: number;
}

export class DoubaoProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3';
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
          `Doubao API error: ${response.status} ${response.statusText}`,
          'doubao',
          response.status,
        );
      }

      if (!response.body) {
        throw new ProviderError('No response body from Doubao', 'doubao');
      }

      return response.body;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async cancelStream(streamId: string): Promise<void> {
    // Doubao doesn't support stream cancellation via API
    return Promise.resolve();
  }

  async getModels(): Promise<ModelInfo[]> {
    // Doubao doesn't have a public models endpoint, so we return hardcoded models
    return [
      {
        id: 'doubao-pro-32k',
        name: 'Doubao Pro 32K',
        type: 'text',
        contextLength: 32000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
      },
      {
        id: 'doubao-pro-128k',
        name: 'Doubao Pro 128K',
        type: 'text',
        contextLength: 128000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
      },
      {
        id: 'doubao-vision',
        name: 'Doubao Vision',
        type: 'vision',
        contextLength: 8000,
        supportsImages: true,
        supportsStreaming: true,
        maxTokens: 2000,
      },
    ];
  }

  async testConnection(): Promise<boolean> {
    try {
      // Test with a simple completion request
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: 'doubao-pro-32k',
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

    // Add system message in Chinese
    messages.push({
      role: 'system',
      content: '你是一个专业的写作助手，帮助用户改进和扩展笔记内容。',
    });

    // Add context from notes
    if (request.noteContext && request.noteContext.length > 0) {
      const noteContent = request.noteContext
        .map(note => `笔记: ${note.basename}\n${note}`)
        .join('\n\n');
      messages.push({
        role: 'system',
        content: `参考上下文：\n${noteContent}`,
      });
    }

    // Add folder context
    if (request.folderContext) {
      messages.push({
        role: 'system',
        content: `知识库内容：${request.folderContext.path}`,
      });
    }

    // Add images if present
    if (request.images && request.images.length > 0) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: request.prompt },
          ...request.images.map(image => ({
            type: 'image_url' as const,
            image_url: {
              url: URL.createObjectURL(image),
            },
          })),
        ],
      });
    } else {
      messages.push({
        role: 'user',
        content: request.prompt,
      });
    }

    return messages;
  }
}