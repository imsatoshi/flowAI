import { Modal, App, Notice, MarkdownView, Editor } from 'obsidian';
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

/**
 * 增强的FlowAI对话框，支持段落续写功能
 */
export class EnhancedFlowAIDialog extends Modal {
  private plugin: FlowAIPlugin;
  private context: DialogContext;
  private settings: FlowAIPluginSettings;
  private streamProcessor: StreamProcessor;
  private providerManager: ProviderManager;
  private contextManager: ContextManager;
  private enhancedContextManager: EnhancedContextManager;

  // UI元素
  private inputEl: HTMLTextAreaElement | null = null;
  private submitBtn: HTMLButtonElement | null = null;
  private cancelBtn: HTMLButtonElement | null = null;
  private providerSelect: HTMLSelectElement | null = null;
  private modelSelect: HTMLSelectElement | null = null;
  private contextTags: HTMLElement | null = null;
  private fileInput: HTMLInputElement | null = null;

  // 状态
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
    this.enhancedContextManager = new EnhancedContextManager();
  }

  onOpen(): void {
    eventBus.emit('dialog-opened', { context: this.context });

    try {
      const { contentEl } = this;
      contentEl.empty();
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

  /**
   * 增强的续写功能 - 在当前段落后面续写
   */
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

  /**
   * 增强的流处理方法 - 在当前段落后面续写
   */
  private async processStreamManually(stream: ReadableStream<Uint8Array>, editor: Editor): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    
    // 获取当前段落的位置信息
    const cursor = editor.getCursor();
    const paragraphInfo = this.findCurrentParagraph(editor, cursor);
    
    if (!paragraphInfo) {
      logger.warn('Could not determine current paragraph, falling back to normal insertion');
      await this.fallbackStreamProcessing(stream, editor);
      return;
    }

    logger.info('Processing stream with paragraph context', {
      startLine: paragraphInfo.startLine,
      endLine: paragraphInfo.endLine,
      endPosition: paragraphInfo.endPosition
    });

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          accumulatedText += chunk;

          const lines = accumulatedText.split('\n');
          accumulatedText = lines.pop() || '';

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
                  await this.insertContentAtParagraphEnd(editor, content, paragraphInfo);
                }
              } catch (parseError) {
                logger.warn('Failed to parse stream data', parseError);
              }
            }
          }
        }
      }

      // 处理剩余数据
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
                  await this.insertContentAtParagraphEnd(editor, content, paragraphInfo);
                }
              } catch (parseError) {
                logger.warn('Failed to parse final stream data', parseError);
              }
            }
          }
        }
      }
    } catch (error) {
      logger.error('Error in enhanced stream processing', error);
      throw error;
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * 查找当前段落的边界和结束位置
   */
  private findCurrentParagraph(editor: Editor, cursor: { line: number; ch: number }): { startLine: number; endLine: number; endPosition: { line: number; ch: number } } | null {
    try {
      const totalLines = editor.lastLine();
      let startLine = cursor.line;
      let endLine = cursor.line;

      // 向前查找段落开始（遇到空行或文件开始）
      while (startLine > 0) {
        const prevLine = editor.getLine(startLine - 1);
        if (prevLine === null || prevLine.trim() === '') {
          break;
        }
        startLine--;
      }

      // 向后查找段落结束（遇到空行或文件结束）
      while (endLine < totalLines) {
        const nextLine = editor.getLine(endLine + 1);
        if (nextLine === null || nextLine.trim() === '') {
          break;
        }
        endLine++;
      }

      // 找到段落的结束位置（段落的最后一行的末尾）
      const endLineText = editor.getLine(endLine);
      const endPosition = {
        line: endLine,
        ch: endLineText ? endLineText.length : 0
      };

      return {
        startLine,
        endLine,
        endPosition
      };

    } catch (error) {
      logger.error('Error finding current paragraph', error);
      return null;
    }
  }

  /**
   * 在段落末尾插入内容
   */
  private async insertContentAtParagraphEnd(editor: Editor, content: string, paragraphInfo: { endPosition: { line: number; ch: number } }): Promise<void> {
    try {
      logger.debug('Inserting content at paragraph end', { 
        content: content.substring(0, 50) + '...',
        endPosition: paragraphInfo.endPosition
      });

      // 在段落末尾插入内容
      editor.replaceRange(content, paragraphInfo.endPosition);

      // 可选：添加一个换行符以保持格式
      if (!content.endsWith('\n')) {
        editor.replaceRange('\n', { line: paragraphInfo.endPosition.line, ch: paragraphInfo.endPosition.ch + content.length });
      }

      logger.debug('Content inserted at paragraph end successfully');

    } catch (error) {
      logger.error('Error inserting content at paragraph end', error);
      throw error;
    }
  }

  /**
   * 回退到普通的流处理方法（如果段落检测失败）
   */
  private async fallbackStreamProcessing(stream: ReadableStream<Uint8Array>, editor: Editor): Promise<void> {
    logger.warn('Falling back to normal stream processing');
    // 这里可以调用父类的processStreamManually方法
    // 或者实现一个简化的版本
    await this.processStreamManually(stream, editor);
  }

  // 复用原有的辅助方法
  private createToolbarButtons(container: HTMLElement): void {
    // 原有的createToolbarButtons实现
    const uploadBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📎 Upload Image',
    });
    uploadBtn.addEventListener('click', () => this.fileInput?.click());

    const notesBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📄 Select Notes',
    });
    notesBtn.addEventListener('click', () => this.selectNotes());

    const folderBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📁 Select Folder',
    });
    folderBtn.addEventListener('click', () => this.selectFolder());
  }

  private createModelSelection(container: HTMLElement): void {
    // 原有的createModelSelection实现
    const providerLabel = container.createEl('label', { text: 'Provider:' });
    this.providerSelect = container.createEl('select', { cls: 'flowai-select' });

    const modelLabel = container.createEl('label', { text: 'Model:' });
    this.modelSelect = container.createEl('select', { cls: 'flowai-select' });

    if (this.providerSelect) {
      this.providerSelect.addEventListener('change', () => this.loadModels());
    }
  }

  private createButtons(container: HTMLElement): void {
    // 原有的createButtons实现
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
    // 原有的setupEventListeners实现
    if (!this.inputEl || !this.submitBtn || !this.cancelBtn) return;

    this.inputEl.addEventListener('input', () => this.updateSubmitButton());
    this.inputEl.addEventListener('keydown', (e) => this.handleKeydown(e));
    this.submitBtn.addEventListener('click', () => this.handleSubmit());
    this.cancelBtn.addEventListener('click', () => this.close());

    if (this.fileInput) {
      this.fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
    }

    this.inputEl.addEventListener('input', () => this.autoResizeTextarea());
  }

  // 复用所有其他的辅助方法...
  private getPlaceholderText(): string {
    // 原有的实现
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

  // 其他方法都复用原有的实现...
}