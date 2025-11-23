import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import type FlowAIPlugin from '@/main';
import type { FlowAIPluginSettings, ProviderConfig } from '@/types';
import { eventBus } from '@/core/EventBus';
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

    // Listen for settings changes to refresh the display
    eventBus.on('settings-changed', () => {
      this.refresh();
    });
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
    containerEl.createEl('h3', { text: '基础设置' });

    // Plugin version info
    new Setting(containerEl)
      .setName('插件版本')
      .setDesc(`FlowAI v${this.settings.version}`)
      .setDisabled(true);

    // Trigger symbol setting
    new Setting(containerEl)
      .setName('触发符号')
      .setDesc('用于激活 FlowAI 的符号')
      .addText(text => text
        .setPlaceholder('@')
        .setValue(this.settings.trigger.defaultSymbol)
        .onChange(async (value) => {
          this.settings.trigger.defaultSymbol = (value || '@') as '@';
          await this.plugin.saveSettings();
        }));

    // Custom hotkey setting
    new Setting(containerEl)
      .setName('自定义快捷键')
      .setDesc('激活 FlowAI 的快捷键')
      .addText(text => text
        .setPlaceholder('Mod+Shift+A')
        .setValue(this.settings.trigger.customHotkey)
        .onChange(async (value) => {
          this.settings.trigger.customHotkey = value;
          await this.plugin.saveSettings();
        }));

    // Context menu setting
    new Setting(containerEl)
      .setName('启用右键菜单')
      .setDesc('在编辑器右键菜单中显示 FlowAI 选项')
      .addToggle(toggle => toggle
        .setValue(this.settings.trigger.contextMenuEnabled)
        .onChange(async (value) => {
          this.settings.trigger.contextMenuEnabled = value;
          await this.plugin.saveSettings();
        }));

    // Debounce time setting
    new Setting(containerEl)
      .setName('触发延迟')
      .setDesc('符号检测的延迟时间（毫秒）')
      .addSlider(slider => slider
        .setLimits(100, 1000, 50)
        .setValue(this.settings.trigger.debounceTime)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.trigger.debounceTime = value;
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
    const configManager = this.plugin.getConfigurationManager();
    const providerContainer = containerEl.createDiv('flowai-provider-setting');
    providerContainer.style.border = '1px solid var(--background-modifier-border)';
    providerContainer.style.borderRadius = '8px';
    providerContainer.style.padding = '16px';
    providerContainer.style.marginBottom = '12px';

    new Setting(providerContainer)
      .setName(`提供商: ${provider.name}`)
      .setDesc(`类型: ${provider.type}${provider.isCustom ? ' (自定义)' : ' (预设)'}, ID: ${provider.id}`)
      .addToggle(toggle => toggle
        .setValue(provider.enabled)
        .setTooltip('启用/禁用此提供商')
        .onChange(async (value) => {
          await configManager.updateProvider(provider.id, { enabled: value });
          this.refresh();
        }));

    new Setting(providerContainer)
      .setName('API 密钥')
      .setDesc('此提供商的 API 密钥')
      .addText(text => text
        .setPlaceholder('输入 API 密钥')
        .setValue('')
        .onChange(async (value) => {
          const trimmed = value.trim();
          if (!trimmed) {
            return;
          }
          await configManager.updateProvider(provider.id, { apiKey: trimmed });
          text.setValue('');
          new Notice('API 密钥已更新', 2000);
        }));

    new Setting(providerContainer)
      .setName('基础 URL')
      .setDesc('API 基础地址（可选）')
      .addText(text => text
        .setPlaceholder('https://api.example.com/v1')
        .setValue(provider.baseUrl)
        .onChange(async (value) => {
          await configManager.updateProvider(provider.id, { baseUrl: value });
        }));

    // Test connection button
    new Setting(providerContainer)
      .addButton(button => button
        .setButtonText('测试连接')
        .onClick(async () => {
          button.setButtonText('测试中...');
          button.setDisabled(true);

          try {
            const providerManager = this.plugin.getProviderManager();
            const providerInstance = providerManager.getProvider(provider.id);
            if (providerInstance) {
              const result = await providerInstance.testConnection();
              if (result) {
                new Notice('连接成功！', 2000);
              } else {
                new Notice('连接失败！', 2000);
              }
            } else {
              new Notice('提供商实例未找到', 2000);
            }
          } catch (error) {
            new Notice(`连接错误: ${(error as Error).message}`, 5000);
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
              await configManager.removeProvider(provider.id);
              new Notice('提供商删除成功', 2000);
              this.display();
            } catch (error) {
              new Notice(`删除提供商错误: ${(error as Error).message}`, 5000);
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
          if (assignment.providerId && assignment.modelId) {
            dropdown.setValue(`${assignment.providerId}:${assignment.modelId}`);
          }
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
    containerEl.createEl('h3', { text: '模式设置' });

    // Continue mode settings
    containerEl.createEl('h4', { text: '文本续写模式' });

    new Setting(containerEl)
      .setName('上下文长度')
      .setDesc('续写时考虑的上下文字符数量')
      .addSlider(slider => slider
        .setLimits(100, 2000, 100)
        .setValue(this.settings.modes.continue.contextLength)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.modes.continue.contextLength = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('输出模式')
      .setDesc('AI 响应的显示方式')
      .addDropdown(dropdown => dropdown
        .addOption('stream', '流式输出')
        .addOption('complete', '完整输出')
        .setValue(this.settings.modes.continue.outputMode)
        .onChange(async (value) => {
          this.settings.modes.continue.outputMode = value as 'stream' | 'complete';
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('自动格式化')
      .setDesc('自动格式化 AI 生成的文本')
      .addToggle(toggle => toggle
        .setValue(this.settings.modes.continue.autoFormat)
        .onChange(async (value) => {
          this.settings.modes.continue.autoFormat = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('完整段落续写')
      .setDesc('自动完成当前段落的续写')
      .addToggle(toggle => toggle
        .setValue(this.settings.modes.continue.completeParagraph)
        .onChange(async (value) => {
          this.settings.modes.continue.completeParagraph = value;
          await this.plugin.saveSettings();
        }));

    // Rewrite mode settings
    containerEl.createEl('h4', { text: '文本改写模式' });

    new Setting(containerEl)
      .setName('最大输出长度')
      .setDesc('改写文本的最大长度（字符）')
      .addSlider(slider => slider
        .setLimits(100, 2000, 100)
        .setValue(this.settings.modes.rewrite.maxOutputLength)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.modes.rewrite.maxOutputLength = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('删除原文')
      .setDesc('改写时是否删除原文本')
      .addToggle(toggle => toggle
        .setValue(this.settings.modes.rewrite.strikethroughOriginal)
        .onChange(async (value) => {
          this.settings.modes.rewrite.strikethroughOriginal = value;
          await this.plugin.saveSettings();
        }));

    // Image generation settings
    containerEl.createEl('h4', { text: '图像生成模式' });

    new Setting(containerEl)
      .setName('默认图片数量')
      .setDesc('每次生成的图片数量')
      .addSlider(slider => slider
        .setLimits(1, 4, 1)
        .setValue(this.settings.modes.imageGen.defaultCount)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.modes.imageGen.defaultCount = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('图片保存路径')
      .setDesc('生成图片的保存位置')
      .addText(text => text
        .setPlaceholder('assets/flowai-images')
        .setValue(this.settings.modes.imageGen.savePath)
        .onChange(async (value) => {
          this.settings.modes.imageGen.savePath = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('添加图片说明')
      .setDesc('是否在图片下方添加说明文字')
      .addToggle(toggle => toggle
        .setValue(this.settings.modes.imageGen.addCaption)
        .onChange(async (value) => {
          this.settings.modes.imageGen.addCaption = value;
          await this.plugin.saveSettings();
        }));

    // Free chat settings
    containerEl.createEl('h4', { text: '自由对话模式' });

    new Setting(containerEl)
      .setName('输出到编辑器')
      .setDesc('是否将对话内容输出到编辑器')
      .addToggle(toggle => toggle
        .setValue(this.settings.modes.freeChat.outputToEditor)
        .onChange(async (value) => {
          this.settings.modes.freeChat.outputToEditor = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('启用笔记上下文')
      .setDesc('自由对话时是否包含笔记上下文')
      .addToggle(toggle => toggle
        .setValue(this.settings.modes.freeChat.enableNoteContext)
        .onChange(async (value) => {
          this.settings.modes.freeChat.enableNoteContext = value;
          await this.plugin.saveSettings();
        }));
  }

  private createUISettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: '界面设置' });

    new Setting(containerEl)
      .setName('对话框宽度')
      .setDesc('FlowAI 对话框的宽度（像素）')
      .addSlider(slider => slider
        .setLimits(300, 800, 50)
        .setValue(this.settings.ui.dialogWidth)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.ui.dialogWidth = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('对话框最大高度')
      .setDesc('FlowAI 对话框的最大高度（像素）')
      .addSlider(slider => slider
        .setLimits(200, 600, 50)
        .setValue(this.settings.ui.dialogMaxHeight)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.ui.dialogMaxHeight = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('对话框位置')
      .setDesc('对话框出现的位置')
      .addDropdown(dropdown => dropdown
        .addOption('cursor', '光标位置')
        .addOption('center', '屏幕中央')
        .setValue(this.settings.ui.dialogPosition)
        .onChange(async (value) => {
          this.settings.ui.dialogPosition = value as 'cursor' | 'center';
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('显示模式图标')
      .setDesc('在对话框中显示模式图标')
      .addToggle(toggle => toggle
        .setValue(this.settings.ui.showModeIcons)
        .onChange(async (value) => {
          this.settings.ui.showModeIcons = value;
          await this.plugin.saveSettings();
        }));
  }

  private createAdvancedSettings(containerEl: HTMLElement): void {
    containerEl.createEl('h3', { text: '高级设置' });

    // Context settings
    containerEl.createEl('h4', { text: '上下文设置' });

    new Setting(containerEl)
      .setName('笔记选择器')
      .setDesc('配置笔记选择器的行为')
      .addToggle(toggle => toggle
        .setValue(this.settings.context.notePicker.showPreview)
        .setTooltip('显示笔记预览')
        .onChange(async (value) => {
          this.settings.context.notePicker.showPreview = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('模糊搜索')
      .setDesc('在笔记选择器中启用模糊搜索')
      .addToggle(toggle => toggle
        .setValue(this.settings.context.notePicker.fuzzySearch)
        .onChange(async (value) => {
          this.settings.context.notePicker.fuzzySearch = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('文件夹选择器')
      .setDesc('配置文件夹知识库的行为')
      .addToggle(toggle => toggle
        .setValue(this.settings.context.folderPicker.enabled)
        .setTooltip('启用文件夹知识库')
        .onChange(async (value) => {
          this.settings.context.folderPicker.enabled = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('最大深度')
      .setDesc('文件夹知识库的最大扫描深度')
      .addSlider(slider => slider
        .setLimits(1, 10, 1)
        .setValue(this.settings.context.folderPicker.maxDepth)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.settings.context.folderPicker.maxDepth = value;
          await this.plugin.saveSettings();
        }));

    // Export settings button
    new Setting(containerEl)
      .setName('导出设置')
      .setDesc('将设置导出到文件')
      .addButton(button => button
        .setButtonText('导出')
        .onClick(() => {
          this.exportSettings();
        }));

    // Import settings button
    new Setting(containerEl)
      .setName('导入设置')
      .setDesc('从文件导入设置')
      .addButton(button => button
        .setButtonText('导入')
        .onClick(() => {
          this.importSettings();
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
        await this.plugin.updateSettings(settings);
        new Notice('设置导入成功', 2000);
        this.display(); // Refresh the settings display
      } catch (error) {
        new Notice(`导入设置错误: ${(error as Error).message}`, 5000);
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
