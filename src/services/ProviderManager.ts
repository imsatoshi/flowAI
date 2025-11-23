import type { ProviderConfig, ModelInfo } from '@/types';
import { ProviderFactory } from '@/providers';
import { logger } from '@/utils/Logger';
import { eventBus } from '@/core/EventBus';
import type { BaseAIProvider } from '@/providers/AIStreamProvider';
import type { IConfigurationManager } from '@/core/ConfigurationManager';

export class ProviderManager {
  private providers = new Map<string, BaseAIProvider>();
  private providerConfigs = new Map<string, ProviderConfig>();
  private configurationManager: IConfigurationManager | undefined;

  constructor(configurationManager?: IConfigurationManager) {
    this.configurationManager = configurationManager;
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    eventBus.on('settings-changed', ({ settings }) => {
      this.updateProviders(settings.providers);
    });
  }

  async updateProviders(configs: ProviderConfig[]): Promise<void> {
    logger.info('Updating providers', { count: configs.length });

    // Remove disabled providers
    const enabledIds = new Set(configs.filter(p => p.enabled).map(p => p.id));
    for (const [id] of this.providers) {
      if (!enabledIds.has(id)) {
        this.providers.delete(id);
        this.providerConfigs.delete(id);
      }
    }

    // Add or update providers
    for (const config of configs) {
      if (!config.enabled) continue;

      try {
        // Get provider with actual API key if configuration manager is available
        let providerConfig = config;
        if (this.configurationManager) {
          const fullConfig = await this.configurationManager.getProviderWithApiKey(config.id);
          if (fullConfig) {
            providerConfig = fullConfig;
          }
        }

        const provider = ProviderFactory.createProvider(providerConfig);
        this.providers.set(config.id, provider);
        this.providerConfigs.set(config.id, config);
        logger.info('Provider initialized', { providerId: config.id });
      } catch (error) {
        logger.error('Failed to initialize provider', error, { providerId: config.id });
      }
    }
  }

  getProvider(providerId: string): BaseAIProvider | undefined {
    return this.providers.get(providerId);
  }

  getProviderConfig(providerId: string): ProviderConfig | undefined {
    return this.providerConfigs.get(providerId);
  }

  getAllProviders(): BaseAIProvider[] {
    return Array.from(this.providers.values());
  }

  getAllProviderConfigs(): ProviderConfig[] {
    return Array.from(this.providerConfigs.values());
  }

  getEnabledProviders(): BaseAIProvider[] {
    return this.getAllProviders().filter(provider => {
      const config = this.providerConfigs.get(provider.constructor.name.toLowerCase());
      return config?.enabled ?? false;
    });
  }

  async testProvider(providerId: string): Promise<boolean> {
    const provider = this.providers.get(providerId);
    if (!provider) {
      logger.warn('Provider not found for testing', { providerId });
      return false;
    }

    try {
      const result = await provider.testConnection();
      logger.info('Provider test completed', { providerId, result });
      return result;
    } catch (error) {
      logger.error('Provider test failed', error, { providerId });
      return false;
    }
  }

  async testAllProviders(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};

    for (const [providerId, provider] of this.providers.entries()) {
      try {
        results[providerId] = await provider.testConnection();
      } catch (error) {
        logger.error('Provider test failed', error, { providerId });
        results[providerId] = false;
      }
    }

    return results;
  }

  async getProviderModels(providerId: string): Promise<ModelInfo[]> {
    const provider = this.providers.get(providerId);
    if (!provider) {
      throw new Error(`Provider '${providerId}' not found`);
    }

    try {
      const models = await provider.getModels();
      logger.info('Models retrieved', { providerId, count: models.length });
      return models;
    } catch (error) {
      logger.error('Failed to get provider models', error, { providerId });
      throw error;
    }
  }

  getAvailableModels(type?: 'text' | 'image' | 'vision'): ModelInfo[] {
    const models: ModelInfo[] = [];

    for (const providerId of this.providers.keys()) {
      const config = this.providerConfigs.get(providerId);
      if (!config) continue;

      for (const model of config.models) {
        if (!type || model.type === type) {
          models.push({
            id: model.id,
            name: model.name,
            type: model.type,
            contextLength: model.contextLength,
            supportsImages: model.supportsImages,
            supportsStreaming: model.supportsStreaming,
            maxTokens: model.maxTokens,
          });
        }
      }
    }

    return models;
  }

  hasProvider(providerId: string): boolean {
    return this.providers.has(providerId);
  }

  isProviderEnabled(providerId: string): boolean {
    const config = this.providerConfigs.get(providerId);
    return config?.enabled ?? false;
  }

  getProviderTypes(): string[] {
    return Array.from(this.providerConfigs.values()).map(config => config.type);
  }

  clear(): void {
    this.providers.clear();
    this.providerConfigs.clear();
  }

  getStats(): {
    totalProviders: number;
    enabledProviders: number;
    totalModels: number;
    enabledModels: number;
  } {
    const enabledProviders = Array.from(this.providerConfigs.values()).filter(p => p.enabled);
    const totalModels = enabledProviders.reduce((sum, provider) => sum + provider.models.length, 0);

    return {
      totalProviders: this.providers.size,
      enabledProviders: enabledProviders.length,
      totalModels,
      enabledModels: totalModels,
    };
  }
}

export const createProviderManager = (configurationManager?: IConfigurationManager): ProviderManager => {
  return new ProviderManager(configurationManager);
};
