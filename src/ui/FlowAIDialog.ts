import { Modal, App, Notice, TFile, TFolder, MarkdownView, Editor, EditorPosition } from 'obsidian';
import type { DialogContext, FlowAIPluginSettings } from '@/types';
import { eventBus } from '@/core/EventBus';
import { logger } from '@/utils/Logger';
import { StreamProcessor } from '@/services/StreamProcessor';
import { ProviderManager } from '@/services/ProviderManager';
import { ContextManager } from '@/services/ContextManager';
import { EnhancedContextManager } from '@/services/EnhancedContextManager';
import { createNotePickerModal } from './NotePickerModal';
import { createFolderPickerModal } from './FolderPickerModal';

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
    _streamProcessor: StreamProcessor,
    providerManager: ProviderManager,
    contextManager: ContextManager,
  ) {
    super(app);
    this.plugin = plugin;
    this.context = context;
    this.settings = settings;
    this.streamProcessor = _streamProcessor;
    this.providerManager = providerManager;
    this.contextManager = contextManager;
  }

  onOpen(): void {
    logger.info('Opening FlowAI dialog - using Obsidian best practices');
    eventBus.emit('dialog-opened', { context: this.context });

    try {
      // Critical: Clear existing content - this is the #1 cause of invisible modals
      const { contentEl } = this;
      contentEl.empty();
      
      // Add the flowai-dialog class to ensure CSS styles are applied
      contentEl.addClass('flowai-dialog');
      
      const wrapper = contentEl.createEl('div', { cls: 'flowai-modal-wrapper' });
      const titleSection = wrapper.createEl('div', { cls: 'flowai-modal-header' });
      titleSection.createEl('h2', { text: 'FlowAI', cls: 'flowai-modal-title' });
      
      const mainContent = wrapper.createEl('div', { cls: 'flowai-modal-body' });
      
      const toolbar = mainContent.createDiv('flowai-toolbar');
      this.createToolbarButtons(toolbar);

      this.contextTags = mainContent.createDiv('flowai-context-tags');
      this.updateContextTags();

      const inputContainer = mainContent.createDiv('flowai-input-container');
      this.inputEl = inputContainer.createEl('textarea', {
        cls: 'flowai-textarea',
        attr: {
          placeholder: this.getPlaceholderText(),
          rows: '3',
          spellcheck: 'false',
          autofocus: 'true',
        },
      });

      const modelContainer = mainContent.createDiv('flowai-model-container');
      this.createModelSelection(modelContainer);

      const buttonContainer = mainContent.createDiv('flowai-button-container');
      this.createButtons(buttonContainer);

      this.fileInput = mainContent.createEl('input', {
        type: 'file',
        attr: {
          accept: 'image/*',
          multiple: 'true',
          style: 'display: none;',
        },
      });

      this.setupEventListeners();
      this.loadProviders();
      this.ensureModalVisibility();
    } catch (error) {
      logger.error('Error in dialog onOpen', error);
      throw error;
    }
  }

  onClose(): void {
    eventBus.emit('dialog-closed', { context: this.context });
    
    const { contentEl } = this;
    contentEl.empty();
    
    this.cleanup();
  }

  private createContent(): void {
    const { contentEl } = this;
    
    try {
      contentEl.empty();

      const toolbar = contentEl.createDiv('flowai-toolbar');
      this.createToolbarButtons(toolbar);

      this.contextTags = contentEl.createDiv('flowai-context-tags');
      this.updateContextTags();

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

      const modelContainer = contentEl.createDiv('flowai-model-container');
      this.createModelSelection(modelContainer);

      const buttonContainer = contentEl.createDiv('flowai-button-container');
      this.createButtons(buttonContainer);

      this.fileInput = contentEl.createEl('input', {
        type: 'file',
        attr: {
          accept: 'image/*',
          multiple: 'true',
          style: 'display: none;',
        },
      });
    } catch (error) {
      logger.error('Error creating dialog content', error);
      throw error;
    }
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
    logger.info('Creating model selection');
    
    try {
      const providerLabel = container.createEl('label', { text: 'Provider:' });
      logger.info('Created provider label');
      
      this.providerSelect = container.createEl('select', { cls: 'flowai-select' });
      logger.info('Created provider select element');

      const modelLabel = container.createEl('label', { text: 'Model:' });
      logger.info('Created model label');
      
      this.modelSelect = container.createEl('select', { cls: 'flowai-select' });
      logger.info('Created model select element');

      // Add event listeners
      if (this.providerSelect) {
        this.providerSelect.addEventListener('change', () => this.loadModels());
        logger.info('Added provider select change listener');
      }
      
      logger.info('Model selection created successfully');
    } catch (error) {
      logger.error('Error creating model selection', error);
      throw error;
    }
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

    try {
      const providers = this.settings.providers.filter(p => p.enabled);
      this.providerSelect.innerHTML = '';

      providers.forEach(provider => {
        this.providerSelect!.createEl('option', {
          value: provider.id,
          text: provider.name,
        });
      });

      if (providers.length > 0) {
        this.loadModels();
      }
    } catch (error) {
      logger.error('Error loading providers', error);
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
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) {
      throw new Error('No active markdown view');
    }
    const editor = activeView.editor;

    // 创建增强的上下文管理器
    const enhancedContextManager = new EnhancedContextManager();
    
    // 构建增强的请求，包含当前段落上下文
    const enhancedRequest = await enhancedContextManager.buildEnhancedRequest({
      prompt,
      providerId,
      modelId,
      mode: this.context.mode,
      selectedNotes: this.selectedNotes,
      selectedFolder: this.selectedFolder,
      selectedFiles: this.selectedFiles,
      context: {
        ...this.context,
        providerManager: this.providerManager,
      },
      editor,
      includeCurrentParagraph: true, // 关键：包含当前段落
      paragraphContextWindow: 1000,  // 段落上下文窗口大小
    });

    const provider = this.providerManager.getProvider(providerId);
    if (!provider) {
      throw new Error(`Provider ${providerId} not found`);
    }

    this.close();

    try {
      const stream = await provider.createStream(enhancedRequest);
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

  private async processStreamManually(stream: ReadableStream<Uint8Array>, editor: Editor): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    const initialCursor = editor.getCursor();
    let currentCursor = { ...initialCursor };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        // Decode the Uint8Array to string
        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          accumulatedText += chunk;

          // Process complete lines (SSE format)
          const lines = accumulatedText.split('\n');
          accumulatedText = lines.pop() || ''; // Keep incomplete line for next iteration

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);

              if (data === '[DONE]') {
                return;
              }

              try {
                const parsed = JSON.parse(data);
                const content = this.extractContentFromStream(parsed);

                if (content) {
                  await this.insertContentSafely(editor, content, currentCursor);
                  
                  // Update cursor position after successful insertion
                  currentCursor = { ...editor.getCursor() };
                }
              } catch (parseError) {
                logger.warn('Failed to parse stream data', parseError);
              }
            }
          }
        }
      }

      // Process any remaining data
      if (accumulatedText.trim()) {
        const lines = accumulatedText.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data !== '[DONE]') {
              try {
                const parsed = JSON.parse(data);
                const content = this.extractContentFromStream(parsed);
                if (content) {
                  await this.insertContentSafely(editor, content, currentCursor);
                  
                  // Update cursor position after successful insertion
                  currentCursor = { ...editor.getCursor() };
                }
              } catch (parseError) {
                logger.warn('Failed to parse final stream data', parseError);
              }
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  private extractContentFromStream(parsed: any): string {
    // Handle different response formats from different providers
    if (parsed.choices?.[0]?.delta?.content) {
      return parsed.choices[0].delta.content;
    }

    if (parsed.content) {
      return parsed.content;
    }

    return '';
  }

  private async insertContentSafely(editor: Editor, content: string, cursor: EditorPosition): Promise<void> {
    try {
      // Validate cursor position
      if (!cursor || typeof cursor.line !== 'number' || typeof cursor.ch !== 'number') {
        logger.warn('Invalid cursor position for content insertion', cursor);
        return;
      }

      // Validate cursor is within bounds
      const lastLine = editor.lastLine();
      if (cursor.line < 0 || cursor.line > lastLine) {
        logger.warn('Cursor out of bounds during content insertion', { cursor, lastLine });
        return;
      }

      // Get line text to validate character position
      const lineText = editor.getLine(cursor.line);
      if (lineText === null || lineText === undefined) {
        logger.warn('Cannot get line text during content insertion', { line: cursor.line });
        return;
      }

      // Handle line breaks in content properly
      const lines = content.split('\n');
      
      if (this.settings.behavior.streamingBehavior === 'typewriter') {
        // Typewriter effect - insert character by character
        for (const char of content) {
          try {
            // Handle newlines properly
            if (char === '\n') {
              // Insert newline and move to next line
              editor.replaceRange(char, cursor);
              cursor.line += 1;
              cursor.ch = 0;
            } else {
              // Insert character at current position
              editor.replaceRange(char, cursor);
              cursor.ch += char.length;
            }
            
            // Add delay for typewriter effect
            await new Promise(resolve => setTimeout(resolve, this.settings.behavior.typewriterSpeed));
          } catch (charError) {
            logger.error('Error inserting character during typewriter effect', charError);
            break;
          }
        }
      } else {
        // Chunk mode - insert all at once
        if (lines.length > 1) {
          // Multi-line content
          for (let i = 0; i < lines.length; i++) {
            if (i > 0) {
              // Move to next line for subsequent lines
              cursor.line += 1;
              cursor.ch = 0;
            }
            editor.replaceRange(lines[i], cursor);
            cursor.ch = lines[i].length;
          }
        } else {
          // Single line content
          editor.replaceRange(content, cursor);
          cursor.ch += content.length;
        }
      }
      
      // Update editor cursor to final position
      editor.setCursor(cursor);
    } catch (error) {
      logger.error('Error during safe content insertion', error);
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
    logger.info('Using Obsidian built-in modal positioning - REMOVING ALL MANUAL POSITIONING');
    
    // CRITICAL FIX: Remove ALL manual positioning!
    // Obsidian modals should NOT have their positioning manually manipulated.
    // The modal system handles this automatically.
    
    // Don't do ANYTHING with modalEl.style - let Obsidian handle it completely
    logger.info('Dialog positioning handled by Obsidian modal system - no manual intervention needed');
  }

  private ensureModalVisibility(): void {
    logger.info('Ensuring modal visibility');
    
    try {
      // Check modal visibility silently
      if (this.modalEl) {
        const modalRect = this.modalEl.getBoundingClientRect();
        if (modalRect.width === 0 || modalRect.height === 0) {
          logger.warn('Modal has zero dimensions, may be invisible');
        }
      }
      
      if (this.contentEl) {
        const contentRect = this.contentEl.getBoundingClientRect();
        if (contentRect.width === 0 || contentRect.height === 0) {
          logger.warn('Content has zero dimensions, may be invisible');
        }
      }
    } catch (error) {
      logger.error('Error checking modal visibility', error);
    }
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

/**
 * 创建增强的FlowAI对话框，支持段落续写功能
 */
export const createEnhancedFlowAIDialog = (
  app: App,
  plugin: FlowAIPlugin,
  context: DialogContext,
  settings: FlowAIPluginSettings,
  streamProcessor: StreamProcessor,
  providerManager: ProviderManager,
  contextManager: ContextManager
): EnhancedFlowAIDialog => {
  return new EnhancedFlowAIDialog(
    app,
    plugin,
    context,
    settings,
    streamProcessor,
    providerManager,
    contextManager
  );
};