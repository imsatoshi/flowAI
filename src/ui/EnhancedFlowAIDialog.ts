import { Modal, App, Notice, MarkdownView, Editor } from 'obsidian';
import type { DialogContext, FlowAIPluginSettings, AIRequest, ParagraphContext } from '@/types';
import { eventBus } from '@/core/EventBus';
import { logger } from '@/utils/Logger';
import { StreamProcessor } from '@/services/StreamProcessor';
import { ProviderManager } from '@/services/ProviderManager';
import { ContextManager } from '@/services/ContextManager';
import type FlowAIPlugin from '@/main';

/**
 * 增强的FlowAI对话框，支持段落续写功能
 */
export class EnhancedFlowAIDialog extends Modal {
  private plugin: FlowAIPlugin;
  private context: DialogContext;
  private settings: FlowAIPluginSettings;
  private providerManager: ProviderManager;
  private contextManager: ContextManager;

  // UI元素
  private inputEl: HTMLTextAreaElement | null = null;
  private submitBtn: HTMLButtonElement | null = null;
  private cancelBtn: HTMLButtonElement | null = null;
  private providerSelect: HTMLSelectElement | null = null;
  private modelSelect: HTMLSelectElement | null = null;
  private contextTags: HTMLElement | null = null;

  constructor(
    app: App,
    plugin: FlowAIPlugin,
    context: DialogContext,
    settings: FlowAIPluginSettings,
    streamProcessor: StreamProcessor,
    providerManager: ProviderManager,
    contextManager: ContextManager
  ) {
    super(app);
    this.plugin = plugin;
    this.context = context;
    this.settings = settings;
    this.providerManager = providerManager;
    this.contextManager = contextManager;
  }

  override onOpen(): void {
    logger.info('Opening Enhanced FlowAI dialog');
    eventBus.emit('dialog-opened', { context: this.context });

    try {
      const { contentEl } = this;
      contentEl.empty();
      contentEl.addClass('flowai-dialog');
      
      const wrapper = contentEl.createEl('div', { cls: 'flowai-modal-wrapper' });
      const titleSection = wrapper.createEl('div', { cls: 'flowai-modal-header' });
      titleSection.createEl('h2', { text: 'FlowAI - Paragraph Continuation', cls: 'flowai-modal-title' });
      
      const mainContent = wrapper.createEl('div', { cls: 'flowai-modal-body' });
      
      // 创建工具栏
      const toolbar = mainContent.createDiv('flowai-toolbar');
      this.createToolbarButtons(toolbar);

      // 创建上下文标签区域
      this.contextTags = mainContent.createDiv('flowai-context-tags');
      this.updateContextTags();

      // 创建输入区域
      const inputContainer = mainContent.createDiv('flowai-input-container');
      this.inputEl = inputContainer.createEl('textarea', {
        cls: 'flowai-textarea',
        attr: {
          placeholder: 'AI将自动续写当前段落。你可以输入特定要求，如：继续这个故事、添加更多细节、换个风格等...',
          rows: '3',
          spellcheck: 'false',
          autofocus: 'true',
        },
      });

      // 创建模型选择
      const modelContainer = mainContent.createDiv('flowai-model-container');
      this.createModelSelection(modelContainer);

      // 创建按钮
      const buttonContainer = mainContent.createDiv('flowai-button-container');
      this.createButtons(buttonContainer);

      this.setupEventListeners();
      this.loadProviders();
      this.ensureModalVisibility();
      
    } catch (error) {
      logger.error('Error in dialog onOpen', error);
      throw error;
    }
  }

  override onClose(): void {
    logger.info('Closing Enhanced FlowAI dialog');
    eventBus.emit('dialog-closed', { context: this.context });
    
    const { contentEl } = this;
    contentEl.empty();
  }

  /**
   * 创建工具栏按钮
   */
  private createToolbarButtons(container: HTMLElement): void {
    // 选择笔记按钮
    const notesBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📄 Select Notes',
    });
    notesBtn.addEventListener('click', () => this.selectNotes());

    // 选择文件夹按钮
    const folderBtn = container.createEl('button', {
      cls: 'flowai-toolbar-button',
      text: '📁 Select Folder',
    });
    folderBtn.addEventListener('click', () => this.selectFolder());
  }

  /**
   * 创建模型选择
   */
  private createModelSelection(container: HTMLElement): void {
    container.createEl('label', { text: 'Provider:' });
    this.providerSelect = container.createEl('select', { cls: 'flowai-select' });

    container.createEl('label', { text: 'Model:' });
    this.modelSelect = container.createEl('select', { cls: 'flowai-select' });

    if (this.providerSelect) {
      this.providerSelect.addEventListener('change', () => this.loadModels());
    }
  }

  /**
   * 创建按钮
   */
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

  /**
   * 设置事件监听器
   */
  private setupEventListeners(): void {
    if (!this.inputEl || !this.submitBtn || !this.cancelBtn) return;

    // 输入事件
    this.inputEl.addEventListener('input', () => this.updateSubmitButton());
    this.inputEl.addEventListener('keydown', (e) => this.handleKeydown(e));
    this.submitBtn.addEventListener('click', () => this.handleSubmit());
    this.cancelBtn.addEventListener('click', () => this.close());

    // 自动调整文本区域大小
    this.inputEl.addEventListener('input', () => this.autoResizeTextarea());
  }

  /**
   * 更新上下文标签
   */
  private updateContextTags(): void {
    if (!this.contextTags) return;
    
    this.contextTags.innerHTML = '';
    
    // 获取当前段落内容并显示
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView) {
      const editor = activeView.editor;
      const paragraphContext = this.getParagraphContext(editor);
      
      if (paragraphContext && paragraphContext.currentParagraph) {
        const tag = this.contextTags.createDiv('flowai-context-tag');
        const preview = paragraphContext.currentParagraph.length > 100 
          ? paragraphContext.currentParagraph.substring(0, 100) + '...'
          : paragraphContext.currentParagraph;
        tag.setText(`📄 当前段落: "${preview}"`);
        tag.title = 'AI将基于这个段落进行续写';
      } else {
        this.contextTags.createDiv('flowai-context-tag').setText('📄 未检测到段落内容');
      }
    } else {
      this.contextTags.createDiv('flowai-context-tag').setText('📄 无法获取编辑器内容');
    }
  }

  /**
   * 自动调整文本区域大小
   */
  private autoResizeTextarea(): void {
    if (!this.inputEl) return;
    this.inputEl.style.height = 'auto';
    this.inputEl.style.height = `${this.inputEl.scrollHeight}px`;
  }

  /**
   * 更新提交按钮状态
   */
  private updateSubmitButton(): void {
    if (!this.inputEl || !this.submitBtn) return;
    const hasText = this.inputEl.value.trim().length > 0;
    this.submitBtn.disabled = !hasText;
  }

  /**
   * 处理键盘事件
   */
  private handleKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      this.handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }

  /**
   * 处理提交
   */
  private async handleSubmit(): Promise<void> {
    if (!this.inputEl || !this.providerSelect || !this.modelSelect) return;

    const prompt = this.inputEl.value.trim();
    if (!prompt) return;

    const providerId = this.providerSelect.value;
    const modelId = this.modelSelect.value;

    // 验证提供商和模型
    if (!providerId || !modelId) {
      new Notice('请选择一个提供商和模型', 3000);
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

  /**
   * 选择笔记
   */
  private async selectNotes(): Promise<void> {
    new Notice('笔记选择功能暂不可用', 2000);
  }

  /**
   * 选择文件夹
   */
  private async selectFolder(): Promise<void> {
    new Notice('文件夹选择功能暂不可用', 2000);
  }

  /**
   * 加载提供商
   */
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

  /**
   * 加载模型
   */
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

  /**
   * 处理请求 - 智能续写处理
   */
  private async processRequest(prompt: string, providerId: string, modelId: string): Promise<void> {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) {
      throw new Error('No active markdown view');
    }
    const editor = activeView.editor;

    // 获取段落上下文
    const paragraphContext = this.getParagraphContext(editor);
    
    if (!paragraphContext) {
      new Notice('未能检测到当前段落内容，无法进行续写', 3000);
      return;
    }
    
    // 智能分析用户意图
    const userIntent = this.analyzeUserIntent(prompt, paragraphContext);
    
    // 记录检测到的上下文信息
    logger.info('Paragraph context and user intent detected', {
      currentParagraph: paragraphContext.currentParagraph,
      userIntent: userIntent.type,
      confidence: userIntent.confidence,
      startLine: paragraphContext.startLine,
      endLine: paragraphContext.endLine
    });
    
    // 根据用户意图构建不同的消息
    const messages = this.buildSmartMessages(prompt, paragraphContext, userIntent);
    
    // 调试：显示实际发送的内容
    logger.info('Intelligent messages to be sent to AI', {
      messageCount: messages.length,
      intentType: userIntent.type,
      originalPrompt: prompt,
      filteredPrompt: userIntent.filteredPrompt,
      userMessage: messages[0]?.content?.substring(0, 100) + '...',
      strategy: 'intelligent-intent-recognition'
    });
    
    // 构建增强的请求
    const request: AIRequest = {
      prompt,
      context: this.context.context,
      model: modelId,
      providerId,
      messages: messages,
      paragraphContext,
      streamId: Math.random().toString(36).substring(7),
      stream: true,
    };

    const provider = this.providerManager.getProvider(providerId);
    if (!provider) {
      throw new Error(`Provider ${providerId} not found`);
    }

    this.close();

    try {
      const stream = await provider.createStream(request);
      await this.processStreamWithParagraphContext(stream, editor, paragraphContext);
    } catch (error) {
      logger.error('Stream processing failed', error);
      new Notice(`FlowAI Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * 获取段落上下文
   */
  private getParagraphContext(editor: Editor): ParagraphContext | null {
    try {
      const cursor = editor.getCursor();
      const totalLines = editor.lastLine();
      
      let startLine = cursor.line;
      let endLine = cursor.line;

      // 获取当前行的内容，检查是否在@触发位置
      const currentLine = editor.getLine(cursor.line);
      logger.debug('Current line content', { line: cursor.line, content: currentLine, ch: cursor.ch });

      // 如果在行末触发了@符号，我们需要找到完整的句子或段落
      if (currentLine && currentLine.includes('@')) {
        // 找到@符号的位置，确定需要续写的句子边界
        const atPosition = currentLine.lastIndexOf('@');
        
        // 向前查找句子的开始（遇到句号、换行或文件开始）
        while (startLine > 0) {
          const prevLine = editor.getLine(startLine - 1);
          if (prevLine === null) break;
          
          // 检查前一行是否以句号、问号、感叹号结尾
          const endsWithSentenceEnd = /[。！？.!?]\s*$/.test(prevLine);
          if (endsWithSentenceEnd || prevLine.trim() === '') {
            break;
          }
          startLine--;
        }

        // 向后查找句子的结束（遇到句号、换行或文件结束）
        while (endLine < totalLines) {
          const nextLine = editor.getLine(endLine + 1);
          if (nextLine === null) break;
          
          // 检查当前行是否以句号、问号、感叹号结尾
          const currentLineContent = editor.getLine(endLine);
          const endsWithSentenceEnd = /[。！？.!?]\s*$/.test(currentLineContent);
          
          if (endsWithSentenceEnd || nextLine.trim() === '') {
            break;
          }
          endLine++;
        }
      }

      // 获取段落内容（移除@符号）
      const rawParagraph = this.getParagraphContent(editor, startLine, endLine);
      const currentParagraph = rawParagraph.replace(/@/g, '').trim();
      
      // 获取上下文（限制范围，避免获取无关内容）
      const beforeContext = this.getContextBefore(editor, startLine, 2); // 只获取前2行
      const afterContext = this.getContextAfter(editor, endLine, 2);     // 只获取后2行

      logger.info('Enhanced paragraph context extracted', {
        originalLine: cursor.line,
        startLine,
        endLine,
        currentParagraph: currentParagraph.substring(0, 100) + '...',
        beforeContext: beforeContext.substring(0, 100) + '...',
        afterContext: afterContext.substring(0, 100) + '...',
        paragraphLength: currentParagraph.length
      });

      return {
        currentParagraph,
        beforeContext,
        afterContext,
        cursorPosition: cursor,
        startLine,
        endLine
      };

    } catch (error) {
      logger.error('Error getting paragraph context', error);
      return null;
    }
  }

  /**
   * 获取段落内容
   */
  private getParagraphContent(editor: Editor, startLine: number, endLine: number): string {
    try {
      const lines: string[] = [];
      for (let i = startLine; i <= endLine; i++) {
        const line = editor.getLine(i);
        if (line !== null) {
          lines.push(line);
        }
      }
      return lines.join('\n');
    } catch (error) {
      logger.error('Error getting paragraph content', error);
      return '';
    }
  }

  /**
   * 获取上下文前内容（按行数限制）
   */
  private getContextBefore(editor: Editor, startLine: number, maxLines: number = 2): string {
    try {
      const lines: string[] = [];
      let currentLine = startLine - 1;
      let lineCount = 0;

      while (currentLine >= 0 && lineCount < maxLines) {
        const line = editor.getLine(currentLine);
        if (line !== null) {
          lines.unshift(line);
          lineCount++;
        }
        currentLine--;
      }

      return lines.join('\n');
    } catch (error) {
      logger.error('Error getting before context', error);
      return '';
    }
  }

  /**
   * 获取上下文后内容（按行数限制）
   */
  private getContextAfter(editor: Editor, endLine: number, maxLines: number = 2): string {
    try {
      const lines: string[] = [];
      const totalLines = editor.lastLine();
      let currentLine = endLine + 1;
      let lineCount = 0;

      while (currentLine <= totalLines && lineCount < maxLines) {
        const line = editor.getLine(currentLine);
        if (line !== null) {
          lines.push(line);
          lineCount++;
        }
        currentLine++;
      }

      return lines.join('\n');
    } catch (error) {
      logger.error('Error getting after context', error);
      return '';
    }
  }

  /**
   * 智能分析用户意图 - 根本修复
   * 核心：区分续写指令 vs 实际要求
   */
  private analyzeUserIntent(prompt: string, paragraphContext: ParagraphContext): { 
    type: string; 
    confidence: number;
    filteredPrompt: string; // 过滤后的用户输入
  } {
    const cleanPrompt = prompt.replace(/@/g, '').trim().toLowerCase();
    
    // 1. 续写指令关键词（需要过滤）
    const continuationCommands = [
      '帮我续写', '请续写', '继续写', '完成', '续写', 
      'continue', 'complete', 'go on', 'write more',
      '这段内容', '这段文字', '这个段落', '下文',
      '帮我继续', '请继续', '继续'
    ];
    
    // 2. 风格要求关键词（保留）
    const styleKeywords = [
      '风格', 'style', '语气', 'tone', '方式', '风格',
      '诗意', '幽默', '简洁', '详细', '正式', '轻松',
      '优美', '生动', '活泼', '严肃', '温馨'
    ];
    
    // 3. 内容要求关键词（保留）
    const contentKeywords = [
      '添加', '补充', '扩展', '详细', 'more', 'detail',
      '加快', '减慢', '引入', '增加', '减少',
      '动作', '心理', '环境', '对话', '描写'
    ];
    
    // 智能过滤算法
    let filteredPrompt = cleanPrompt;
    let intentType = 'auto_continue';
    let confidence = 0.8;
    
    // 检查是否为续写指令
    const isContinuationCommand = continuationCommands.some(cmd => 
      cleanPrompt.includes(cmd) || cleanPrompt.startsWith(cmd)
    );
    
    if (cleanPrompt.length === 0) {
      intentType = 'auto_continue';
      confidence = 0.95;
      filteredPrompt = '';
    } else if (isContinuationCommand) {
      // 这是续写指令，应该过滤掉
      intentType = 'auto_continue';
      confidence = 0.9;
      filteredPrompt = ''; // 过滤掉指令
      
      // 检查是否同时包含风格或内容要求
      const hasStyleRequest = styleKeywords.some(keyword => cleanPrompt.includes(keyword));
      const hasContentRequest = contentKeywords.some(keyword => cleanPrompt.includes(keyword));
      
      if (hasStyleRequest || hasContentRequest) {
        // 提取风格/内容要求部分
        const words = cleanPrompt.split(/[，。！？\s]/);
        const meaningfulWords = words.filter(word => 
          styleKeywords.includes(word) || contentKeywords.includes(word)
        );
        filteredPrompt = meaningfulWords.join(' ');
        intentType = hasStyleRequest ? 'style_change' : 'content_enhance';
      }
    } else if (styleKeywords.some(keyword => cleanPrompt.includes(keyword))) {
      intentType = 'style_change';
      confidence = 0.85;
      filteredPrompt = cleanPrompt; // 保留原样
    } else if (contentKeywords.some(keyword => cleanPrompt.includes(keyword))) {
      intentType = 'content_enhance';
      confidence = 0.85;
      filteredPrompt = cleanPrompt; // 保留原样
    } else {
      // 模糊意图，可能是要求续写
      intentType = 'implicit_continue';
      confidence = 0.7;
      filteredPrompt = ''; // 过滤掉模糊指令
    }
    
    return { 
      type: intentType, 
      confidence,
      filteredPrompt: filteredPrompt.trim()
    };
  }

  /**
   * 构建严格续写消息 - 终极修复
   * 核心：严格输出控制，只产生续写内容，零对话回应
   */
  private buildSmartMessages(prompt: string, paragraphContext: ParagraphContext, userIntent: { type: string; confidence: number; filteredPrompt: string }): any[] {
    const { currentParagraph } = paragraphContext;
    const { filteredPrompt, type } = userIntent;
    
    // 终极修复：严格系统提示 + 续写信号植入
    // 关键：让AI理解"只输出续写内容，零对话回应"
    
    let systemMessage: string;
    let userMessage: string;
    
    // 严格系统提示：明确输出要求
    systemMessage = `你是一个续写助手。你会收到一段以"..."结尾的文字。你的任务是直接续写这段文字，只输出续写部分，不要有任何解释、对话或说明。续写内容应该自然地接在原文后面，保持原文的风格和语气。`;
    
    switch (type) {
      case 'auto_continue':
      case 'implicit_continue':
        // 自动续写：段落+续写信号
        userMessage = `${currentParagraph}...`;
        break;
        
      case 'style_change':
        // 风格变化：段落+风格信号+续写信号
        userMessage = `${currentParagraph}[${filteredPrompt}]...`;
        break;
        
      case 'content_enhance':
        // 内容增强：段落+内容信号+续写信号
        userMessage = `${currentParagraph}[${filteredPrompt}]...`;
        break;
        
      default:
        // 默认：自然续写信号
        userMessage = `${currentParagraph}...`;
    }

    // 严格消息结构：系统提示+用户消息
    // 系统提示确保AI只输出续写内容
    return [
      {
        role: 'system',
        content: systemMessage
      },
      {
        role: 'user',
        content: userMessage
      }
    ];
  }

  /**
   * 让段落看起来不完整，激发AI的续写本能
   */
  private makeParagraphLookIncomplete(paragraph: string): string {
    // 如果段落以句号、问号、感叹号结尾，移除它们让它看起来未完成
    let incomplete = paragraph.replace(/[。！？.!?]\s*$/, '');
    
    // 如果段落太短，保持原样避免过度处理
    if (incomplete.length < 10) {
      return paragraph;
    }
    
    // 确保段落看起来是自然的中断，而不是被截断
    return incomplete;
  }

  /**
   * 构建系统提示词 - 备用方法（当需要复杂提示时）
   */
  private buildSystemPrompt(paragraphContext: ParagraphContext): string {
    try {
      const { currentParagraph } = paragraphContext;
      
      // 极简但有效的系统提示词
      return `你是一个文本续写专家。请续写以下文本，保持相同的风格和语气：

${currentParagraph}

续写：`;

    } catch (error) {
      logger.error('Error building system prompt', error);
      return '你是一个写作助手，请续写文本。';
    }
  }

  /**
   * 处理流式响应（带段落上下文）- 根本修复版本
   */
  private async processStreamWithParagraphContext(stream: ReadableStream<Uint8Array>, editor: Editor, paragraphContext: ParagraphContext | null): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    let atSymbolReplaced = false;  // 关键：跟踪@符号是否已被替换
    let insertPosition = null;     // 关键：记录插入位置
    
    if (!paragraphContext) {
      // 如果没有段落上下文，回退到普通处理
      await this.processStreamFallback(stream, editor);
      return;
    }

    logger.info('Processing stream with paragraph context', { 
      startLine: paragraphContext.startLine,
      endLine: paragraphContext.endLine,
      endPosition: paragraphContext.cursorPosition
    });

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          accumulatedText += chunk;

          const lines = accumulatedText.split('\n');
          accumulatedText = lines.pop() || ''; // 保留不完整的行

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
                  if (!atSymbolReplaced) {
                    // 第一次：替换@符号
                    insertPosition = await this.replaceAtSymbol(editor, content, paragraphContext);
                    atSymbolReplaced = true;
                    logger.info('First chunk processed, @ symbol replaced', { content: content });
                  } else {
                    // 后续：在替换位置后面追加内容
                    if (insertPosition) {
                      await this.appendContentAtPosition(editor, content, insertPosition);
                      logger.info('Subsequent chunk appended', { content: content });
                    }
                  }
                }
              } catch (parseError) {
                logger.warn('Failed to parse stream data', parseError);
              }
            }
          }
        }
      }

      // 处理剩余的数据
      if (accumulatedText.trim()) {
        const lines = accumulatedText.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data !== '[DONE]') {
              try {
                const parsed = JSON.parse(data);
                const content = this.extractContentFromStream(parsed);
                if (content && insertPosition) {
                  await this.appendContentAtPosition(editor, content, insertPosition);
                  logger.info('Final chunk appended', { content: content });
                }
              } catch (parseError) {
                logger.warn('Failed to parse final stream data', parseError);
              }
            }
          }
        }
      }

      eventBus.emit('stream-completed', { text: this.extractTextFromAccumulated(accumulatedText) });

    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        logger.info('Stream aborted');
      } else {
        logger.error('Error in paragraph stream processing', error);
        throw error;
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * 替换@符号 - 核心修复方法
   * 返回替换后的插入位置，用于后续内容追加
   */
  private async replaceAtSymbol(editor: Editor, content: string, paragraphContext: ParagraphContext): Promise<{ line: number; ch: number } | null> {
    try {
      const insertLine = paragraphContext.cursorPosition.line;
      const currentLine = editor.getLine(insertLine);
      
      // 找到@符号的位置
      const atPosition = currentLine ? currentLine.indexOf('@') : -1;
      
      if (atPosition !== -1) {
        // 用续写内容替换@符号
        const startPos = { line: insertLine, ch: atPosition };
        const endPos = { line: insertLine, ch: atPosition + 1 };
        
        logger.info('Replacing @ symbol with content', {
          atPosition: atPosition,
          replacementContent: content,
          lineContent: currentLine
        });
        
        editor.replaceRange(content, startPos, endPos);
        
        // 返回替换后的新位置（在插入内容之后）
        const newPosition = { 
          line: insertLine, 
          ch: atPosition + content.length 
        };
        
        logger.info('Successfully replaced @ symbol', { newPosition });
        return newPosition;
      } else {
        logger.warn('@ symbol not found in line', { lineContent: currentLine });
        return null;
      }
    } catch (error) {
      logger.error('Error replacing @ symbol', error);
      return null;
    }
  }

  /**
   * 在指定位置追加内容
   */
  private async appendContentAtPosition(editor: Editor, content: string, position: { line: number; ch: number }): Promise<void> {
    try {
      logger.debug('Appending content at position', { 
        content: content.substring(0, 30) + '...',
        position: position
      });

      // 在当前位置插入内容
      editor.replaceRange(content, position);
      
      logger.debug('Successfully appended content');
    } catch (error) {
      logger.error('Error appending content at position', error);
      throw error;
    }
  }

  /**
   * 回退流处理
   */
  private async processStreamFallback(stream: ReadableStream<Uint8Array>, editor: Editor): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split('\n');
          
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data !== '[DONE]') {
                try {
                  const parsed = JSON.parse(data);
                  const content = this.extractContentFromStream(parsed);
                  if (content) {
                    const cursor = editor.getCursor();
                    editor.replaceRange(content, cursor);
                  }
                } catch (parseError) {
                  logger.warn('Failed to parse stream data', parseError);
                }
              }
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /**
   * 从累积的文本中提取内容
   */
  private extractTextFromAccumulated(accumulatedText: string): string {
    return accumulatedText.trim();
  }

  /**
   * 从流数据中提取内容
   */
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

  /**
   * 确保模态框可见
   */
  private ensureModalVisibility(): void {
    // 确保模态框正确显示
    if (this.modalEl) {
      this.modalEl.style.display = 'block';
      this.modalEl.style.opacity = '1';
    }
  }
}

/**
 * 创建增强的FlowAI对话框工厂函数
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