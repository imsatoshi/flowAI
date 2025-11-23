import type { AIRequest, ImageGenRequest, ModelInfo, ProviderConfig, TextGenRequest } from '@/types';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';

const DEFAULT_GEMINI_MODELS: ModelInfo[] = [
  {
    id: 'gemini-pro',
    name: 'Gemini Pro',
    type: 'text',
    contextLength: 32768,
    maxTokens: 8192
  },
  {
    id: 'gemini-1.5-pro',
    name: 'Gemini 1.5 Pro',
    type: 'multimodal',
    contextLength: 1048576,
    maxTokens: 8192
  }
];

export class GeminiProvider extends BaseAIProvider {
  private baseUrl: string;

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = config.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
  }

  override async createStream(_request: AIRequest): Promise<ReadableStream<Uint8Array>> {
    throw new Error('Gemini streaming API is not implemented');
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
      const url = `${this.baseUrl}/models/${request.model}:generateContent?key=${this.config.apiKey}`;
      const payload: Record<string, unknown> = {
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ]
      };

      if (request.systemPrompt) {
        payload.systemInstruction = {
          role: 'system',
          parts: [{ text: request.systemPrompt }]
        };
      }

      if (request.temperature !== undefined) {
        (payload as any).safetySettings = [];
        (payload as any).generationConfig = {
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens ?? 1024
        };
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new ProviderError(
          `Gemini API error: ${response.status} ${response.statusText}`,
          'gemini',
          response.status
        );
      }

      const data = await response.json();
      const candidates = data.candidates || [];
      const text = candidates
        .map((candidate: any) => candidate.content?.parts?.map((part: any) => part.text || '').join(''))
        .find((value: string | undefined) => value);

      return (text || '').trim();
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async cancelStream(): Promise<void> {
    return Promise.resolve();
  }

  override async getModels(): Promise<ModelInfo[]> {
    try {
      const response = await fetch(`${this.baseUrl}/models?key=${this.config.apiKey}`);
      if (!response.ok) {
        throw new ProviderError(
          `Failed to fetch Gemini models: ${response.status} ${response.statusText}`,
          'gemini',
          response.status
        );
      }

      const data = await response.json();
      if (!Array.isArray(data.models)) {
        return DEFAULT_GEMINI_MODELS;
      }

      return data.models.map((model: any) => ({
        id: model.name?.split('/').pop() || model.name,
        name: model.displayName || model.name,
        type: 'text',
        contextLength: model.inputTokenLimit || 32768,
        maxTokens: model.outputTokenLimit || 8192
      }));
    } catch (error) {
      console.warn('Failed to fetch Gemini models, using defaults', error);
      return DEFAULT_GEMINI_MODELS;
    }
  }

  override async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/models?key=${this.config.apiKey}`);
      return response.ok;
    } catch {
      return false;
    }
  }

  override async analyzeImage(image: File, prompt?: string, modelId?: string): Promise<string> {
    const arrayBuffer = await image.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');
    const model = modelId || 'gemini-1.5-pro';

    const response = await fetch(`${this.baseUrl}/models/${model}:generateContent?key=${this.config.apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt || '请描述图片。' },
              {
                inlineData: {
                  mimeType: image.type || 'image/png',
                  data: base64
                }
              }
            ]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new ProviderError(
        `Gemini vision API error: ${response.status} ${response.statusText}`,
        'gemini',
        response.status
      );
    }

    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('')?.trim() || '';
  }
}
