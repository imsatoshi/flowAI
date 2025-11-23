import FlowAIPlugin from '@/main';
import type { FlowAIPluginSettings, ProviderConfig } from '@/types';
import { DEFAULT_SETTINGS } from '@/types';
import type { App, PluginManifest } from 'obsidian';

describe('FlowAIPlugin.updateSettings', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('updates settings in place so dependent services keep the latest providers', async () => {
    const app = {} as App;
    const manifest: PluginManifest = {
      id: 'flowai',
      name: 'FlowAI',
      version: '1.0.0',
      minAppVersion: '0.15.0',
      author: 'FlowAI',
      description: 'Test manifest'
    };

    const plugin = new FlowAIPlugin(app, manifest);

    const initialSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as FlowAIPluginSettings;
    (plugin as any).settings = initialSettings;

    const saveSpy = jest
      .spyOn(plugin as any, 'saveSettings')
      .mockResolvedValue(undefined);

    const kimiProvider: ProviderConfig = {
      id: 'kimi-provider',
      name: 'Kimi',
      type: 'kimi',
      apiKey: 'test-key',
      baseUrl: 'https://api.moonshot.cn/v1',
      enabled: true,
      isCustom: false,
      models: [
        {
          id: 'kimi-chat',
          name: 'Kimi Chat',
          type: 'text',
          contextLength: 128000,
          supportsImages: false,
          supportsStreaming: true,
          maxTokens: 4000
        }
      ]
    };

    const updates: Partial<FlowAIPluginSettings> = {
      providers: [...initialSettings.providers, kimiProvider],
      modelAssignment: {
        ...initialSettings.modelAssignment,
        text: {
          providerId: kimiProvider.id,
          modelId: kimiProvider.models[0].id
        }
      }
    };

    await plugin.updateSettings(updates);

    expect((plugin as any).settings).toBe(initialSettings);
    expect((plugin as any).settings.providers).toEqual(updates.providers);
    expect((plugin as any).settings.modelAssignment.text).toEqual(updates.modelAssignment?.text);
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });
});
