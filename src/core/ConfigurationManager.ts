import type { FlowAIPluginSettings, ProviderConfig } from '@/types';
import { DEFAULT_SETTINGS } from '@/types';
import { logger } from '@/utils/Logger';
import { createSecureStorage } from '@/utils/SecureStorage';

export interface IConfigurationManager {
  getSettings(): FlowAIPluginSettings;
  updateSettings(settings: Partial<FlowAIPluginSettings>): Promise<void>;
  getProvider(providerId: string): ProviderConfig | undefined;
  getProviderWithApiKey(providerId: string): Promise<ProviderConfig | undefined>;
  addProvider(provider: ProviderConfig): Promise<void>;
  updateProvider(providerId: string, updates: Partial<ProviderConfig>): Promise<void>;
  removeProvider(providerId: string): Promise<void>;
  testProvider(providerId: string): Promise<boolean>;
  resetToDefaults(): Promise<void>;
  setSettings(settings: FlowAIPluginSettings): void;
}

export class ConfigurationManager implements IConfigurationManager {
  private settings: FlowAIPluginSettings;
  private saveCallback: (settings: FlowAIPluginSettings) => Promise<void>;
  private secureStorage = createSecureStorage();

  constructor(
    initialSettings: FlowAIPluginSettings,
    saveCallback: (settings: FlowAIPluginSettings) => Promise<void>
  ) {
    this.settings = { ...initialSettings };
    this.saveCallback = saveCallback;
  }

  getSettings(): FlowAIPluginSettings {
    return { ...this.settings };
  }

  async updateSettings(updates: Partial<FlowAIPluginSettings>): Promise<void> {
    this.settings = {
      ...this.settings,
      ...updates,
      version: this.settings.version,
    };

    await this.saveSettings();
    logger.info('Settings updated', { updates });
  }

  getProvider(providerId: string): ProviderConfig | undefined {
    const provider = this.settings.providers.find(p => p.id === providerId);
    if (!provider) return undefined;

    // Return a copy without the API key for security
    const { apiKey, ...providerWithoutKey } = provider;
    return {
      ...providerWithoutKey,
      apiKey: '••••••••', // Masked API key
    } as ProviderConfig;
  }

  async getProviderWithApiKey(providerId: string): Promise<ProviderConfig | undefined> {
    const provider = this.settings.providers.find(p => p.id === providerId);
    if (!provider) return undefined;

    // Retrieve the actual API key from secure storage
    const apiKey = await this.secureStorage.retrieve(`provider_${providerId}_api_key`);

    return {
      ...provider,
      apiKey: apiKey || provider.apiKey, // Fallback to stored key if secure retrieval fails
    };
  }

  async addProvider(provider: ProviderConfig): Promise<void> {
    const existingIndex = this.settings.providers.findIndex(p => p.id === provider.id);

    if (existingIndex >= 0) {
      throw new Error(`Provider with ID '${provider.id}' already exists`);
    }

    // Store API key securely
    if (provider.apiKey && provider.apiKey !== '••••••••') {
      await this.secureStorage.store(`provider_${provider.id}_api_key`, provider.apiKey);
    }

    // Create provider config without API key for storage
    const providerForStorage = {
      ...provider,
      apiKey: '••••••••', // Masked API key
    };

    this.settings.providers.push(providerForStorage);
    await this.saveSettings();
    logger.info('Provider added', { providerId: provider.id });
  }

  async updateProvider(providerId: string, updates: Partial<ProviderConfig>): Promise<void> {
    const providerIndex = this.settings.providers.findIndex(p => p.id === providerId);

    if (providerIndex < 0) {
      throw new Error(`Provider with ID '${providerId}' not found`);
    }

    // Handle API key update securely
    if (updates.apiKey && updates.apiKey !== '••••••••') {
      await this.secureStorage.store(`provider_${providerId}_api_key`, updates.apiKey);
      // Remove API key from updates for storage
      delete updates.apiKey;
    }

    this.settings.providers[providerIndex] = {
      ...this.settings.providers[providerIndex],
      ...updates,
      id: providerId, // Ensure ID doesn't change
    } as ProviderConfig;

    await this.saveSettings();
    logger.info('Provider updated', { providerId, updates });
  }

  async removeProvider(providerId: string): Promise<void> {
    const providerIndex = this.settings.providers.findIndex(p => p.id === providerId);

    if (providerIndex < 0) {
      throw new Error(`Provider with ID '${providerId}' not found`);
    }

    // Check if provider is used in model assignments
    const assignments = this.settings.modelAssignment;
    if (
      assignments.text.providerId === providerId ||
      assignments.image.providerId === providerId ||
      assignments.vision.providerId === providerId
    ) {
      throw new Error('Cannot remove provider that is currently assigned to a model type');
    }

    // Remove API key from secure storage
    await this.secureStorage.remove(`provider_${providerId}_api_key`);

    this.settings.providers.splice(providerIndex, 1);
    await this.saveSettings();
    logger.info('Provider removed', { providerId });
  }

  async testProvider(providerId: string): Promise<boolean> {
    const provider = await this.getProviderWithApiKey(providerId);
    if (!provider) {
      throw new Error(`Provider with ID '${providerId}' not found`);
    }

    try {
      // Import ProviderFactory dynamically to avoid circular dependencies
      const { ProviderFactory } = await import('@/providers');
      const providerInstance = ProviderFactory.createProvider(provider);

      // Test by trying to get available models
      const models = await providerInstance.getModels();
      return models.length > 0;
    } catch (error) {
      logger.error('Provider test failed', error, { providerId });
      return false;
    }
  }

  async resetToDefaults(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS };
    await this.saveSettings();
    logger.info('Settings reset to defaults');
  }

  setSettings(settings: FlowAIPluginSettings): void {
    this.settings = { ...settings };
  }

  private async saveSettings(): Promise<void> {
    try {
      await this.saveCallback(this.settings);
    } catch (error) {
      logger.error('Failed to save settings', error);
      throw new Error('Failed to save settings');
    }
  }

  validateSettings(): string[] {
    const errors: string[] = [];

    // Validate providers
    this.settings.providers.forEach(provider => {
      if (!provider.apiKey) {
        errors.push(`Provider '${provider.name}' is missing API key`);
      }
      if (provider.models.length === 0) {
        errors.push(`Provider '${provider.name}' has no models configured`);
      }
    });

    // Validate model assignments
    const assignments = this.settings.modelAssignment;
    const providers = this.settings.providers;

    Object.entries(assignments).forEach(([type, assignment]) => {
      const provider = providers.find(p => p.id === assignment.providerId);
      if (!provider) {
        errors.push(`Model assignment for '${type}' references non-existent provider`);
        return;
      }

      const model = provider.models.find(m => m.id === assignment.modelId);
      if (!model) {
        errors.push(`Model assignment for '${type}' references non-existent model`);
      }
    });

    return errors;
  }
}

export const createConfigurationManager = (
  initialSettings: FlowAIPluginSettings,
  saveCallback: (settings: FlowAIPluginSettings) => Promise<void>
): IConfigurationManager => {
  return new ConfigurationManager(initialSettings, saveCallback);
};
