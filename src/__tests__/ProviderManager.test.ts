import { ProviderManager } from '@/services/ProviderManager';
import { ProviderFactory } from '@/providers';
import type { ProviderConfig, FlowAIPluginSettings } from '@/types';
import { eventBus } from '@/core/EventBus';

// Mock the ProviderFactory
jest.mock('@/providers', () => ({
  ProviderFactory: {
    createProvider: jest.fn((config) => ({
      testConnection: jest.fn().mockResolvedValue(true),
      getModels: jest.fn().mockResolvedValue([
        {
          id: 'test-model',
          name: 'Test Model',
          type: 'text' as const,
          contextLength: 8000,
          supportsImages: false,
          supportsStreaming: true,
          maxTokens: 2000,
        },
      ]),
      createStream: jest.fn(),
      cancelStream: jest.fn(),
      config,
    })),
  },
}));

describe('ProviderManager', () => {
  let providerManager: ProviderManager;
  let mockSettings: FlowAIPluginSettings;

  beforeEach(() => {
    providerManager = new ProviderManager();
    mockSettings = {
      version: '1.0.0',
      providers: [
        {
          id: 'openai',
          name: 'OpenAI',
          type: 'openai',
          apiKey: 'test-key',
          baseUrl: 'https://api.openai.com/v1',
          models: [
            {
              id: 'gpt-3.5-turbo',
              name: 'GPT-3.5 Turbo',
              type: 'text',
              contextLength: 16384,
              supportsImages: false,
              supportsStreaming: true,
              maxTokens: 2048,
            },
          ],
          enabled: true,
          isCustom: false,
        },
        {
          id: 'doubao',
          name: 'Doubao',
          type: 'doubao',
          apiKey: 'test-key',
          baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
          models: [
            {
              id: 'doubao-pro-32k',
              name: 'Doubao Pro 32K',
              type: 'text',
              contextLength: 32000,
              supportsImages: false,
              supportsStreaming: true,
              maxTokens: 4000,
            },
          ],
          enabled: true,
          isCustom: false,
        },
      ],
      modelAssignment: {
        text: { providerId: 'openai', modelId: 'gpt-3.5-turbo' },
        image: { providerId: '', modelId: '' },
        vision: { providerId: '', modelId: '' },
      },
      prompts: { items: [], customPrompts: [] },
      shortcuts: { continueText: '', rewriteText: '', generateImage: '', recognizeImage: '' },
      behavior: {
        autoSave: true,
        streamingBehavior: 'typewriter',
        typewriterSpeed: 50,
        contextWindow: 2000,
        autoFormat: true,
        enableLogging: false,
        enableSymbolDetection: true,
        symbolDetectionDelay: 300,
      },
      ui: {
        dialogWidth: 450,
        dialogMaxHeight: 300,
        animation: 'fade',
        theme: 'auto',
        showPreview: true,
      },
    };
  });

  afterEach(() => {
    providerManager.clear();
    jest.clearAllMocks();
  });

  describe('updateProviders', () => {
    it('should initialize providers from settings', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      expect(providerManager.hasProvider('openai')).toBe(true);
      expect(providerManager.hasProvider('doubao')).toBe(true);
      expect(ProviderFactory.createProvider).toHaveBeenCalledTimes(2);
    });

    it('should remove disabled providers', async () => {
      // First, add all providers
      await providerManager.updateProviders(mockSettings.providers);
      expect(providerManager.getAllProviders()).toHaveLength(2);

      // Then disable one
      const disabledProviders = mockSettings.providers.map(p => ({
        ...p,
        enabled: p.id === 'doubao' ? false : p.enabled,
      }));

      await providerManager.updateProviders(disabledProviders);

      expect(providerManager.hasProvider('openai')).toBe(true);
      expect(providerManager.hasProvider('doubao')).toBe(false);
      expect(providerManager.getAllProviders()).toHaveLength(1);
    });

    it('should handle provider initialization errors gracefully', async () => {
      (ProviderFactory.createProvider as jest.Mock).mockImplementationOnce(() => {
        throw new Error('Provider initialization failed');
      });

      await providerManager.updateProviders(mockSettings.providers);

      // Should still have the second provider
      expect(providerManager.hasProvider('doubao')).toBe(true);
      expect(providerManager.hasProvider('openai')).toBe(false);
    });
  });

  describe('getProvider', () => {
    it('should return provider by ID', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const provider = providerManager.getProvider('openai');
      expect(provider).toBeDefined();
      expect(provider?.config.id).toBe('openai');
    });

    it('should return undefined for non-existent provider', () => {
      const provider = providerManager.getProvider('non-existent');
      expect(provider).toBeUndefined();
    });
  });

  describe('testProvider', () => {
    it('should test provider connection successfully', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const result = await providerManager.testProvider('openai');
      expect(result).toBe(true);
    });

    it('should return false for non-existent provider', async () => {
      const result = await providerManager.testProvider('non-existent');
      expect(result).toBe(false);
    });

    it('should handle test connection errors', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const provider = providerManager.getProvider('openai');
      if (provider) {
        provider.testConnection = jest.fn().mockRejectedValue(new Error('Connection failed'));
      }

      const result = await providerManager.testProvider('openai');
      expect(result).toBe(false);
    });
  });

  describe('getProviderModels', () => {
    it('should return models for provider', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const models = await providerManager.getProviderModels('openai');
      expect(models).toHaveLength(1);
      expect(models[0].id).toBe('test-model');
    });

    it('should throw error for non-existent provider', async () => {
      await expect(providerManager.getProviderModels('non-existent')).rejects.toThrow(
        "Provider 'non-existent' not found"
      );
    });
  });

  describe('getAvailableModels', () => {
    it('should return all available models', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const models = providerManager.getAvailableModels();
      expect(models).toHaveLength(2); // One from each provider
    });

    it('should filter models by type', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const textModels = providerManager.getAvailableModels('text');
      expect(textModels).toHaveLength(2);
    });

    it('should return empty array when no providers', () => {
      const models = providerManager.getAvailableModels();
      expect(models).toHaveLength(0);
    });
  });

  describe('getStats', () => {
    it('should return provider statistics', async () => {
      await providerManager.updateProviders(mockSettings.providers);

      const stats = providerManager.getStats();
      expect(stats).toEqual({
        totalProviders: 2,
        enabledProviders: 2,
        totalModels: 2,
        enabledModels: 2,
      });
    });

    it('should handle disabled providers in stats', async () => {
      const disabledProviders = mockSettings.providers.map(p => ({
        ...p,
        enabled: false,
      }));

      await providerManager.updateProviders(disabledProviders);

      const stats = providerManager.getStats();
      expect(stats).toEqual({
        totalProviders: 0,
        enabledProviders: 0,
        totalModels: 0,
        enabledModels: 0,
      });
    });
  });

  describe('settings change handling', () => {
    it('should update providers when settings change', (done) => {
      const mockCallback = jest.fn();
      eventBus.on('settings-changed', mockCallback);

      providerManager.updateProviders(mockSettings.providers).then(() => {
        expect(mockCallback).toHaveBeenCalledWith({
          settings: expect.objectContaining({
            providers: mockSettings.providers,
          }),
        });
        done();
      });
    });
  });
});