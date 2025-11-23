import { ReadableStream as NodeReadableStream } from 'stream/web';
import { DoubaoProvider } from '@/providers/DoubaoProvider';
import { KimiProvider } from '@/providers/KimiProvider';
import type { ProviderConfig, TextGenRequest } from '@/types';

if (typeof globalThis.ReadableStream === 'undefined') {
  (globalThis as any).ReadableStream = NodeReadableStream;
}

const createMockStream = <T = Uint8Array>(): ReadableStream<T> =>
  new ReadableStream<T>({
    start(controller) {
      controller.close();
    }
  });

const createProviderConfig = (type: ProviderConfig['type']): ProviderConfig => ({
  id: `${type}-id`,
  name: type.toUpperCase(),
  type,
  apiKey: 'test-key',
  baseUrl: 'https://api.test/v1',
  models: [
    {
      id: `${type}-model`,
      name: `${type}-model`,
      type: 'text',
      contextLength: 1000,
      supportsImages: false,
      supportsStreaming: true,
      maxTokens: 1000
    }
  ],
  enabled: true,
  isCustom: false
});

const CONTEXT_SAMPLE = '政务垂类大模型通常需要使用大量个人信息';

describe('Provider context propagation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('passes extracted context to Doubao streams', async () => {
    const provider = new DoubaoProvider(createProviderConfig('doubao'));
    const createStreamSpy = jest
      .spyOn(provider, 'createStream')
      .mockResolvedValue(createMockStream());
    jest.spyOn(provider as any, 'parseSSEStream').mockReturnValue(createMockStream<string>());

    const request: TextGenRequest = {
      model: 'doubao-model',
      prompt: '继续写作',
      context: CONTEXT_SAMPLE,
      maxTokens: 100
    };

    await provider.streamText(request);

    expect(createStreamSpy).toHaveBeenCalledWith(
      expect.objectContaining({ context: CONTEXT_SAMPLE })
    );
  });

  it('passes extracted context to Kimi streams', async () => {
    const provider = new KimiProvider(createProviderConfig('kimi'));
    const createStreamSpy = jest
      .spyOn(provider, 'createStream')
      .mockResolvedValue(createMockStream());
    jest.spyOn(provider as any, 'parseSSEStream').mockReturnValue(createMockStream<string>());

    const request: TextGenRequest = {
      model: 'kimi-model',
      prompt: '继续写作',
      context: CONTEXT_SAMPLE,
      maxTokens: 100
    };

    await provider.streamText(request);

    expect(createStreamSpy).toHaveBeenCalledWith(
      expect.objectContaining({ context: CONTEXT_SAMPLE })
    );
  });
});
