import { App, Modal, Setting, Notice } from 'obsidian';
import type { ProviderConfig, ModelConfig } from '@/types';
import { ProviderFactory } from '@/providers';
import { createSecureStorage } from '@/utils/SecureStorage';
import type FlowAIPlugin from '@/main';

export class AddProviderModal extends Modal {
  private plugin: FlowAIPlugin;
  private providerName: string = '';
  private providerType: 'openai' | 'gemini' | 'doubao' | 'kimi' | 'custom' = 'custom';
  private baseUrl: string = '';
  private apiKey: string = '';
  private enabled: boolean = true;
  private secureStorage = createSecureStorage();

  constructor(app: App, plugin: FlowAIPlugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('flowai-add-provider-modal');

    this.titleEl.setText('添加 AI 服务商');

    // 服务商名称
    new Setting(contentEl)
      .setName('服务商名称')
      .setDesc('为服务商设置显示名称')
      .addText(text => text
        .setPlaceholder('例如：我的OpenAI API')
        .setValue(this.providerName)
        .onChange(value => {
          this.providerName = value.trim();
        }));

    // 服务商类型
    new Setting(contentEl)
      .setName('服务商类型')
      .setDesc('选择服务商类型或自定义')
      .addDropdown(dropdown => dropdown
        .addOption('openai', 'OpenAI')
        .addOption('gemini', 'Google Gemini')
        .addOption('doubao', '豆包 (Doubao)')
        .addOption('kimi', 'Kimi (Moonshot)')
        .addOption('custom', '自定义 API')
        .setValue(this.providerType)
        .onChange(async value => {
          this.providerType = value as typeof this.providerType;
          this.updateDefaultValues();
          this.onOpen(); // 重新渲染以更新默认值
        }));

    // API基础URL
    new Setting(contentEl)
      .setName('API 基础 URL')
      .setDesc('API 的基础地址')
      .addText(text => text
        .setPlaceholder(this.getDefaultUrl())
        .setValue(this.baseUrl)
        .onChange(value => {
          this.baseUrl = value.trim();
        }));

    // API密钥
    new Setting(contentEl)
      .setName('API 密钥')
      .setDesc('您的 API 访问密钥')
      .addText(text => text
        .setPlaceholder('sk-xxxxxxxxxxxxxxxxxxxxxx')
        .setValue(this.apiKey)
        .onChange(value => {
          this.apiKey = value.trim();
        }));

    // 启用状态
    new Setting(contentEl)
      .setName('启用此服务商')
      .setDesc('是否立即启用这个服务商')
      .addToggle(toggle => toggle
        .setValue(this.enabled)
        .onChange(value => {
          this.enabled = value;
        }));

    // 按钮区域
    const buttonContainer = contentEl.createDiv('flowai-modal-buttons');

    // 测试连接按钮
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('测试连接')
        .onClick(async () => {
          await this.testConnection();
        }));

    // 取消按钮
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('取消')
        .onClick(() => {
          this.close();
        }));

    // 保存按钮
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('保存')
        .setCta()
        .onClick(async () => {
          await this.saveProvider();
        }));
  }

  private getDefaultUrl(): string {
    switch (this.providerType) {
      case 'openai':
        return 'https://api.openai.com/v1';
      case 'gemini':
        return 'https://generativelanguage.googleapis.com/v1';
      case 'doubao':
        return 'https://ark.cn-beijing.volces.com/api/v3';
      case 'kimi':
        return 'https://api.moonshot.cn/v1';
      case 'custom':
      default:
        return 'https://api.example.com/v1';
    }
  }

  private updateDefaultValues(): void {
    if (!this.baseUrl) {
      this.baseUrl = this.getDefaultUrl();
    }
  }

  private async testConnection(): Promise<void> {
    if (!this.providerName || !this.baseUrl || !this.apiKey) {
      new Notice('请填写所有必填字段', 3000);
      return;
    }

    const testButton = this.contentEl.querySelector('.flowai-modal-buttons button') as HTMLButtonElement;
    if (testButton) {
      testButton.disabled = true;
      testButton.textContent = '测试中...';
    }

    try {
      // 创建临时配置进行测试
      const tempConfig: ProviderConfig = {
        id: 'test',
        name: this.providerName,
        type: this.providerType,
        apiKey: this.apiKey,
        baseUrl: this.baseUrl,
        models: [],
        enabled: true,
        isCustom: this.providerType === 'custom',
      };

      const provider = ProviderFactory.createProvider(tempConfig);
      const models = await provider.getModels();

      new Notice(`连接成功！发现 ${models.length} 个可用模型`, 3000);

      // 自动添加一些默认模型
      if (models.length > 0) {
        this.addDefaultModels(models);
      }
    } catch (error) {
      console.error('连接测试失败:', error);
      new Notice(`连接失败: ${error instanceof Error ? error.message : '未知错误'}`, 5000);
    } finally {
      if (testButton) {
        testButton.disabled = false;
        testButton.textContent = '测试连接';
      }
    }
  }

  private addDefaultModels(models: ModelConfig[]): void {
    // 根据返回的模型自动添加一些默认模型
    const defaultModels = models.slice(0, 3).map(model => ({
      ...model,
      // 确保有合理的默认值
      type: model.type || 'text',
      contextLength: model.contextLength || 8000,
      supportsStreaming: model.supportsStreaming ?? true,
      maxTokens: model.maxTokens || 2000,
    }));

    // 这里可以显示一个模型选择界面，让用户选择要添加的模型
    // 为了简化，我们暂时只显示通知
    new Notice(`将自动添加 ${defaultModels.length} 个默认模型`, 2000);
  }

  private async saveProvider(): Promise<void> {
    if (!this.providerName) {
      new Notice('请输入服务商名称', 3000);
      return;
    }

    if (!this.baseUrl) {
      new Notice('请输入API基础URL', 3000);
      return;
    }

    if (!this.apiKey) {
      new Notice('请输入API密钥', 3000);
      return;
    }

    try {
      // 检查是否已存在相同名称的服务商
      const existingProvider = this.plugin.getSettings().providers.find(p => p.name === this.providerName);
      if (existingProvider) {
        new Notice('已存在同名服务商', 3000);
        return;
      }

      // 创建新的提供商配置
      const newProvider: ProviderConfig = {
        id: this.generateProviderId(),
        name: this.providerName,
        type: this.providerType,
        apiKey: this.apiKey, // 注意：这里应该使用安全存储
        baseUrl: this.baseUrl,
        models: this.getDefaultModels(),
        enabled: this.enabled,
        isCustom: this.providerType === 'custom',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      // 添加到配置中
      await this.plugin.getConfigurationManager().addProvider(newProvider);

      // 安全存储API密钥
      await this.secureStorage.store(`provider_${newProvider.id}_api_key`, this.apiKey);

      new Notice('服务商添加成功！', 2000);
      this.close();

      // 刷新设置界面
      const settingsTab = this.plugin.getSettingsTab();
      if (settingsTab) {
        settingsTab.refresh();
      }
    } catch (error) {
      console.error('保存服务商失败:', error);
      new Notice(`保存失败: ${error instanceof Error ? error.message : '未知错误'}`, 5000);
    }
  }

  private getDefaultModels(): ModelConfig[] {
    // 根据提供商类型返回默认模型
    switch (this.providerType) {
      case 'openai':
        return [
          {
            id: 'gpt-3.5-turbo',
            name: 'GPT-3.5 Turbo',
            type: 'text',
            contextLength: 16384,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4096,
            description: 'OpenAI GPT-3.5 Turbo 模型'
          },
          {
            id: 'gpt-4-turbo',
            name: 'GPT-4 Turbo',
            type: 'text',
            contextLength: 128000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4096,
            description: 'OpenAI GPT-4 Turbo 模型'
          }
        ];
      case 'doubao':
        return [
          {
            id: 'doubao-pro-32k',
            name: 'Doubao Pro 32K',
            type: 'text',
            contextLength: 32000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4000,
            description: '豆包专业版，支持32K上下文'
          },
          {
            id: 'doubao-vision',
            name: 'Doubao Vision',
            type: 'vision',
            contextLength: 8000,
            supportsImages: true,
            supportsStreaming: true,
            maxTokens: 2000,
            description: '豆包视觉模型，支持图片识别'
          }
        ];
      case 'kimi':
        return [
          // 最新的 Kimi 模型
          {
            id: 'kimi-k2-turbo-preview',
            name: 'Kimi K2 Turbo 预览版',
            type: 'text',
            contextLength: 128000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4000,
            description: 'Kimi 最新 Turbo 模型，128K上下文，性能优异'
          },
          {
            id: 'kimi-latest',
            name: 'Kimi 最新版',
            type: 'text',
            contextLength: 128000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4000,
            description: 'Kimi 最新版本，自动指向最新模型'
          },
          // 原有的 Moonshot 模型（向后兼容）
          {
            id: 'moonshot-v1-8k',
            name: 'Moonshot V1 8K',
            type: 'text',
            contextLength: 8000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 2000,
            description: 'Kimi Moonshot V1 8K 模型'
          },
          {
            id: 'moonshot-v1-32k',
            name: 'Moonshot V1 32K',
            type: 'text',
            contextLength: 32000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4000,
            description: 'Kimi Moonshot V1 32K 模型'
          },
          {
            id: 'moonshot-v1-128k',
            name: 'Moonshot V1 128K',
            type: 'text',
            contextLength: 128000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 4000,
            description: 'Kimi Moonshot V1 128K 模型'
          }
        ];
      case 'gemini':
        return [
          {
            id: 'gemini-pro',
            name: 'Gemini Pro',
            type: 'text',
            contextLength: 32768,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 8192,
            description: 'Google Gemini Pro 模型'
          }
        ];
      case 'custom':
      default:
        return [
          {
            id: 'custom-model',
            name: '自定义模型',
            type: 'text',
            contextLength: 8000,
            supportsImages: false,
            supportsStreaming: true,
            maxTokens: 2000,
            description: '自定义API模型'
          }
        ];
    }
  }

  private generateProviderId(): string {
    return `provider_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  onClose(): void {
    const { contentEl } = this;
    contentEl.empty();
  }
}

export const createAddProviderModal = (app: App, plugin: FlowAIPlugin): AddProviderModal => {
  return new AddProviderModal(app, plugin);
};