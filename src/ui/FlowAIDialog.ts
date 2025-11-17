import { Modal, App, Notice, TFile, TFolder, MarkdownView } from 'obsidian';
import type { DialogContext, FlowAIPluginSettings } from '@/types';
import { eventBus } from '@/core/EventBus';
import { logger } from '@/utils/Logger';
import { StreamProcessor } from '@/services/StreamProcessor';
import { ProviderManager } from '@/services/ProviderManager';
import { ContextManager } from '@/services/ContextManager';
import { createNotePickerModal } from './NotePickerModal';
import { createFolderPickerModal } from './FolderPickerModal';
import { ProviderFactory } from '@/providers';
import type FlowAIPlugin from '@/main';

export class FlowAIDialog extends Modal {
  private plugin: FlowAIPlugin;
  private context: DialogContext;
  private settings: FlowAIPluginSettings;
  private streamProcessor: StreamProcessor;
  private providerManager: ProviderManager;
  private contextManager: ContextManager;

  private inputEl: HTMLTextAreaElement | null = null;
  private submitBtn: HTMLButtonElement | null = null;
  private cancelBtn: HTMLButtonElement | null = null;
  private providerSelect: HTMLSelectElement | null = null;
  private modelSelect: HTMLSelectElement | null = null;
  private contextTags: HTMLElement | null = null;
  private fileInput: HTMLInputElement | null = null;
  private selectedFiles: File[] = [];
  private selectedNotes: string[] = [];
  private selectedFolder: string | null = null;

  constructor(
    app: App,
    plugin: FlowAIPlugin,
    context: DialogContext,
    settings: FlowAIPluginSettings,
    streamProcessor: StreamProcessor,
    providerManager: ProviderManager,
    contextManager: ContextManager,
  ) {
    super(app);
    this.plugin = plugin;
    this.context = context;
    this.settings = settings;
    this.streamProcessor = streamProcessor;
    this.providerManager = providerManager;
    this.contextManager = contextManager;
  }

  onOpen(): void {
    logger.debug('Opening FlowAI dialog', this.context);
    eventBus.emit('dialog-opened', { context: this.context });

    this.containerEl.addClass('flowai-dialog');
    this.titleEl.setText('FlowAI');

    this.createContent();
    this.setupEventListeners();
    this.loadProviders();
    this.positionDialog();
  }

  onClose(): void {
    logger.debug('Closing FlowAI dialog');
    eventBus.emit('dialog-closed', { context: this.context });
    this.cleanup();
  }

  private createContent(): void {
    const { contentEl } = this;
    contentEl.empty();

    // Create toolbar
    const toolbar = contentEl.createDiv('flowai-toolbar');
    this.createToolbarButtons(toolbar);

    // Create context tags area
    this.contextTags = contentEl.createDiv('flowai-context-tags');
    this.updateContextTags();

    // Create input area
    const inputContainer = contentEl.createDiv('flowai-input-container');
    this.inputEl = inputContainer.createEl('textarea', {
      cls: 'flowai-textarea',
      attr: {
        placeholder: this.getPlaceholderText(),
        rows: '3',
        spellcheck: 'false',
        autofocus: 'true',
      },
    });

    // Create model selection
    const modelContainer = contentEl.createDiv('flowai-model-container');
    this.createModelSelection(modelContainer);

    // Create buttons
    const buttonContainer = contentEl.createDiv('flowai-button-container');
    this.createButtons(buttonContainer);

    // Create hidden file input
    this.fileInput = contentEl.createEl('input', {
      type: 'file',
      attr: {
        accept: 'image/*',
        multiple: 'true',
        style: 'display: none;',
      },
    });
  }

  private createToolbarButtons(container: HTMLElement): void {
    // Upload image button
    const uploadBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📎 Upload Image',
    });
    uploadBtn.addEventListener('click', () => this.fileInput?.click());

    // Select notes button
    const notesBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📄 Select Notes',
    });
    notesBtn.addEventListener('click', () => this.selectNotes());

    // Select folder button
    const folderBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📁 Select Folder',
    });
    folderBtn.addEventListener('click', () => this.selectFolder());
  }

  private createModelSelection(container: HTMLElement): void {
    const providerLabel = container.createEl('label', { text: 'Provider:' });
    this.providerSelect = container.createEl('select', { cls: 'flowai-select' });

    const modelLabel = container.createEl('label', { text: 'Model:' });
    this.modelSelect = container.createEl('select', { cls: 'flowai-select' });

    // Add event listeners
    this.providerSelect.addEventListener('change', () => this.loadModels());
  }

  private createButtons(container: HTMLElement): void {
    this.cancelBtn = container.createEl('button', {
      cls: 'flowai-button flowai-button-cancel',
      text: 'Cancel',
    });

    this.submitBtn = container.createEl('button', {
      cls: 'flowai-button flowai-button-submit',
      text: 'Submit',
      attr: { disabled: 'true' },
    });
  }

  private setupEventListeners(): void {
    if (!this.inputEl || !this.submitBtn || !this.cancelBtn) return;

    // Input events
    this.inputEl.addEventListener('input', () => this.updateSubmitButton());
    this.inputEl.addEventListener('keydown', (e) => this.handleKeydown(e));

    // Button events
    this.submitBtn.addEventListener('click', () => this.handleSubmit());
    this.cancelBtn.addEventListener('click', () => this.close());

    // File input events
    if (this.fileInput) {
      this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
    }

    // Auto-resize textarea
    this.inputEl.addEventListener('input', () => this.autoResizeTextarea());
  }

  private handleKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      this.handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }

  private autoResizeTextarea(): void {
    if (!this.inputEl) return;

    this.inputEl.style.height = 'auto';
    this.inputEl.style.height = `${this.inputEl.scrollHeight}px`;
  }

  private updateSubmitButton(): void {
    if (!this.inputEl || !this.submitBtn) return;

    const hasText = this.inputEl.value.trim().length > 0;
    this.submitBtn.disabled = !hasText;
  }

  private getPlaceholderText(): string {
    switch (this.context.mode) {
      case 'continue':
        return 'Enter instructions for text continuation...';
      case 'rewrite':
        return '@改写：[输入提示词] - e.g., "翻译成英文", "润色这段文字"';
      case 'generate-image':
        return 'Describe the image you want to generate...';
      case 'recognize-image':
        return 'Upload an image and describe what you want to analyze...';
      default:
        return 'Enter your prompt...';
    }
  }

  private async loadProviders(): Promise<void> {
    if (!this.providerSelect) return;

    const providers = this.settings.providers.filter(p => p.enabled);
    this.providerSelect.innerHTML = '';

    providers.forEach(provider => {
      const option = this.providerSelect!.createEl('option', {
        value: provider.id,
        text: provider.name,
      });
    });

    if (providers.length > 0) {
      this.loadModels();
    }
  }

  private async loadModels(): Promise<void> {
    if (!this.providerSelect || !this.modelSelect) return;

    const providerId = this.providerSelect.value;
    const provider = this.settings.providers.find(p => p.id === providerId);

    if (!provider) return;

    this.modelSelect.innerHTML = '';

    const relevantModels = provider.models.filter(model => {
      switch (this.context.mode) {
        case 'generate-image':
          return model.type === 'image';
        case 'recognize-image':
          return model.type === 'vision';
        default:
          return model.type === 'text' || model.type === 'multimodal';
      }
    });

    relevantModels.forEach(model => {
      const option = this.modelSelect.createEl('option', {
        value: model.id,
        text: model.name,
      });
    });
  }

  private async handleSubmit(): Promise<void> {
    if (!this.inputEl || !this.providerSelect || !this.modelSelect) return;

    const prompt = this.inputEl.value.trim();
    if (!prompt) return;

    const providerId = this.providerSelect.value;
    const modelId = this.modelSelect.value;

    // Validate provider and model
    if (!providerId || !modelId) {
      new Notice('请选择一个提供商和模型', 3000);
      return;
    }

    const provider = this.providerManager.getProvider(providerId);
    if (!provider) {
      new Notice('选定的提供商不可用', 3000);
      return;
    }

    this.submitBtn?.setText('Processing...');
    this.submitBtn?.setAttribute('disabled', 'true');

    try {
      await this.processRequest(prompt, providerId, modelId);
    } catch (error) {
      logger.error('Request failed', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      new Notice(`FlowAI Error: ${errorMessage}`, 5000);
    } finally {
      this.submitBtn?.setText('Submit');
      this.updateSubmitButton();
    }
  }

  private async processRequest(prompt: string, providerId: string, modelId: string): Promise<void> {
    // Get the current editor
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) {
      throw new Error('No active markdown view');
    }
    const editor = activeView.editor;

    // Build the AI request
    const aiRequest = await this.contextManager.buildRequest({
      prompt,
      providerId,
      modelId,
      mode: this.context.mode,
      selectedNotes: this.selectedNotes,
      selectedFolder: this.selectedFolder,
      selectedFiles: this.selectedFiles,
      context: this.context,
      editor,
    });

    // Get the provider instance
    const provider = this.providerManager.getProvider(providerId);
    if (!provider) {
      throw new Error(`Provider ${providerId} not found`);
    }

    this.close();

    try {
      // Create and process the stream
      const stream = await provider.createStream(aiRequest);
      await this.processStreamManually(stream, editor);
    } catch (error) {
      logger.error('Stream processing failed', error);
      new Notice(`FlowAI Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async selectNotes(): Promise<void> {
    const modal = createNotePickerModal(this.app, this.plugin, (notes) => {
      this.selectedNotes = notes;
      this.updateContextTags();
      new Notice(`已选择 ${notes.length} 个笔记`, 2000);
    });
    modal.open();
  }

  private async selectFolder(): Promise<void> {
    const modal = createFolderPickerModal(this.app, this.plugin, (folder) => {
      this.selectedFolder = folder;
      this.updateContextTags();
      if (folder) {
        new Notice(`已选择文件夹: ${folder}`, 2000);
      } else {
        new Notice('已清除文件夹选择', 2000);
      }
    });
    modal.open();
  }

  private async processStreamManually(stream: ReadableStream, editor: Editor): Promise<void> {
    const reader = stream.getReader();
    let accumulatedText = '';
    const cursor = editor.getCursor();
    let currentCursor = { ...cursor };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // Assuming value is text chunks
        if (value) {
          accumulatedText += value;

          // Insert text at cursor position with typewriter effect
          if (this.settings.behavior.streamingBehavior === 'typewriter') {
            // Simulate typewriter effect
            for (const char of value) {
              editor.replaceRange(char, currentCursor);
              currentCursor.ch += char.length;

              // Add delay for typewriter effect
              await new Promise(resolve => setTimeout(resolve, this.settings.behavior.typewriterSpeed));
            }
          } else {
            // Chunk mode - insert all at once
            editor.replaceRange(value, currentCursor);
            currentCursor.ch += value.length;
          }

          // Update cursor position
          editor.setCursor(currentCursor);
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private handleFileSelect(e: Event): void {
    const input = e.target as HTMLInputElement;
    const files = Array.from(input.files || []);

    this.selectedFiles = files;
    this.updateContextTags();

    new Notice(`${files.length} image(s) selected`);
  }

  private updateContextTags(): void {
    if (!this.contextTags) return;

    this.contextTags.innerHTML = '';

    // Add note tags
    this.selectedNotes.forEach(note => {
      const tag = this.contextTags!.createDiv('flowai-context-tag');
      tag.setText(`📄 ${note}`);
      const removeBtn = tag.createEl('span', { cls: 'flowai-tag-remove', text: '×' });
      removeBtn.addEventListener('click', () => {
        this.selectedNotes = this.selectedNotes.filter(n => n !== note);
        this.updateContextTags();
      });
    });

    // Add folder tag
    if (this.selectedFolder) {
      const tag = this.contextTags.createDiv('flowai-context-tag');
      tag.setText(`📁 ${this.selectedFolder}`);
      const removeBtn = tag.createEl('span', { cls: 'flowai-tag-remove', text: '×' });
      removeBtn.addEventListener('click', () => {
        this.selectedFolder = null;
        this.updateContextTags();
      });
    }

    // Add file tags
    this.selectedFiles.forEach(file => {
      const tag = this.contextTags.createDiv('flowai-context-tag');
      tag.setText(`🖼️ ${file.name}`);
      const removeBtn = tag.createEl('span', { cls: 'flowai-tag-remove', text: '×' });
      removeBtn.addEventListener('click', () => {
        this.selectedFiles = this.selectedFiles.filter(f => f !== file);
        this.updateContextTags();
      });
    });
  }

  private positionDialog(): void {
    const { position } = this.context;

    // Position dialog near cursor
    this.modalEl.style.position = 'absolute';
    this.modalEl.style.left = `${position.left}px`;
    this.modalEl.style.top = `${position.top}px`;
    this.modalEl.style.transform = 'translate(-50%, -100%)';
  }

  private cleanup(): void {
    // Clean up any resources
    this.selectedFiles = [];
    this.selectedNotes = [];
    this.selectedFolder = null;
  }
}

export const createFlowAIDialog = (
  app: App,
  plugin: FlowAIPlugin,
  context: DialogContext,
  settings: FlowAIPluginSettings,
  streamProcessor: StreamProcessor,
  providerManager: ProviderManager,
  contextManager: ContextManager
): FlowAIDialog => {
  return new FlowAIDialog(
    app,
    plugin,
    context,
    settings,
    streamProcessor,
    providerManager,
    contextManager
  );
};