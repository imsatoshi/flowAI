import type { App, TFile, TFolder } from 'obsidian';
import { Modal, Notice } from 'obsidian';
import type { FlowAIPluginSettings, DialogContext, DialogMode, DialogSubmitData } from '@/types';
import { DialogMode as DialogModeEnum, MODE_INDICATORS } from '@/types';
import { logger } from '@/utils/Logger';
import { eventBus } from './EventBus';
import { createNotePickerModal } from '@/ui/NotePickerModal';
import { createFolderPickerModal } from '@/ui/FolderPickerModal';

// FlowAI 2.0 Dialog Component
export class FlowAIDialog extends Modal {
  private currentMode: DialogMode;
  private modeButtons: Map<DialogMode, HTMLElement>;
  private inputTextarea!: HTMLTextAreaElement;
  private submitButton!: HTMLButtonElement;
  private cancelButton!: HTMLButtonElement;
  private providerSelect!: HTMLSelectElement;
  private modelSelect!: HTMLSelectElement;
  private contextTags!: HTMLElement;
  private selectedFiles: TFile[] = [];
  private selectedFolder: TFolder | undefined;
  public images: File[] = [];
  private context: DialogContext;
  private freeChatHistoryEl?: HTMLElement;
  private freeChatListener?: (payload: { prompt: string; response: string }) => void;
  private pendingFreeChatPrompts: string[] = [];
  private freeChatEntries: { role: 'user' | 'assistant'; text: string }[] = [];

  constructor(
    app: App,
    context: DialogContext,
    private settings: FlowAIPluginSettings
  ) {
    super(app);
    this.currentMode = context.mode;
    this.modeButtons = new Map();
    this.context = context;
  }

  override onOpen(): void {
    logger.info('Opening FlowAI dialog', this.context);

    this.modalEl.addClass('flowai-dialog');
    this.titleEl.setText('FlowAI');

    this.renderContent();
    this.setupEventListeners();

    // Focus input
    setTimeout(() => {
      this.inputTextarea.focus();
    }, 50);
  }

  override onClose(): void {
    logger.info('Closing FlowAI dialog');
    this.contentEl.empty();
    if (this.freeChatListener) {
      eventBus.off('free-chat-response', this.freeChatListener);
      this.freeChatListener = undefined;
    }
    this.pendingFreeChatPrompts = [];
    this.freeChatEntries = [];
    this.freeChatEntries = [];
    this.freeChatHistoryEl = undefined;
    this.images = [];
    this.selectedFiles = [];
    this.selectedFolder = undefined;
  }

  private renderContent(): void {
    const { contentEl } = this;
    contentEl.empty();

    // 1. Mode selection buttons
    this.renderModeButtons(contentEl);

    // 2. Toolbar with context options
    this.renderToolbar(contentEl);

    // 3. Context tags display
    this.renderContextTags(contentEl);

    // 3.5 Free chat history
    this.renderFreeChatHistory(contentEl);

    // 4. Input area
    this.renderInputArea(contentEl);

    // 5. Model selection
    this.renderModelSelector(contentEl);

    // 6. Action buttons
    this.renderActionButtons(contentEl);

    // Set initial mode
    this.switchMode(this.currentMode);
  }

  private renderModeButtons(container: HTMLElement): void {
    const buttonContainer = container.createDiv('flowai-mode-buttons');

    Object.values(MODE_INDICATORS).forEach(indicator => {
      const button = buttonContainer.createEl('button', {
        cls: 'flowai-mode-btn',
        attr: { 'data-mode': indicator.mode }
      });

      button.createSpan({ cls: 'flowai-mode-icon', text: indicator.icon });
      button.createSpan({ cls: 'flowai-mode-label', text: indicator.label });

      button.addEventListener('click', () => {
        this.switchMode(indicator.mode);
      });

      this.modeButtons.set(indicator.mode, button);
    });
  }

  private renderToolbar(container: HTMLElement): void {
    const toolbar = container.createDiv('flowai-toolbar');

    // Image upload button
    const imageBtn = toolbar.createEl('button', {
      cls: 'flowai-toolbar-btn',
      attr: { 'aria-label': '上传图片' }
    });
    imageBtn.createSpan({ text: '📎' });
    imageBtn.addEventListener('click', () => this.handleImageUpload());

    // Note picker button
    const noteBtn = toolbar.createEl('button', {
      cls: 'flowai-toolbar-btn',
      attr: { 'aria-label': '选择笔记' }
    });
    noteBtn.createSpan({ text: '📄' });
    noteBtn.addEventListener('click', () => this.handleNotePicker());

    // Folder picker button
    const folderBtn = toolbar.createEl('button', {
      cls: 'flowai-toolbar-btn',
      attr: { 'aria-label': '选择文件夹' }
    });
    folderBtn.createSpan({ text: '📁' });
    folderBtn.addEventListener('click', () => this.handleFolderPicker());
  }

  private renderContextTags(container: HTMLElement): void {
    this.contextTags = container.createDiv('flowai-context-tags');
    this.updateContextTags();
  }

  private renderInputArea(container: HTMLElement): void {
    const inputContainer = container.createDiv('flowai-input-container');

    this.inputTextarea = inputContainer.createEl('textarea', {
      cls: 'flowai-textarea',
      attr: {
        placeholder: this.getPlaceholder(),
        rows: '4',
        spellcheck: 'false'
      }
    });

    // Auto-resize functionality
    this.inputTextarea.addEventListener('input', () => {
      this.autoResizeTextarea();
    });

    // Handle @ symbol for note picker in free chat mode
    this.inputTextarea.addEventListener('input', (event) => {
      const target = event.target as HTMLTextAreaElement;
      const value = target.value;
      if (value.includes('@') && this.currentMode === DialogModeEnum.FREE_CHAT) {
        this.handleNotePickerTrigger();
      }
    });
  }

  private renderModelSelector(container: HTMLElement): void {
    const selectorContainer = container.createDiv('flowai-model-selector');

    // Provider selection
    const providerGroup = selectorContainer.createDiv('flowai-selector-group');
    providerGroup.createSpan({ cls: 'flowai-selector-label', text: '提供商: ' });

    this.providerSelect = providerGroup.createEl('select', { cls: 'flowai-select' });
    this.populateProviders();

    // Model selection
    const modelGroup = selectorContainer.createDiv('flowai-selector-group');
    modelGroup.createSpan({ cls: 'flowai-selector-label', text: '模型: ' });

    this.modelSelect = modelGroup.createEl('select', { cls: 'flowai-select' });
    this.populateModels();

    // Update models when provider changes
    this.providerSelect.addEventListener('change', () => {
      this.populateModels();
    });
  }

  private renderActionButtons(container: HTMLElement): void {
    const buttonContainer = container.createDiv('flowai-action-buttons');

    this.cancelButton = buttonContainer.createEl('button', {
      cls: 'flowai-btn flowai-btn-secondary',
      text: '取消'
    });

    // Add quick action button for continue mode
    if (this.currentMode === DialogModeEnum.CONTINUE) {
      const quickContinueBtn = buttonContainer.createEl('button', {
        cls: 'flowai-btn flowai-btn-cta',
        text: '✨ 一键续写'
      });

      quickContinueBtn.addEventListener('click', () => {
        // Auto-submit with empty prompt for quick continue
        this.inputTextarea.value = '';
        this.submit();
      });
    }

    const submitLabel = this.currentMode === DialogModeEnum.FREE_CHAT ? '发送' : '提交';
    this.submitButton = buttonContainer.createEl('button', {
      cls: 'flowai-btn flowai-btn-primary',
      text: submitLabel
    });
  }

  private setupEventListeners(): void {
    // Submit button
    this.submitButton.addEventListener('click', () => {
      this.submit();
    });

    // Cancel button
    this.cancelButton.addEventListener('click', () => {
      this.close();
    });

    // Keydown events
    this.inputTextarea.addEventListener('keydown', (event) => {
      this.handleKeydown(event);
    });

    // Modal close
    this.modalEl.addEventListener('click', (event) => {
      if (event.target === this.modalEl) {
        this.close();
      }
    });
  }

  private switchMode(mode: DialogMode): void {
    this.currentMode = mode;

    // Update button states
    this.modeButtons.forEach((button, buttonMode) => {
      if (buttonMode === mode) {
        button.addClass('active');
      } else {
        button.removeClass('active');
      }
    });

    // Update input placeholder
    this.inputTextarea.placeholder = this.getPlaceholder();

    // Update toolbar visibility
    this.updateToolbarVisibility();

    // Refresh free chat history panel when switching modes
    this.renderFreeChatHistory(this.contentEl);
  }

  private getPlaceholder(): string {
    switch (this.currentMode) {
      case DialogModeEnum.CONTINUE:
        return '输入续写指令（可选，直接回车使用默认提示词）...';
      case DialogModeEnum.REWRITE:
        return '输入改写要求（可选，直接回车使用默认提示词）...';
      case DialogModeEnum.IMAGE_GEN:
        return '描述你想要生成的图片...';
      case DialogModeEnum.FREE_CHAT:
        return '输入问题或指令...';
      case DialogModeEnum.VISION:
        return '上传图片并描述你想了解的内容（可选）...';
      default:
        return '输入提示词...';
    }
  }

  private updateToolbarVisibility(): void {
    // Show/hide toolbar buttons based on mode
    const toolbar = this.contentEl.querySelector('.flowai-toolbar') as HTMLElement;
    if (!toolbar) return;

    const buttons = toolbar.querySelectorAll('.flowai-toolbar-btn');
    buttons.forEach((button, index) => {
      // Show all buttons in free chat mode
      // Hide image button in rewrite mode
      // Hide folder button in image gen mode
      switch (this.currentMode) {
        case DialogModeEnum.REWRITE:
          (button as HTMLElement).style.display = index === 0 ? 'none' : 'block'; // Hide image button
          break;
        case DialogModeEnum.IMAGE_GEN:
          (button as HTMLElement).style.display = index === 2 ? 'none' : 'block'; // Hide folder button
          break;
        case DialogModeEnum.VISION:
          (button as HTMLElement).style.display = index === 0 ? 'block' : 'none';
          break;
        default:
          (button as HTMLElement).style.display = 'block';
      }
    });
  }

  private updateContextTags(): void {
    this.contextTags.empty();

    if (this.selectedFiles.length === 0 && !this.selectedFolder && this.images.length === 0) {
      this.contextTags.createSpan({ text: '未选择任何上下文' });
    }

    // Add note context tags
    this.selectedFiles.forEach(file => {
      const tag = this.contextTags.createDiv('flowai-context-tag');
      tag.setAttr('title', file.path);
      tag.createSpan({ text: `📄 ${file.basename}` });
      const removeBtn = tag.createEl('button', { cls: 'flowai-tag-remove', text: '×' });
      removeBtn.addEventListener('click', () => {
        this.selectedFiles = this.selectedFiles.filter(f => f !== file);
        this.updateContextTags();
      });
    });

    // Add folder context tag
    if (this.selectedFolder) {
      const tag = this.contextTags.createDiv('flowai-context-tag');
      tag.setAttr('title', this.selectedFolder.path);
      tag.createSpan({ text: `📁 ${this.selectedFolder.name}` });
      const removeBtn = tag.createEl('button', { cls: 'flowai-tag-remove', text: '×' });
      removeBtn.addEventListener('click', () => {
        this.selectedFolder = undefined;
        this.updateContextTags();
      });
    }

    // Add image context tags
    this.images.forEach((_image, index) => {
      const tag = this.contextTags.createDiv('flowai-context-tag');
      tag.setAttr('title', `图片 ${index + 1}`);
      tag.createSpan({ text: `🖼️ 图片 ${index + 1}` });
      const removeBtn = tag.createEl('button', { cls: 'flowai-tag-remove', text: '×' });
      removeBtn.addEventListener('click', () => {
        this.images = this.images.filter((_, i) => i !== index);
        this.updateContextTags();
      });
    });

    if (this.currentMode === DialogModeEnum.VISION) {
      const hint = this.contextTags.createDiv('flowai-vision-hint');
      const maxImages = this.settings.modes.vision?.maxImages ?? 1;
      if (this.images.length === 0) {
        hint.setText('请上传至少一张图片以开始识别。');
      } else {
        const count = Math.min(this.images.length, maxImages);
        hint.setText(`将分析前 ${count} 张图片（最多 ${maxImages} 张）。`);
      }
    }
  }

  private renderFreeChatHistory(container: HTMLElement): void {
    if (this.currentMode !== DialogModeEnum.FREE_CHAT) {
      if (this.freeChatHistoryEl) {
        this.freeChatHistoryEl.remove();
        this.freeChatHistoryEl = undefined;
      }
      if (this.freeChatListener) {
        eventBus.off('free-chat-response', this.freeChatListener);
        this.freeChatListener = undefined;
      }
      return;
    }

    if (!this.freeChatHistoryEl) {
      this.freeChatHistoryEl = container.createDiv('flowai-freechat-history');
    }

    this.renderFreeChatEntries();

    if (!this.freeChatListener) {
      this.freeChatListener = (payload) => {
        if (this.pendingFreeChatPrompts.length === 0) {
          return;
        }
        const expected = this.pendingFreeChatPrompts.shift();
        if (expected && expected.trim() !== payload.prompt.trim()) {
          this.pendingFreeChatPrompts.unshift(expected);
          return;
        }
        this.appendFreeChatHistoryEntry('assistant', payload.response);
      };
      eventBus.on('free-chat-response', this.freeChatListener);
    }
  }

  private renderFreeChatEntries(): void {
    if (!this.freeChatHistoryEl) return;
    this.freeChatHistoryEl.empty();

    if (this.freeChatEntries.length === 0) {
      this.freeChatHistoryEl.createDiv({ text: '尚无对话', cls: 'flowai-freechat-placeholder' });
      return;
    }

    this.freeChatEntries.forEach(entry => {
      const card = this.freeChatHistoryEl!.createDiv('flowai-freechat-entry');
      if (entry.role === 'assistant') {
        card.addClass('flowai-freechat-entry--assistant');
      }
      card.createDiv({
        text: entry.role === 'user' ? '我' : 'FlowAI',
        cls: 'flowai-freechat-entry__role'
      });
      card.createDiv({ text: entry.text, cls: 'flowai-freechat-entry__text' });
    });

    this.freeChatHistoryEl.scrollTop = this.freeChatHistoryEl.scrollHeight;
  }

  private appendFreeChatHistoryEntry(role: 'user' | 'assistant', text: string): void {
    const maxEntries = Math.max(1, this.settings.modes.freeChat.maxHistoryLength) * 2;
    this.freeChatEntries.push({ role, text });
    if (this.freeChatEntries.length > maxEntries) {
      this.freeChatEntries.splice(0, this.freeChatEntries.length - maxEntries);
    }
    this.renderFreeChatEntries();
  }

  private autoResizeTextarea(): void {
    (this.inputTextarea as HTMLElement).style.height = 'auto';
    const newHeight = Math.min(this.inputTextarea.scrollHeight, 300);
    (this.inputTextarea as HTMLElement).style.height = newHeight + 'px';
  }

  private handleKeydown(event: KeyboardEvent): void {
    // Ctrl/Cmd + Enter to submit
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      this.submit();
    }

    // Escape to close
    if (event.key === 'Escape') {
      this.close();
    }

    // @ symbol in free chat mode
    if (event.key === '@' && this.currentMode === DialogModeEnum.FREE_CHAT) {
      event.preventDefault();
      this.handleNotePickerTrigger();
    }
  }

  private handleNotePickerTrigger(): void {
    // Simple implementation - in real code would show note picker modal
    this.handleNotePicker();
  }

  private handleImageUpload(): void {
    // Create file input
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;

    input.onchange = (event) => {
      const files = Array.from((event.target as HTMLInputElement).files || []);
      if (files.length === 0) return;

      if (this.currentMode === DialogModeEnum.VISION) {
        const maxImages = this.settings.modes.vision?.maxImages ?? 1;
        const available = maxImages - this.images.length;
        if (available <= 0) {
          new Notice(`最多上传 ${maxImages} 张图片用于识别`, 2000);
          return;
        }
        const accepted = files.slice(0, available);
        this.images.push(...accepted);
        if (accepted.length < files.length) {
          new Notice(`已达到最大图片数量（${maxImages}）`, 2000);
        }
      } else {
        this.images.push(...files);
      }
      this.updateContextTags();
    };

    input.click();
  }

  private handleNotePicker(): void {
    const modal = createNotePickerModal(this.app, {
      config: this.settings.context.notePicker,
      initialSelection: this.selectedFiles,
      activeFolder: this.app.workspace.getActiveFile()?.parent?.path,
      onConfirm: (files) => {
        const uniqueFiles: Record<string, TFile> = {};
        files.forEach(file => {
          uniqueFiles[file.path] = file;
        });
        this.selectedFiles = Object.values(uniqueFiles).slice(0, this.settings.context.notePicker.maxSelections);
        this.updateContextTags();
      }
    });
    modal.open();
  }

  private handleFolderPicker(): void {
    const modal = createFolderPickerModal(this.app, {
      config: this.settings.context.folderPicker,
      initialFolder: this.selectedFolder,
      onConfirm: (folder) => {
        this.selectedFolder = folder;
        this.updateContextTags();
      }
    });
    modal.open();
  }

  private populateProviders(): void {
    this.providerSelect.empty();

    const providers = this.settings.providers.filter(p => p.enabled);

    // CRITICAL FIX: 添加调试信息以查看提供商配置
    logger.info('Populating providers - 严格调试模式', {
      totalProviders: this.settings.providers.length,
      enabledProviders: providers.length,
      enabledProviderIds: providers.map(p => ({ id: p.id, name: p.name, type: p.type })),
      currentProviderId: this.getCurrentProviderId()
    });

    providers.forEach(provider => {
      // CRITICAL FIX: 显示提供商名称和类型，避免用户混淆
      const displayText = provider.type === 'kimi'
        ? `${provider.name} (Kimi)`
        : provider.type === 'doubao'
        ? `${provider.name} (豆包)`
        : provider.type === 'gemini'
        ? `${provider.name} (Gemini)`
        : provider.type === 'qwen'
        ? `${provider.name} (Qwen)`
        : provider.isCustom
        ? `${provider.name} (${provider.type})`
        : provider.name;

      const option = this.providerSelect.createEl('option', {
        value: provider.id,
        text: displayText
      });

      if (provider.id === this.getCurrentProviderId()) {
        option.selected = true;
        logger.info('Selected provider - 严格调试模式', {
          selectedProviderId: provider.id,
          selectedProviderName: provider.name,
          selectedProviderType: provider.type
        });
      }
    });

    // 如果没有提供商被选中，但有可用的提供商，选择第一个
    if (this.providerSelect.value === '' && providers.length > 0) {
      this.providerSelect.value = providers[0].id;
      logger.info('Auto-selected first available provider - 严格调试模式', {
        selectedProviderId: providers[0].id,
        selectedProviderName: providers[0].name,
        selectedProviderType: providers[0].type
      });
    }
  }

  private populateModels(): void {
    this.modelSelect.empty();

    const providerId = this.providerSelect.value;
    const provider = this.settings.providers.find(p => p.id === providerId);

    if (provider) {
      provider.models.forEach(model => {
        const option = this.modelSelect.createEl('option', {
          value: model.id,
          text: model.name
        });

        if (model.id === this.getCurrentModelId(providerId)) {
          option.selected = true;
        }
      });
    }
  }

  private getCurrentProviderId(): string {
    // CRITICAL FIX: 使用用户实际配置的提供商而非硬编码值
    const hardcodedAssignment = this.currentMode === DialogModeEnum.IMAGE_GEN
      ? this.settings.modelAssignment.image.providerId
      : this.settings.modelAssignment.text.providerId;

    // 检查用户实际启用的提供商
    const enabledProviders = this.settings.providers.filter(p => p.enabled);

    // 如果硬编码分配指向不存在的提供商，使用第一个启用的提供商
    const hardcodedProviderExists = enabledProviders.some(p => p.id === hardcodedAssignment);

    if (!hardcodedProviderExists && enabledProviders.length > 0) {
      logger.info('Using first enabled provider instead of hardcoded assignment', {
        hardcodedAssignment: hardcodedAssignment,
        availableProviders: enabledProviders.map(p => p.id),
        selectedProvider: enabledProviders[0].id
      });
      return enabledProviders[0].id;
    }

    return hardcodedAssignment;
  }

  private getCurrentModelId(providerId?: string): string {
    // CRITICAL FIX: 使用用户实际配置的模型而非硬编码值
    const hardcodedModelId = this.currentMode === DialogModeEnum.IMAGE_GEN
      ? this.settings.modelAssignment.image.modelId
      : this.settings.modelAssignment.text.modelId;

    // 如果提供了providerId，使用它的第一个可用模型
    if (providerId) {
      const provider = this.settings.providers.find(p => p.id === providerId);
      if (provider && provider.models.length > 0) {
        logger.info('Using first available model for provider', {
          providerId: providerId,
          modelId: provider.models[0].id,
          modelName: provider.models[0].name
        });
        return provider.models[0].id;
      }
    }

    return hardcodedModelId;
  }

  private submit(): void {
    const prompt = this.inputTextarea.value.trim();

    // Smart validation based on mode
    if (this.currentMode === DialogModeEnum.CONTINUE) {
      // Continue mode: allow empty prompt, use default template
      if (!prompt) {
        logger.info('Using default continue template for empty prompt');
      }
    } else if (this.currentMode === DialogModeEnum.REWRITE) {
      // Rewrite mode: allow empty prompt, use default template
      if (!prompt) {
        logger.info('Using default rewrite template for empty prompt');
      }
    } else if (this.currentMode === DialogModeEnum.FREE_CHAT || this.currentMode === DialogModeEnum.IMAGE_GEN) {
      if (!prompt) {
        new Notice('请输入提示词', 2000);
        return;
      }
    } else if (this.currentMode === DialogModeEnum.VISION) {
      if (this.images.length === 0) {
        new Notice('请上传至少一张图片', 2000);
        return;
      }
    }

    // CRITICAL FIX: 获取用户实际选择的提供商和模型
    const selectedProviderId = this.providerSelect?.value || this.getCurrentProviderId();
    const selectedModelId = this.modelSelect?.value || this.getCurrentModelId(selectedProviderId);

    logger.info('Dialog submission - 严格调试模式', {
      selectedProviderId: selectedProviderId,
      selectedModelId: selectedModelId,
      currentMode: this.currentMode,
      promptLength: prompt.length,
      hasPosition: !!this.context.position
    });

    if (this.currentMode === DialogModeEnum.FREE_CHAT && prompt) {
      this.pendingFreeChatPrompts.push(prompt);
      this.appendFreeChatHistoryEntry('user', prompt);
    }

    const data: DialogSubmitData = {
      mode: this.currentMode,
      prompt: prompt, // Empty prompt is OK for continue/rewrite modes
      noteContext: this.selectedFiles,
      folderContext: this.selectedFolder || undefined,
      position: this.context.position, // CRITICAL FIX: 传递@符号位置用于删除
      options: {
        providerId: selectedProviderId,
        modelId: selectedModelId,
        images: this.images.slice()
      }
    };

    eventBus.emit('dialog-submitted', data);

    if (this.currentMode === DialogModeEnum.FREE_CHAT) {
      this.inputTextarea.value = '';
      this.inputTextarea.focus();
    } else {
      this.close();
    }
  }
}

// Factory function
export function createDialogManager(
  app: App,
  settings: FlowAIPluginSettings
): DialogManager {
  return new DialogManager(app, settings);
}

// Dialog Manager class
export class DialogManager {
  private activeDialog: FlowAIDialog | null = null;

  constructor(
    private app: App,
    private settings: FlowAIPluginSettings
  ) {}

  open(context: DialogContext, options?: { images?: File[] }): void {
    // Close existing dialog
    if (this.activeDialog) {
      this.activeDialog.close();
    }

    // Create new dialog
    this.activeDialog = new FlowAIDialog(
      this.app,
      context,
      this.settings
    );

    // Store images if provided
    if (options?.images) {
      this.activeDialog.images = options.images;
    }

    // Listen for dialog close
    this.activeDialog.onClose = () => {
      this.activeDialog = null;
    };

    // Open dialog
    this.activeDialog.open();
  }

  destroy(): void {
    if (this.activeDialog) {
      this.activeDialog.close();
      this.activeDialog = null;
    }
  }

  isDialogOpen(): boolean {
    return this.activeDialog !== null;
  }
}
