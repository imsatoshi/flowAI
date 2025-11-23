import type { AIRequest, ModelInfo, ProviderConfig, TextGenRequest } from '@/types';
import { BaseAIProvider } from './AIStreamProvider';
import { ProviderError } from '@/types';
import { logger } from '@/utils/Logger';
import type { IncomingMessage } from 'http';
import { Buffer } from 'buffer';
import https from 'https';
import { URL } from 'url';

const DEFAULT_DOUBAO_BASE = 'https://ark.cn-beijing.volces.com/api/v4';
const DOUBAO_CHAT_PATH = '/chat/completions';
const DEFAULT_DOUBAO_MODEL_ID = 'doubao-seed-1-6-lite-251015';
const DOUBAO_MODEL_PRESETS: ModelInfo[] = [
  {
    id: 'doubao-seed-1-6-lite-251015',
    name: 'Doubao Seed 1.6 Lite (251015)',
    type: 'text',
    contextLength: 256000,
    maxTokens: 32000
  },
  {
    id: 'doubao-seed-1-6-251015',
    name: 'Doubao Seed 1.6 (251015)',
    type: 'text',
    contextLength: 256000,
    maxTokens: 32000
  },
  {
    id: 'doubao-seed-1-6-flash-250828',
    name: 'Doubao Seed 1.6 Flash (250828)',
    type: 'text',
    contextLength: 256000,
    maxTokens: 32000
  },
  {
    id: 'doubao-seed-code-preview-251028',
    name: 'Doubao Seed Code Preview (251028)',
    type: 'text',
    contextLength: 256000,
    maxTokens: 32000
  },
  {
    id: 'doubao-seed-translation-250915',
    name: 'Doubao Seed Translation (250915)',
    type: 'text',
    contextLength: 4000,
    maxTokens: 3000
  },
  {
    id: 'deepseek-v3-1-terminus',
    name: 'DeepSeek V3.1 Terminus',
    type: 'text',
    contextLength: 128000,
    maxTokens: 32000
  },
  {
    id: 'deepseek-v3-1-250821',
    name: 'DeepSeek V3.1 (250821)',
    type: 'text',
    contextLength: 128000,
    maxTokens: 32000
  },
  {
    id: 'kimi-k2-250905',
    name: 'Kimi K2 (250905)',
    type: 'text',
    contextLength: 256000,
    maxTokens: 32000
  },
  {
    id: 'doubao-seed-1-6-vision-250815',
    name: 'Doubao Seed 1.6 Vision (250815)',
    type: 'vision',
    contextLength: 256000,
    maxTokens: 32000
  }
];

export class DoubaoProvider extends BaseAIProvider {
  private readonly baseUrl: string;
  private readonly chatEndpoints: string[];

  constructor(config: ProviderConfig) {
    super(config);
    this.baseUrl = this.normalizeBaseUrl(config.baseUrl || DEFAULT_DOUBAO_BASE);
    this.chatEndpoints = this.buildEndpointPriorityList();
  }

  override async createStream(request: AIRequest): Promise<ReadableStream<Uint8Array>> {
    try {
      const messages = await this.buildMessages(request);
      const response = await this.postChat({
        model: request.model,
        messages,
        stream: true,
        temperature: request.temperature ?? 0.7,
        max_tokens: request.maxTokens,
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

  override async streamText(request: TextGenRequest): Promise<ReadableStream<string>> {
    try {
      // Preserve the incoming context/prompt information when building the AI request
      const aiRequest: AIRequest = {
        ...request,
        stream: true,
        temperature: request.temperature ?? 0.7
      };

      // Get the raw stream
      const rawStream = await this.createStream(aiRequest);

      // Parse the SSE stream to extract text content
      return this.parseSSEStream(rawStream);
    } catch (error) {
      throw this.handleError(error);
    }
  }

  override async cancelStream(_streamId: string): Promise<void> {
    // Doubao doesn't support stream cancellation via API
    return Promise.resolve();
  }

  override async getModels(): Promise<ModelInfo[]> {
    return DOUBAO_MODEL_PRESETS;
  }

  override async testConnection(): Promise<boolean> {
    try {
      const testModel = this.config.models?.[0]?.id || DEFAULT_DOUBAO_MODEL_ID;
      const response = await this.postChat({
        model: testModel,
        messages: [{ role: 'user', content: 'ping' }],
        stream: false,
        max_tokens: 1,
      });
      return response.ok;
    } catch (error) {
      logger.error('Doubao test connection failed', error);
      return false;
    }
  }

  override async analyzeImage(image: File, prompt?: string, modelId?: string): Promise<string> {
    const analysisModel = modelId || 'doubao-seed-1-6-vision-250815';
    const formData = new FormData();
    formData.append('image', image);
    formData.append('prompt', prompt || '请描述图片内容。');
    formData.append('model', analysisModel);

    const response = await fetch(`${this.baseUrl}/images/analyze`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`
      },
      body: formData
    });

    if (!response.ok) {
      throw new ProviderError(
        `Doubao vision API error: ${response.status} ${response.statusText}`,
        'doubao',
        response.status
      );
    }

    const data = await response.json();
    return data.result || data.description || '';
  }

  private async buildMessages(request: AIRequest): Promise<Array<Record<string, unknown>>> {
    const messages: Array<Record<string, unknown>> = [];

    // Add system message in Chinese - with instruction to continue text directly
    messages.push({
      role: 'system',
      content: '你是一个专业的小说续写助手。无论上下文里是否出现提问、标题或技术术语，都把它们视为故事内容，绝不要解释概念或换话题，只能衔接原有叙事往下写。',
    });

    const contextBlock = request.context?.trim()
      ? `以下是已经写好的内容，请保持原有视角、语气和叙事节奏，仅继续向后写，勿总结或改写：\n${request.context.trim()}`
      : '';
    const basePrompt = request.prompt || '请继续上述内容。';
    const userText = contextBlock ? `${contextBlock}\n\n${basePrompt}` : basePrompt;
    if (request.images && request.images.length > 0) {
      const attachments: Array<{ type: 'image_url'; image_url: { url: string } }> = [];
      for (const image of request.images) {
        const dataUrl = await this.convertImageToDataUrl(image);
        if (dataUrl) {
          attachments.push({
            type: 'image_url',
            image_url: { url: dataUrl }
          });
        }
      }
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: userText },
          ...attachments
        ],
      });
    } else {
      messages.push({
        role: 'user',
        content: userText,
      });
    }

    return messages;
  }

  private async convertImageToDataUrl(file: File): Promise<string | undefined> {
    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      const mime = file.type || 'image/png';
      return `data:${mime};base64,${buffer.toString('base64')}`;
    } catch (error) {
      logger.warn('Failed to serialize image for Doubao request', error);
      return undefined;
    }
  }

  private normalizeBaseUrl(url: string): string {
    return url.replace(/\/+$/, '');
  }

  private buildEndpointPriorityList(): string[] {
    const arkHostRegex = /ark\.cn-beijing\.volces\.com/i;
    const preferredBases = [this.baseUrl];

    if (arkHostRegex.test(this.baseUrl)) {
      preferredBases.push(DEFAULT_DOUBAO_BASE, 'https://ark.cn-beijing.volces.com/api/v3');
    }
    const unique = new Set<string>();
    const endpoints: string[] = [];

    for (const base of preferredBases) {
      const normalized = this.normalizeBaseUrl(base);
      if (!unique.has(normalized)) {
        unique.add(normalized);
        endpoints.push(`${normalized}${DOUBAO_CHAT_PATH}`);
      }
    }

    return endpoints;
  }

  private async postChat(payload: Record<string, unknown>): Promise<DoubaoHttpResponse> {
    const body = JSON.stringify(payload);
    let lastError: ProviderError | null = null;

    for (const endpoint of this.chatEndpoints) {
      try {
        const response = await this.sendHttpRequest(endpoint, body);

        if (response.status === 404) {
          logger.warn('Doubao endpoint returned 404, trying fallback', { endpoint });
          lastError = new ProviderError('Doubao API endpoint not found', 'doubao', 404);
          continue;
        }

        return response;
      } catch (error) {
        lastError = error instanceof ProviderError
          ? error
          : new ProviderError((error as Error).message, 'doubao');
        logger.warn('Doubao request failed, trying fallback', {
          endpoint,
          error: lastError.message
        });
      }
    }

    throw lastError ?? new ProviderError('Doubao API endpoint not found', 'doubao', 404);
  }

  private async sendHttpRequest(endpoint: string, body: string): Promise<DoubaoHttpResponse> {
    return this.requestViaHttps(endpoint, body);
  }

  private requestViaHttps(endpoint: string, body: string): Promise<DoubaoHttpResponse> {
    return new Promise((resolve, reject) => {
      const url = new URL(endpoint);
      const headers = this.buildHeaders();
      const options: https.RequestOptions = {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        headers
      };

      const request = https.request(options, (response) => {
        const status = response.statusCode ?? 0;
        const statusText = response.statusMessage ?? '';
        const stream = this.nodeStreamToReadable(response);

        resolve({
          status,
          statusText,
          ok: status >= 200 && status < 300,
          body: stream
        });
      });

      request.on('error', reject);
      request.write(body);
      request.end();
    });
  }

  private nodeStreamToReadable(stream: IncomingMessage): ReadableStream<Uint8Array> {
    return new ReadableStream<Uint8Array>({
      start(controller) {
        stream.on('data', (chunk: Buffer | string) => {
          if (typeof chunk === 'string') {
            controller.enqueue(new TextEncoder().encode(chunk));
          } else {
            controller.enqueue(new Uint8Array(chunk));
          }
        });
        stream.on('end', () => controller.close());
        stream.on('error', (error) => controller.error(error));
      },
      cancel() {
        stream.destroy();
      }
    });
  }


}

interface DoubaoHttpResponse {
  status: number;
  statusText: string;
  ok: boolean;
  body?: ReadableStream<Uint8Array>;
}
