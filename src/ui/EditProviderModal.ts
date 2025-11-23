import { App, Modal, Setting, Notice } from 'obsidian';
import type { ProviderConfig, ModelConfig } from '@/types';
import { ProviderFactory } from '@/providers';
import type FlowAIPlugin from '@/main';
import { createModelManagerModal } from './ModelManagerModal';

export class EditProviderModal extends Modal {
  private plugin: FlowAIPlugin;
  private provider: ProviderConfig;
  private providerName: string;
  private providerType: 'openai' | 'gemini' | 'doubao' | 'kimi' | 'qwen' | 'custom';
  private baseUrl: string;
  private apiKey: string;
  private enabled: boolean;

  constructor(app: App, plugin: FlowAIPlugin, provider: ProviderConfig) {
    super(app);
    this.plugin = plugin;
    this.provider = provider;
    this.providerName = provider.name;
    this.providerType = provider.type;
    this.baseUrl = provider.baseUrl;
    this.apiKey = provider.apiKey;
    this.enabled = provider.enabled;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('flowai-edit-provider-modal');

    this.titleEl.setText('编辑 AI 服务商');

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

    // 服务商类型（只读）
    new Setting(contentEl)
      .setName('服务商类型')
      .setDesc('服务商类型（不可更改）')
      .addDropdown(dropdown => dropdown
        .addOption('openai', 'OpenAI')
        .addOption('gemini', 'Google Gemini')
        .addOption('doubao', '豆包 (Doubao)')
        .addOption('kimi', 'Kimi (Moonshot)')
        .addOption('qwen', '通义千问 (Qwen)')
        .addOption('custom', '自定义 API')
        .setValue(this.providerType)
        .setDisabled(true)); // 禁用类型更改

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
      .setDesc('您的 API 访问密钥（留空保持现有密钥）')
      .addText(text => text
        .setPlaceholder('sk-xxxxxxxxxxxxxxxxxxxxxx')
        .setValue('')
        .onChange(value => {
          this.apiKey = value.trim();
        }));

    // 启用状态
    new Setting(contentEl)
      .setName('启用此服务商')
      .setDesc('是否启用这个服务商')
      .addToggle(toggle => toggle
        .setValue(this.enabled)
        .onChange(value => {
          this.enabled = value;
        }));

    // 模型管理部分
    this.createModelSettings(contentEl);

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

  private createModelSettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: '模型配置' });

    this.provider.models.forEach((model, index) => {
      const modelContainer = containerEl.createDiv('flowai-model-setting');
      modelContainer.style.border = '1px solid var(--background-modifier-border)';
      modelContainer.style.borderRadius = '6px';
      modelContainer.style.padding = '12px';
      modelContainer.style.marginBottom = '8px';

      new Setting(modelContainer)
        .setName(`模型: ${model.name}`)
        .setDesc(`ID: ${model.id} | 类型: ${model.type}`)
        .addToggle(toggle => toggle
          .setValue(true) // 假设模型默认启用
          .setTooltip('启用/禁用此模型')
          .onChange(async (value) => {
            // 这里可以实现模型的启用/禁用逻辑
          }));

      new Setting(modelContainer)
        .setName('最大令牌数')
        .addText(text => text
          .setPlaceholder('2000')
          .setValue(model.maxTokens.toString())
          .onChange(async (value) => {
            const maxTokens = parseInt(value);
            if (!isNaN(maxTokens) && maxTokens > 0) {
              this.provider.models[index].maxTokens = maxTokens;
            }
          }));
    });

    // 添加新模型按钮
    new Setting(containerEl)
      .setName('添加模型')
      .setDesc('添加新的模型配置')
      .addButton(button => button
        .setButtonText('添加模型')
        .onClick(() => {
          this.showAddModelModal();
        }));
  }

  private getDefaultUrl(): string {
    switch (this.providerType) {
      case 'openai':
        return 'https://api.openai.com/v1';
      case 'gemini':
        return 'https://generativelanguage.googleapis.com/v1';
      case 'qwen':
        return 'https://dashscope.aliyuncs.com/api/v1';
      case 'doubao':
        return 'https://ark.cn-beijing.volces.com/api/v4';
      case 'kimi':
        return 'https://api.moonshot.cn/v1';
      case 'custom':
      default:
        return 'https://api.example.com/v1';
    }
  }

  private async testConnection(): Promise<void> {
    if (!this.baseUrl) {
      new Notice('请输入API基础URL', 3000);
      return;
    }

    const testButton = this.contentEl.querySelector('.flowai-modal-buttons button') as HTMLButtonElement;
    if (testButton) {
      testButton.disabled = true;
      testButton.textContent = '测试中...';
    }

    try {
      // 使用当前配置进行测试
      const providerWithKey = await this.plugin.getConfigurationManager().getProviderWithApiKey(this.provider.id);
      const resolvedApiKey = this.apiKey || providerWithKey?.apiKey;

      if (!resolvedApiKey) {
        new Notice('请先配置 API 密钥', 3000);
        return;
      }
      const testConfig: ProviderConfig = {
        ...this.provider,
        name: this.providerName,
        baseUrl: this.baseUrl,
        apiKey: resolvedApiKey,
        enabled: this.enabled,
      };

      const provider = ProviderFactory.createProvider(testConfig);
      const models = await provider.getModels();

      new Notice(`连接成功！发现 ${models.length} 个可用模型`, 3000);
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

  private showAddModelModal(): void {
    const modal = createModelManagerModal(this.app, this.plugin, this.provider);
    modal.open();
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

    try {
      // 准备更新数据
      const updates: Partial<ProviderConfig> = {
        name: this.providerName,
        baseUrl: this.baseUrl,
        enabled: this.enabled,
        models: this.provider.models,
        updatedAt: Date.now(),
      };

      // 如果提供了新的API密钥，则更新
      if (this.apiKey) {
        updates.apiKey = this.apiKey;
      }

      // 更新提供商
      await this.plugin.getConfigurationManager().updateProvider(this.provider.id, updates);

      new Notice('服务商更新成功！', 2000);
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

  onClose(): void {
    const { contentEl } = this;
    contentEl.empty();
  }
}

export const createEditProviderModal = (app: App, plugin: FlowAIPlugin, provider: ProviderConfig): EditProviderModal => {
  return new EditProviderModal(app, plugin, provider);
};
