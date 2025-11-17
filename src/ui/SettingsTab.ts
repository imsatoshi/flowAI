import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import type FlowAIPlugin from '@/main';
import type { FlowAIPluginSettings, ProviderConfig, ModelConfig } from '@/types';
import { logger } from '@/utils/Logger';
import { createAddProviderModal } from './AddProviderModal';
import { createEditProviderModal } from './EditProviderModal';
import { createModelManagerModal } from './ModelManagerModal';

export class SettingsTab extends PluginSettingTab {
  private plugin: FlowAIPlugin;
  private settings: FlowAIPluginSettings;

  constructor(app: App, plugin: FlowAIPlugin) {
    super(app, plugin);
    this.plugin = plugin;
    this.settings = plugin.getSettings();
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'FlowAI 设置' });

    // Welcome message for first-time users
    if (this.settings.providers.length === 0) {
      const welcomeContainer = containerEl.createDiv('flowai-welcome');
      welcomeContainer.style.backgroundColor = 'var(--background-modifier-form-field)';
      welcomeContainer.style.borderRadius = '8px';
      welcomeContainer.style.padding = '16px';
      welcomeContainer.style.marginBottom = '20px';
      welcomeContainer.style.border = '1px solid var(--background-modifier-border)';

      welcomeContainer.createEl('h3', { text: '欢迎使用 FlowAI！🎉' });
      welcomeContainer.createEl('p', {
        text: 'FlowAI 是一个 AI 增强的笔记插件，将 AI 的强大功能直接集成到您的 Obsidian 工作流中。',
      });
      welcomeContainer.createEl('p', {
        text: '要开始使用，您需要配置至少一个 AI 服务提供商。点击下方的"添加提供商"按钮来设置您的第一个 AI 服务。',
      });

      const quickStart = welcomeContainer.createEl('div', { cls: 'flowai-quick-start' });
      quickStart.style.marginTop = '16px';

      const addProviderBtn = quickStart.createEl('button', {
        text: '🚀 添加您的第一个 AI 提供商',
        cls: 'mod-cta'
      });
      addProviderBtn.style.padding = '10px 20px';
      addProviderBtn.style.fontSize = '16px';
      addProviderBtn.addEventListener('click', () => this.showAddProviderModal());
    }

    this.createGeneralSettings(containerEl);
    this.createProviderSettings(containerEl);
    this.createBehaviorSettings(containerEl);
    this.createUISettings(containerEl);
    this.createAdvancedSettings(containerEl);
  }

  private createGeneralSettings(containerEl: HTMLElement): void {
    new Setting(containerEl)
      .setName('启用插件')
      .setDesc('启用或禁用 FlowAI 插件')
      .addToggle(toggle => toggle
        .setValue(this.settings.behavior.enableLogging)
        .onChange(async (value) => {
          this.settings.behavior.enableLogging = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('自动保存设置')
      .setDesc('更改设置时自动保存')
      .addToggle(toggle => toggle
        .setValue(this.settings.behavior.autoSave)
        .onChange(async (value) => {
          this.settings.behavior.autoSave = value;
          await this.plugin.saveSettings();
        }));
  }

  private createProviderSettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: 'AI 服务提供商' });

    // Debug info
    console.log('FlowAI 设置 - 提供商数量:', this.settings.providers.length);
    console.log('FlowAI 设置 - 提供商:', this.settings.providers);

    // Add provider button
    new Setting(containerEl)
      .setName('添加提供商')
      .setDesc('添加新的 AI 服务提供商')
      .addButton(button => button
        .setButtonText('添加提供商')
        .setCta()
        .onClick(() => {
          console.log('添加提供商按钮被点击');
          this.showAddProviderModal();
        }));

    // Provider list
    if (this.settings.providers.length === 0) {
      containerEl.createEl('p', {
        text: '还没有配置任何提供商。点击"添加提供商"开始使用。',
        cls: 'flowai-no-providers'
      });
    } else {
      this.settings.providers.forEach((provider, index) => {
        this.createProviderSetting(containerEl, provider, index);
      });
    }

    // Model assignments
    this.createModelAssignments(containerEl);
  }

  private createProviderSetting(containerEl: HTMLElement, provider: ProviderConfig, index: number): void {
    const providerContainer = containerEl.createDiv('flowai-provider-setting');
    providerContainer.style.border = '1px solid var(--background-modifier-border)';
    providerContainer.style.borderRadius = '8px';
    providerContainer.style.padding = '16px';
    providerContainer.style.marginBottom = '12px';

    new Setting(providerContainer)
      .setName(`提供商: ${provider.name}`)
      .setDesc(`类型: ${provider.type}`)
      .addToggle(toggle => toggle
        .setValue(provider.enabled)
        .setTooltip('启用/禁用此提供商')
        .onChange(async (value) => {
          this.settings.providers[index].enabled = value;
          await this.plugin.saveSettings();
        }));

    new Setting(providerContainer)
      .setName('API 密钥')
      .setDesc('此提供商的 API 密钥')
      .addText(text => text
        .setPlaceholder('输入 API 密钥')
        .setValue('••••••••')
        .onChange(async (value) => {
          if (value !== '••••••••') {
            this.settings.providers[index].apiKey = value;
            await this.plugin.saveSettings();
          }
        }));

    new Setting(providerContainer)
      .setName('基础 URL')
      .setDesc('API 基础地址（可选）')
      .addText(text => text
        .setPlaceholder('https://api.example.com/v1')
        .setValue(provider.baseUrl)
        .onChange(async (value) => {
          this.settings.providers[index].baseUrl = value;
          await this.plugin.saveSettings();
        }));

    // Test connection button
    new Setting(providerContainer)
      .addButton(button => button
        .setButtonText('测试连接')
        .onClick(async () => {
          button.setButtonText('测试中...');
          button.setDisabled(true);

          try {
            const result = await this.plugin.getConfigurationManager().testProvider(provider.id);
            if (result) {
              new Notice('连接成功！', 2000);
            } else {
              new Notice('连接失败！', 2000);
            }
          } catch (error) {
            new Notice(`连接错误: ${error.message}`, 5000);
          } finally {
            button.setButtonText('测试连接');
            button.setDisabled(false);
          }
        }));

    // Edit button
    new Setting(providerContainer)
      .addButton(button => button
        .setButtonText('编辑提供商')
        .onClick(() => {
          this.showEditProviderModal(provider);
        }));

    // Manage Models button
    new Setting(providerContainer)
      .addButton(button => button
        .setButtonText('管理模型')
        .onClick(() => {
          this.showModelManagerModal(provider);
        }));

    // Delete button
    new Setting(providerContainer)
      .addButton(button => button
        .setButtonText('删除提供商')
        .setWarning()
        .onClick(async () => {
          if (confirm(`确定要删除提供商 "${provider.name}" 吗？`)) {
            try {
              await this.plugin.getConfigurationManager().removeProvider(provider.id);
              new Notice('提供商删除成功', 2000);
              this.display(); // Refresh the settings display
            } catch (error) {
              new Notice(`删除提供商错误: ${error.message}`, 5000);
            }
          }
        }));
  }

  private createModelAssignments(containerEl: HTMLElement): void {
    containerEl.createEl('h4', { text: '模型分配' });

    const assignments = [
      { key: 'text', label: '文本生成', description: '用于文本续写和改写' },
      { key: 'image', label: '图像生成', description: '用于生成图片' },
      { key: 'vision', label: '图像识别', description: '用于分析图片' },
    ];

    assignments.forEach(({ key, label, description }) => {
      const assignment = this.settings.modelAssignment[key as keyof typeof this.settings.modelAssignment];
      const provider = this.settings.providers.find(p => p.id === assignment.providerId);
      const model = provider?.models.find(m => m.id === assignment.modelId);

      new Setting(containerEl)
        .setName(label)
        .setDesc(description)
        .addDropdown(dropdown => {
          const options: Record<string, string> = {};

          this.settings.providers.forEach(provider => {
            if (provider.enabled) {
              provider.models.forEach(model => {
                options[`${provider.id}:${model.id}`] = `${provider.name} - ${model.name}`;
              });
            }
          });

          dropdown.addOptions(options);
          dropdown.setValue(`${assignment.providerId}:${assignment.modelId}`);
          dropdown.onChange(async (value) => {
            const [providerId, modelId] = value.split(':');
            this.settings.modelAssignment[key as keyof typeof this.settings.modelAssignment] = {
              providerId,
              modelId,
            };
            await this.plugin.saveSettings();
          });
        });
    });
  }

  private createBehaviorSettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: '行为设置' });

    new Setting(containerEl)
      .setName('流式输出行为')
      .setDesc('AI 响应的显示方式')
      .addDropdown(dropdown => dropdown
        .addOption('typewriter', '打字机效果（逐字符）')
        .addOption('chunk', '分段显示（逐词）')
        .setValue(this.settings.behavior.streamingBehavior)
        .onChange(async (value) => {
          this.settings.behavior.streamingBehavior = value as 'typewriter' | 'chunk';
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('打字机速度')
      .setDesc('字符之间的延迟时间（毫秒）')
      .addSlider(slider => slider
        .setLimits(10, 200, 10)
        .setValue(this.settings.behavior.typewriterSpeed)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.behavior.typewriterSpeed = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('上下文窗口')
      .setDesc('作为上下文包含的字符数量')
      .addSlider(slider => slider
        .setLimits(100, 10000, 100)
        .setValue(this.settings.behavior.contextWindow)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.behavior.contextWindow = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Auto-format Output')
      .setDesc('Automatically format AI-generated text')
      .addToggle(toggle => toggle
        .setValue(this.settings.behavior.autoFormat)
        .onChange(async (value) => {
          this.settings.behavior.autoFormat = value;
          await this.plugin.saveSettings();
        }));
  }

  private createUISettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: 'UI Settings' });

    new Setting(containerEl)
      .setName('Dialog Width')
      .setDesc('Width of the FlowAI dialog in pixels')
      .addSlider(slider => slider
        .setLimits(300, 800, 50)
        .setValue(this.settings.ui.dialogWidth)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.ui.dialogWidth = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Dialog Animation')
      .setDesc('Animation style for the dialog')
      .addDropdown(dropdown => dropdown
        .addOption('fade', 'Fade')
        .addOption('slide', 'Slide')
        .addOption('none', 'None')
        .setValue(this.settings.ui.animation)
        .onChange(async (value) => {
          this.settings.ui.animation = value as 'fade' | 'slide' | 'none';
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Show Preview')
      .setDesc('Show preview of AI responses')
      .addToggle(toggle => toggle
        .setValue(this.settings.ui.showPreview)
        .onChange(async (value) => {
          this.settings.ui.showPreview = value;
          await this.plugin.saveSettings();
        }));
  }

  private createAdvancedSettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: 'Advanced Settings' });

    new Setting(containerEl)
      .setName('Enable Logging')
      .setDesc('Enable debug logging (requires restart)')
      .addToggle(toggle => toggle
        .setValue(this.settings.behavior.enableLogging)
        .onChange(async (value) => {
          this.settings.behavior.enableLogging = value;
          await this.plugin.saveSettings();
        }));

    // Export settings button
    new Setting(containerEl)
      .setName('Export Settings')
      .setDesc('Export settings to a file')
      .addButton(button => button
        .setButtonText('Export')
        .onClick(() => {
          this.exportSettings();
        }));

    // Import settings button
    new Setting(containerEl)
      .setName('Import Settings')
      .setDesc('Import settings from a file')
      .addButton(button => button
        .setButtonText('Import')
        .onClick(() => {
          this.importSettings();
        }));

    // Reset to defaults button
    new Setting(containerEl)
      .setName('Reset to Defaults')
      .setDesc('Reset all settings to default values')
      .addButton(button => button
        .setButtonText('Reset')
        .setWarning()
        .onClick(async () => {
          if (confirm('Are you sure you want to reset all settings to defaults?')) {
            await this.plugin.getConfigurationManager().resetToDefaults();
            new Notice('Settings reset to defaults', 2000);
            this.display(); // Refresh the settings display
          }
        }));
  }

  private showAddProviderModal(): void {
    try {
      console.log('Opening Add Provider Modal');
      const modal = createAddProviderModal(this.app, this.plugin);
      modal.open();
    } catch (error) {
      console.error('Error opening Add Provider Modal:', error);
      new Notice(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`, 5000);
    }
  }

  private showEditProviderModal(provider: ProviderConfig): void {
    const modal = createEditProviderModal(this.app, this.plugin, provider);
    modal.open();
  }

  private exportSettings(): void {
    const settings = this.plugin.getSettings();
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flowai-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    new Notice('Settings exported successfully', 2000);
  }

  private importSettings(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const settings = JSON.parse(text);
        await this.plugin.getConfigurationManager().updateSettings(settings);
        new Notice('Settings imported successfully', 2000);
        this.display(); // Refresh the settings display
      } catch (error) {
        new Notice(`Error importing settings: ${error.message}`, 5000);
      }
    };
    input.click();
  }

  refresh(): void {
    this.settings = this.plugin.getSettings();
    this.display();
  }

  private showModelManagerModal(provider: ProviderConfig): void {
    try {
      console.log('Opening Model Manager Modal for provider:', provider.name);
      const modal = createModelManagerModal(this.app, this.plugin, provider);
      modal.open();
    } catch (error) {
      console.error('Error opening Model Manager Modal:', error);
      new Notice(`Error: ${error instanceof Error ? error.message : 'Unknown error'}`, 5000);
    }
  }
}