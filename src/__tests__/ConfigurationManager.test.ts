import { ConfigurationManager } from '@/core/ConfigurationManager';
import type { FlowAIPluginSettings, ProviderConfig } from '@/types';
import { DEFAULT_SETTINGS } from '@/types';

// Mock logger
jest.mock('@/utils/Logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('ConfigurationManager', () => {
  let configManager: ConfigurationManager;
  let mockSettings: FlowAIPluginSettings;
  let mockSaveCallback: jest.Mock;

  beforeEach(() => {
    mockSettings = {
      ...DEFAULT_SETTINGS,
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
      ],
    };

    mockSaveCallback = jest.fn().mockResolvedValue(undefined);
    configManager = new ConfigurationManager(mockSettings, mockSaveCallback);
  });

  describe('getSettings', () => {
    it('should return current settings', () => {
      const settings = configManager.getSettings();
      expect(settings).toEqual(mockSettings);
      expect(settings).not.toBe(mockSettings); // Should be a copy
    });
  });

  describe('updateSettings', () => {
    it('should update settings and call save callback', async () => {
      const updates = {
        behavior: {
          ...mockSettings.behavior,
          typewriterSpeed: 100,
        },
      };

      await configManager.updateSettings(updates);

      const updatedSettings = configManager.getSettings();
      expect(updatedSettings.behavior.typewriterSpeed).toBe(100);
      expect(mockSaveCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          behavior: expect.objectContaining({
            typewriterSpeed: 100,
          }),
        })
      );
    });

    it('should preserve version when updating settings', async () => {
      const updates = { version: '2.0.0' };
      await configManager.updateSettings(updates);

      const settings = configManager.getSettings();
      expect(settings.version).toBe(mockSettings.version);
    });

    it('should handle save callback errors', async () => {
      mockSaveCallback.mockRejectedValue(new Error('Save failed'));

      await expect(configManager.updateSettings({})).rejects.toThrow('Failed to save settings');
    });
  });

  describe('getProvider', () => {
    it('should return provider by ID', () => {
      const provider = configManager.getProvider('openai');
      expect(provider).toBeDefined();
      expect(provider?.id).toBe('openai');
    });

    it('should return undefined for non-existent provider', () => {
      const provider = configManager.getProvider('non-existent');
      expect(provider).toBeUndefined();
    });
  });

  describe('addProvider', () => {
    it('should add new provider', async () => {
      const newProvider: ProviderConfig = {
        id: 'new-provider',
        name: 'New Provider',
        type: 'custom',
        apiKey: 'new-key',
        baseUrl: 'https://new-api.com',
        models: [],
        enabled: true,
        isCustom: true,
      };

      await configManager.addProvider(newProvider);

      const provider = configManager.getProvider('new-provider');
      expect(provider).toBeDefined();
      expect(provider?.name).toBe('New Provider');
      expect(mockSaveCallback).toHaveBeenCalled();
    });

    it('should throw error if provider ID already exists', async () => {
      const duplicateProvider: ProviderConfig = {
        id: 'openai',
        name: 'Duplicate OpenAI',
        type: 'openai',
        apiKey: 'duplicate-key',
        baseUrl: 'https://duplicate.com',
        models: [],
        enabled: true,
        isCustom: false,
      };

      await expect(configManager.addProvider(duplicateProvider)).rejects.toThrow(
        "Provider with ID 'openai' already exists"
      );
    });
  });

  describe('updateProvider', () => {
    it('should update existing provider', async () => {
      const updates = {
        name: 'Updated OpenAI',
        apiKey: 'updated-key',
      };

      await configManager.updateProvider('openai', updates);

      const provider = configManager.getProvider('openai');
      expect(provider?.name).toBe('Updated OpenAI');
      expect(provider?.apiKey).toBe('updated-key');
      expect(provider?.updatedAt).toBeDefined();
      expect(mockSaveCallback).toHaveBeenCalled();
    });

    it('should preserve provider ID', async () => {
      const updates = {
        id: 'different-id',
        name: 'Updated Name',
      };

      await configManager.updateProvider('openai', updates);

      const provider = configManager.getProvider('openai');
      expect(provider?.id).toBe('openai'); // Should remain unchanged
      expect(provider?.name).toBe('Updated Name');
    });

    it('should throw error for non-existent provider', async () => {
      await expect(configManager.updateProvider('non-existent', {})).rejects.toThrow(
        "Provider with ID 'non-existent' not found"
      );
    });
  });

  describe('removeProvider', () => {
    it('should remove provider', async () => {
      await configManager.removeProvider('openai');

      const provider = configManager.getProvider('openai');
      expect(provider).toBeUndefined();
      expect(mockSaveCallback).toHaveBeenCalled();
    });

    it('should throw error for non-existent provider', async () => {
      await expect(configManager.removeProvider('non-existent')).rejects.toThrow(
        "Provider with ID 'non-existent' not found"
      );
    });

    it('should throw error if provider is used in model assignments', async () => {
      // Set up settings with provider in assignment
      const settingsWithAssignment = {
        ...mockSettings,
        modelAssignment: {
          text: { providerId: 'openai', modelId: 'gpt-3.5-turbo' },
          image: { providerId: '', modelId: '' },
          vision: { providerId: '', modelId: '' },
        },
      };

      const configManagerWithAssignment = new ConfigurationManager(settingsWithAssignment, mockSaveCallback);

      await expect(configManagerWithAssignment.removeProvider('openai')).rejects.toThrow(
        'This provider is being used, please change model assignment'
      );
    });
  });

  describe('testProvider', () => {
    it('should test provider successfully', async () => {
      const result = await configManager.testProvider('openai');
      expect(result).toBe(true);
    });

    it('should return false for non-existent provider', async () => {
      const result = await configManager.testProvider('non-existent');
      expect(result).toBe(false);
    });

    it('should return false for provider without API key', async () => {
      const settingsWithoutKey = {
        ...mockSettings,
        providers: [
          {
            ...mockSettings.providers[0],
            apiKey: '',
          },
        ],
      };

      const configManagerWithoutKey = new ConfigurationManager(settingsWithoutKey, mockSaveCallback);
      const result = await configManagerWithoutKey.testProvider('openai');
      expect(result).toBe(false);
    });
  });

  describe('resetToDefaults', () => {
    it('should reset settings to defaults', async () => {
      // Make some changes
      await configManager.updateSettings({
        behavior: { ...mockSettings.behavior, typewriterSpeed: 100 },
      });

      await configManager.resetToDefaults();

      const settings = configManager.getSettings();
      expect(settings.behavior.typewriterSpeed).toBe(DEFAULT_SETTINGS.behavior.typewriterSpeed);
      expect(settings.providers).toEqual(DEFAULT_SETTINGS.providers);
      expect(mockSaveCallback).toHaveBeenCalledTimes(3); // update + reset
    });
  });

  describe('validateSettings', () => {
    it('should validate settings without errors', () => {
      const errors = configManager.validateSettings();
      expect(errors).toHaveLength(0);
    });

    it('should detect missing API keys', () => {
      const settingsWithoutKey = {
        ...mockSettings,
        providers: [
          {
            ...mockSettings.providers[0],
            apiKey: '',
          },
        ],
      };

      const configManagerWithoutKey = new ConfigurationManager(settingsWithoutKey, mockSaveCallback);
      const errors = configManagerWithoutKey.validateSettings();
      expect(errors).toContain("Provider 'OpenAI' is missing API key");
    });

    it('should detect providers without models', () => {
      const settingsWithoutModels = {
        ...mockSettings,
        providers: [
          {
            ...mockSettings.providers[0],
            models: [],
          },
        ],
      };

      const configManagerWithoutModels = new ConfigurationManager(settingsWithoutModels, mockSaveCallback);
      const errors = configManagerWithoutModels.validateSettings();
      expect(errors).toContain("Provider 'OpenAI' has no models configured");
    });

    it('should detect invalid model assignments', () => {
      const settingsWithInvalidAssignment = {
        ...mockSettings,
        modelAssignment: {
          text: { providerId: 'non-existent', modelId: 'some-model' },
          image: { providerId: '', modelId: '' },
          vision: { providerId: '', modelId: '' },
        },
      };

      const configManagerWithInvalid = new ConfigurationManager(settingsWithInvalidAssignment, mockSaveCallback);
      const errors = configManagerWithInvalid.validateSettings();
      expect(errors).toContain("Model assignment for 'text' references non-existent provider");
    });
  });
});