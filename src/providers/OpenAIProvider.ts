import type { AIRequest, ImageGenRequest, ModelInfo, ProviderConfig, TextGenRequest } from '@/types';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

interface OpenAIModel {
  id: string;
  object: string;
  created: number;
  owned_by: string;
}

interface OpenAIResponse {
  choices: Array<{
    delta: {
      content?: string;
    };
  }>;
}

export class OpenAIProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://api.openai.com/v1';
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
          `OpenAI API error: ${response.status} ${response.statusText}`,
          'openai',
          response.status,
        );
      }

      if (!response.body) {
        throw new ProviderError('No response body from OpenAI', 'openai');
      }

      return response.body;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async generateText(request: TextGenRequest): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          model: request.model,
          messages: [
            { role: 'system', content: request.systemPrompt || 'You are a helpful assistant.' },
            { role: 'user', content: request.context ? `${request.context}\n\n${request.prompt}` : request.prompt }
          ],
          max_tokens: request.maxTokens,
          temperature: request.temperature || 0.7,
          stream: false
        }),
      });

      if (!response.ok) {
        throw new ProviderError(
          `OpenAI API error: ${response.status} ${response.statusText}`,
          'openai',
          response.status,
        );
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content || '';
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async streamText(request: TextGenRequest): Promise<ReadableStream<string>> {
    const stream = await this.createStream({
      model: request.model,
      messages: [
        { role: 'system', content: request.systemPrompt || 'You are a helpful assistant.' },
        { role: 'user', content: request.context ? `${request.context}\n\n${request.prompt}` : request.prompt }
      ],
      max_tokens: request.maxTokens,
      temperature: request.temperature || 0.7
    });

    return this.parseSSEStream(stream);
  }

  override async generateImages(request: ImageGenRequest): Promise<Blob[]> {
    try {
      const response = await fetch(`${this.baseUrl}/images/generations`, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify({
          prompt: request.prompt,
          n: request.n ?? 1,
          size: request.size ?? '1024x1024',
          quality: request.quality ?? 'standard',
          response_format: 'b64_json'
        })
      });

      if (!response.ok) {
        throw new ProviderError(
          `OpenAI image API error: ${response.status} ${response.statusText}`,
          'openai',
          response.status
        );
      }

      const data = await response.json();
      const items = data.data || [];

      return Promise.all(items.map(async (item: any) => {
        if (item.b64_json) {
          return this.base64ToBlob(item.b64_json);
        }
        if (item.url) {
          const fetched = await fetch(item.url);
          return await fetched.blob();
        }
        throw new Error('未收到有效的图片数据');
      }));
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async cancelStream(streamId: string): Promise<void> {
    // OpenAI doesn't support stream cancellation via API
    // The stream will be closed by the browser when the reader is cancelled
    return Promise.resolve();
  }

  override async getModels(): Promise<ModelInfo[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: this.buildHeaders(),
      });

      if (!response.ok) {
        throw new ProviderError(
          `Failed to fetch models: ${response.status} ${response.statusText}`,
          'openai',
          response.status,
        );
      }

      const data = await response.json();
      const models: OpenAIModel[] = data.data || [];

      return models
        .filter(model => model.id.includes('gpt'))
        .map(model => ({
          id: model.id,
          name: model.id,
          type: this.getModelType(model.id),
          contextLength: this.getContextLength(model.id),
          supportsImages: model.id.includes('vision') || model.id.includes('turbo'),
          supportsStreaming: true,
          maxTokens: this.getMaxTokens(model.id),
        }));
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: this.buildHeaders(),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  private buildMessages(request: AIRequest): Array<Record<string, unknown>> {
    const messages: Array<Record<string, unknown>> = [];

    // Add system message
    messages.push({
      role: 'system',
      content: 'You are a helpful AI assistant for note-taking and writing.',
    });

    // Add context from notes
    if (request.noteContext && request.noteContext.length > 0) {
      const noteContent = request.noteContext
        .map(note => `Note: ${note.basename}\n${note}`)
        .join('\n\n');
      messages.push({
        role: 'system',
        content: `Context from notes:\n${noteContent}`,
      });
    }

    // Add folder context
    if (request.folderContext) {
      messages.push({
        role: 'system',
        content: `Knowledge base from folder: ${request.folderContext.path}`,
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

  private getModelType(modelId: string): 'text' | 'image' | 'vision' | 'multimodal' {
    if (modelId.includes('vision')) return 'vision';
    if (modelId.includes('dall-e')) return 'image';
    if (modelId.includes('gpt-4-turbo') || modelId.includes('gpt-4-vision')) return 'multimodal';
    return 'text';
  }

  private getContextLength(modelId: string): number {
    if (modelId.includes('gpt-4-turbo')) return 128000;
    if (modelId.includes('gpt-4')) return 8192;
    if (modelId.includes('gpt-3.5-turbo')) return 16384;
    return 4096;
  }

  private getMaxTokens(modelId: string): number {
    if (modelId.includes('gpt-4-turbo')) return 4096;
    if (modelId.includes('gpt-4')) return 2048;
    if (modelId.includes('gpt-3.5-turbo')) return 2048;
    return 2048;
  }

  override async analyzeImage(image: File, prompt?: string, modelId?: string): Promise<string> {
    try {
      const arrayBuffer = await image.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      const model = modelId || 'gpt-4o-mini';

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
                  image_url: {
                    url: `data:${image.type || 'image/png'};base64,${base64}`
                  }
                }
              ]
            }
          ]
        })
      });

      if (!response.ok) {
        throw new ProviderError(
          `OpenAI vision API error: ${response.status} ${response.statusText}`,
          'openai',
          response.status
        );
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content?.trim() || '';
    } catch (error) {
      throw this.handleError(error);
    }
  }

  private base64ToBlob(data: string): Blob {
    const buffer = Buffer.from(data, 'base64');
    return new Blob([buffer], { type: 'image/png' });
  }
}
