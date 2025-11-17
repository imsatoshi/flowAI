import type { AIRequest, ModelConfig, ProviderConfig } from '@/types';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

export class CustomProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://api.example.com/v1';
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
          `Custom API error: ${response.status} ${response.statusText}`,
          'custom',
          response.status,
        );
      }

      if (!response.body) {
        throw new ProviderError('No response body from custom provider', 'custom');
      }

      return response.body;
    } catch (error) {
      throw this.handleError(error);
    }
  }

  async cancelStream(streamId: string): Promise<void> {
    return Promise.resolve();
  }

  async getModels(): Promise<ModelConfig[]> {
    // For custom providers, return a default set of models that can be customized
    return [
      {
        id: 'custom-model',
        name: 'Custom Model',
        type: 'text',
        contextLength: 8000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 2000,
        description: 'Custom API model'
      }
    ];
  }

  async testConnection(): Promise<boolean> {
    try {
      // Simple test - try to fetch models or make a minimal request
      const response = await fetch(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
      });
      return response.ok;
    } catch {
      // If models endpoint fails, try a minimal completion request
      try {
        const response = await fetch(`${this.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: this.buildHeaders(),
          body: JSON.stringify({
            model: 'custom-model',
            messages: [{ role: 'user', content: 'test' }],
            max_tokens: 1,
          }),
        });
        return response.ok;
      } catch {
        return false;
      }
    }
  }

  private buildMessages(request: AIRequest): Array<Record<string, unknown>> {
    const messages: Array<Record<string, unknown>> = [];

    // Add system message if needed
    if (request.systemPrompt) {
      messages.push({
        role: 'system',
        content: request.systemPrompt,
      });
    }

    // Add note context if available
    if (request.noteContext && request.noteContext.length > 0) {
      const noteContent = request.noteContext
        .map(note => `Note: ${note.basename}\n${note}`)
        .join('\n\n');
      messages.push({
        role: 'system',
        content: `Reference context:\n${noteContent}`,
      });
    }

    // Add folder context if available
    if (request.folderContext) {
      messages.push({
        role: 'system',
        content: `Knowledge base: ${request.folderContext.path}`,
      });
    }

    // Add the main user prompt
    messages.push({
      role: 'user',
      content: request.prompt,
    });

    return messages;
  }
}