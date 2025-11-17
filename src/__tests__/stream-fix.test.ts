import { StreamProcessor } from '@/services/StreamProcessor';
import { ProviderManager } from '@/services/ProviderManager';
import type { AIRequest, DialogContext } from '@/types';
import { EventBus } from '@/core/EventBus';
import type { Editor } from 'obsidian';

// Mock editor
const mockEditor = {
  getCursor: jest.fn(() => ({ line: 0, ch: 0 })),
  lastLine: jest.fn(() => 10),
  getLine: jest.fn((line: number) => `Line ${line} content`),
  replaceRange: jest.fn(),
  setCursor: jest.fn(),
} as unknown as Editor;

// Mock provider
const mockProvider = {
  createStream: jest.fn().mockResolvedValue({
    getReader: () => ({
      read: jest.fn()
        .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hello"}}]}\n') })
        .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: {"choices":[{"delta":{"content":" World"}}]}\n') })
        .mockResolvedValueOnce({ done: false, value: new TextEncoder().encode('data: [DONE]\n') }),
      releaseLock: jest.fn(),
    }),
  }),
  testConnection: jest.fn().mockResolvedValue(true),
  getModels: jest.fn().mockResolvedValue([]),
};

describe('StreamProcessor Fix', () => {
  let streamProcessor: StreamProcessor;
  let providerManager: ProviderManager;
  let eventBus: EventBus;

  beforeEach(() => {
    eventBus = new EventBus();
    providerManager = new ProviderManager();
    streamProcessor = new StreamProcessor();
    
    // Mock the provider manager
    jest.spyOn(providerManager, 'getProvider').mockReturnValue(mockProvider as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should handle stream processing without undefined length errors', async () => {
    const request: AIRequest = {
      prompt: 'Test prompt',
      context: 'Test context',
      model: 'gpt-3.5-turbo',
      providerId: 'openai-test',
      stream: true,
    };

    const context: DialogContext = {
      trigger: '@',
      position: { line: 0, ch: 0 },
      mode: 'continue',
      context: 'Test context',
      providerManager: providerManager,
    };

    const streamRequest = {
      request,
      context,
      editor: mockEditor,
      position: 0,
    };

    // This should not throw an error about undefined length
    await expect(streamProcessor.process(streamRequest)).resolves.not.toThrow();

    // Verify that content was inserted
    expect(mockEditor.replaceRange).toHaveBeenCalled();
    
    // Verify the content makes sense
    const calls = (mockEditor.replaceRange as jest.Mock).mock.calls;
    const insertedText = calls.map(call => call[0]).join('');
    expect(insertedText).toContain('Hello');
    expect(insertedText).toContain('World');
  });

  it('should handle invalid cursor positions gracefully', async () => {
    const invalidEditor = {
      getCursor: jest.fn(() => null), // Invalid cursor
      lastLine: jest.fn(() => 10),
      getLine: jest.fn(() => 'Line content'),
      replaceRange: jest.fn(),
      setCursor: jest.fn(),
    } as unknown as Editor;

    const request: AIRequest = {
      prompt: 'Test prompt',
      context: 'Test context',
      model: 'gpt-3.5-turbo',
      providerId: 'openai-test',
      stream: true,
    };

    const context: DialogContext = {
      trigger: '@',
      position: { line: 0, ch: 0 },
      mode: 'continue',
      context: 'Test context',
      providerManager: providerManager,
    };

    const streamRequest = {
      request,
      context,
      editor: invalidEditor,
      position: 0,
    };

    // Should not throw even with invalid cursor
    await expect(streamProcessor.process(streamRequest)).resolves.not.toThrow();
  });
});