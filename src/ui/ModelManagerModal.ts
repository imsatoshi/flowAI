import { App, Modal, Setting, Notice } from 'obsidian';
import type { ProviderConfig, ModelConfig } from '@/types';
import type FlowAIPlugin from '@/main';

export class ModelManagerModal extends Modal {
  private plugin: FlowAIPlugin;
  private provider: ProviderConfig;
  private models: ModelConfig[];

  constructor(app: App, plugin: FlowAIPlugin, provider: ProviderConfig) {
    super(app);
    this.plugin = plugin;
    this.provider = provider;
    this.models = [...provider.models]; // Create a copy for editing
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('flowai-model-manager-modal');

    this.titleEl.setText(`管理模型 - ${this.provider.name}`);

    // Provider info
    contentEl.createEl('h3', { text: `服务商: ${this.provider.name} (${this.provider.type})` });

    // Models list
    this.createModelsList(contentEl);

    // Add model section
    this.createAddModelSection(contentEl);

    // Action buttons
    this.createActionButtons(contentEl);
  }

  private createModelsList(containerEl: HTMLElement): void {
    containerEl.createEl('h4', { text: '现有模型' });

    if (this.models.length === 0) {
      containerEl.createEl('p', {
        text: '当前没有配置任何模型',
        cls: 'flowai-empty-message'
      });
      return;
    }

    this.models.forEach((model, index) => {
      const modelContainer = containerEl.createDiv('flowai-model-item');
      modelContainer.style.border = '1px solid var(--background-modifier-border)';
      modelContainer.style.borderRadius = '8px';
      modelContainer.style.padding = '16px';
      modelContainer.style.marginBottom = '12px';

      // Model header
      new Setting(modelContainer)
        .setName(`模型: ${model.name}`)
        .setDesc(`ID: ${model.id}`)
        .addButton(button => button
          .setButtonText('删除')
          .setWarning()
          .onClick(() => {
            this.removeModel(index);
          }));

      // Model details
      new Setting(modelContainer)
        .setName('模型名称')
        .addText(text => text
          .setPlaceholder('模型显示名称')
          .setValue(model.name)
          .onChange(value => {
            this.models[index].name = value.trim();
          }));

      new Setting(modelContainer)
        .setName('模型ID')
        .addText(text => text
          .setPlaceholder('模型唯一标识符')
          .setValue(model.id)
          .onChange(value => {
            this.models[index].id = value.trim();
          }));

      new Setting(modelContainer)
        .setName('模型类型')
        .addDropdown(dropdown => dropdown
          .addOption('text', '文本生成')
          .addOption('image', '图像生成')
          .addOption('vision', '图像识别')
          .setValue(model.type)
          .onChange(value => {
            this.models[index].type = value as 'text' | 'image' | 'vision';
          }));

      new Setting(modelContainer)
        .setName('上下文长度')
        .addText(text => text
          .setPlaceholder('8000')
          .setValue(model.contextLength.toString())
          .onChange(value => {
            const num = parseInt(value);
            if (!isNaN(num) && num > 0) {
              this.models[index].contextLength = num;
            }
          }));

      new Setting(modelContainer)
        .setName('最大令牌数')
        .addText(text => text
          .setPlaceholder('2000')
          .setValue(model.maxTokens.toString())
          .onChange(value => {
            const num = parseInt(value);
            if (!isNaN(num) && num > 0) {
              this.models[index].maxTokens = num;
            }
          }));

      new Setting(modelContainer)
        .setName('功能特性')
        .addToggle(toggle => toggle
          .setValue(model.supportsImages)
          .setTooltip('支持图像处理')
          .onChange(value => {
            this.models[index].supportsImages = value;
          }))
        .addToggle(toggle => toggle
          .setValue(model.supportsStreaming)
          .setTooltip('支持流式输出')
          .onChange(value => {
            this.models[index].supportsStreaming = value;
          }));

      new Setting(modelContainer)
        .setName('描述')
        .addTextArea(text => text
          .setPlaceholder('模型的描述信息')
          .setValue(model.description || '')
          .onChange(value => {
            this.models[index].description = value.trim();
          }));
    });
  }

  private createAddModelSection(containerEl: HTMLElement): void {
    containerEl.createEl('h4', { text: '添加新模型' });

    const addModelContainer = containerEl.createDiv('flowai-add-model-section');
    addModelContainer.style.border = '2px dashed var(--background-modifier-border)';
    addModelContainer.style.borderRadius = '8px';
    addModelContainer.style.padding = '16px';
    addModelContainer.style.marginTop = '16px';

    let newModelName = '';
    let newModelId = '';
    let newModelType: 'text' | 'image' | 'vision' = 'text';

    new Setting(addModelContainer)
      .setName('模型名称')
      .addText(text => text
        .setPlaceholder('例如：GPT-4 Turbo')
        .onChange(value => {
          newModelName = value.trim();
        }));

    new Setting(addModelContainer)
      .setName('模型ID')
      .addText(text => text
        .setPlaceholder('例如：gpt-4-turbo')
        .onChange(value => {
          newModelId = value.trim();
        }));

    new Setting(addModelContainer)
      .setName('模型类型')
      .addDropdown(dropdown => dropdown
        .addOption('text', '文本生成')
        .addOption('image', '图像生成')
        .addOption('vision', '图像识别')
        .setValue('text')
        .onChange(value => {
          newModelType = value as 'text' | 'image' | 'vision';
        }));

    new Setting(addModelContainer)
      .addButton(button => button
        .setButtonText('添加模型')
        .setCta()
        .onClick(() => {
          if (newModelName && newModelId) {
            this.addModel({
              id: newModelId,
              name: newModelName,
              type: newModelType,
              contextLength: 8000,
              supportsImages: newModelType === 'vision',
              supportsStreaming: true,
              maxTokens: 2000,
              description: `${newModelName} 模型`
            });
            // Clear inputs
            const inputs = addModelContainer.querySelectorAll('input, textarea');
            inputs.forEach(input => {
              (input as HTMLInputElement).value = '';
            });
            newModelName = '';
            newModelId = '';
          } else {
            new Notice('请填写模型名称和ID', 3000);
          }
        }));
  }

  private createActionButtons(containerEl: HTMLElement): void {
    const buttonContainer = containerEl.createDiv('flowai-modal-buttons');
    buttonContainer.style.marginTop = '24px';
    buttonContainer.style.display = 'flex';
    buttonContainer.style.gap = '12px';
    buttonContainer.style.justifyContent = 'flex-end';

    // Cancel button
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('取消')
        .onClick(() => {
          this.close();
        }));

    // Save button
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('保存')
        .setCta()
        .onClick(async () => {
          await this.saveModels();
        }));
  }

  private addModel(model: ModelConfig): void {
    // Check if model ID already exists
    if (this.models.some(m => m.id === model.id)) {
      new Notice(`模型ID "${model.id}" 已存在`, 3000);
      return;
    }

    this.models.push(model);
    this.refreshDisplay();
  }

  private removeModel(index: number): void {
    if (confirm('确定要删除这个模型吗？')) {
      this.models.splice(index, 1);
      this.refreshDisplay();
    }
  }

  private refreshDisplay(): void {
    // Clear and redraw the models section
    const contentEl = this.contentEl;
    const modelsSection = contentEl.querySelector('.flowai-model-manager-modal');
    if (modelsSection) {
      modelsSection.empty();
      this.onOpen(); // Redraw everything
    }
  }

  private async saveModels(): Promise<void> {
    try {
      // Validate models
      const errors: string[] = [];

      this.models.forEach((model, index) => {
        if (!model.id.trim()) {
          errors.push(`模型 ${index + 1}: ID不能为空`);
        }
        if (!model.name.trim()) {
          errors.push(`模型 ${index + 1}: 名称不能为空`);
        }
        if (model.contextLength <= 0) {
          errors.push(`模型 ${index + 1}: 上下文长度必须大于0`);
        }
        if (model.maxTokens <= 0) {
          errors.push(`模型 ${index + 1}: 最大令牌数必须大于0`);
        }
      });

      // Check for duplicate IDs
      const ids = new Set<string>();
      this.models.forEach(model => {
        if (ids.has(model.id)) {
          errors.push(`重复的模型ID: ${model.id}`);
        }
        ids.add(model.id);
      });

      if (errors.length > 0) {
        new Notice(`保存失败: ${errors.join(', ')}`, 5000);
        return;
      }

      // Save the updated models
      await this.plugin.getConfigurationManager().updateProvider(this.provider.id, {
        models: this.models,
        updatedAt: Date.now(),
      });

      new Notice('模型配置已保存！', 2000);
      this.close();

      // Refresh settings tab
      const settingsTab = this.plugin.getSettingsTab();
      if (settingsTab) {
        settingsTab.refresh();
      }
    } catch (error) {
      console.error('保存模型失败:', error);
      new Notice(`保存失败: ${error instanceof Error ? error.message : '未知错误'}`, 5000);
    }
  }

  onClose(): void {
    const { contentEl } = this;
    contentEl.empty();
  }
}

export const createModelManagerModal = (app: App, plugin: FlowAIPlugin, provider: ProviderConfig): ModelManagerModal => {
  return new ModelManagerModal(app, plugin, provider);
};