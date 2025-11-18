import { Plugin, Editor, MarkdownView, Notice } from 'obsidian';
import type { FlowAIPluginSettings, DialogContext } from './types';
import { DEFAULT_SETTINGS, PLUGIN_ID, PLUGIN_NAME } from './types';
import { logger } from './utils/Logger';
import { eventBus } from './core/EventBus';
import { createConfigurationManager } from './core/ConfigurationManager';
import { createSecureStorage } from './utils/SecureStorage';
import { createProviderManager } from './services/ProviderManager';
import { createStreamProcessor } from './services/StreamProcessor';
import { createContextManager } from './services/ContextManager';
import { createFlowAIDialog, createEnhancedFlowAIDialog } from './ui/FlowAIDialog';
import { SymbolDetector } from './core/SymbolDetector';
import { SettingsTab } from './ui/SettingsTab';

export default class FlowAIPlugin extends Plugin {
  private settings!: FlowAIPluginSettings;
  private configManager!: ReturnType<typeof createConfigurationManager>;
  private providerManager!: ReturnType<typeof createProviderManager>;
  private streamProcessor!: ReturnType<typeof createStreamProcessor>;
  private contextManager!: ReturnType<typeof createContextManager>;
  private symbolDetector!: SymbolDetector;
  private settingsTab!: SettingsTab;

  override async onload(): Promise<void> {
    logger.info(`${PLUGIN_NAME} 插件加载中`);

    await this.loadSettings();
    this.initializeServices();
    this.setupEventListeners();
    this.registerCommands();
    this.registerEvents();
    this.addSettingTab();

    logger.info(`${PLUGIN_NAME} 插件加载成功`);
  }

  override async onunload(): Promise<void> {
    logger.info(`${PLUGIN_NAME} 插件卸载中`);

    // Cleanup resources
    this.streamProcessor.abortAllStreams();
    eventBus.removeAllListeners();

    logger.info(`${PLUGIN_NAME} 插件卸载完成`);
  }

  private async loadSettings(): Promise<void> {
    try {
      const loadedData = await this.loadData();
      this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedData);
      logger.info('设置已加载', { version: this.settings.version });
    } catch (error) {
      logger.error('加载设置失败', error);
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private async saveSettings(): Promise<void> {
    try {
      await this.saveData(this.settings);
      eventBus.emit('settings-changed', { settings: this.settings });
      logger.info('设置已保存');
    } catch (error) {
      logger.error('保存设置失败', error);
    }
  }

  private initializeServices(): void {
    // Initialize secure storage
    this.secureStorage = createSecureStorage();

    // Initialize configuration manager
    this.configManager = createConfigurationManager(this.settings, async (settings) => {
      this.settings = settings;
      await this.saveSettings();
    });

    // Initialize provider manager
    this.providerManager = createProviderManager(this.configManager);
    this.providerManager.updateProviders(this.settings.providers);

    // Initialize stream processor
    this.streamProcessor = createStreamProcessor();

    // Initialize context manager
    this.contextManager = createContextManager();

    // Initialize symbol detector
    this.symbolDetector = new SymbolDetector(this.app, this.settings);
  }

  private setupEventListeners(): void {
    // Listen for symbol detection
    eventBus.on('symbol-detected', async (data) => {
      logger.info('Symbol detection event received', data);
      await this.handleSymbolDetected(data);
    });

    // Listen for stream events
    eventBus.on('stream-started', (data) => {
      logger.info('Stream started', data);
    });

    eventBus.on('stream-completed', (data) => {
      logger.info('Stream completed', data);
    });

    eventBus.on('stream-error', (data) => {
      logger.error('Stream error', data.error);
      new Notice(`FlowAI 错误: ${data.error.message}`, 5000);
    });
  }

  private registerCommands(): void {
    // Command for text continuation
    this.addCommand({
      id: 'continue-text',
      name: '使用 AI 续写文本',
      editorCallback: (editor: Editor) => {
        this.openDialog(editor, '@');
      },
    });

    // Command for text rewriting
    this.addCommand({
      id: 'rewrite-text',
      name: '使用 AI 改写文本',
      editorCallback: (editor: Editor) => {
        this.openDialog(editor, '#');
      },
    });

    // Command for image generation
    this.addCommand({
      id: 'generate-image',
      name: '使用 AI 生成图片',
      editorCallback: (editor: Editor) => {
        this.openDialog(editor, '@', 'generate-image');
      },
    });

    // Command for image recognition
    this.addCommand({
      id: 'recognize-image',
      name: '使用 AI 识别图片',
      editorCallback: (editor: Editor) => {
        this.openDialog(editor, '@', 'recognize-image');
      },
    });

    // Command to abort current stream
    this.addCommand({
      id: 'abort-stream',
      name: '中止当前 AI 流',
      callback: () => {
        this.streamProcessor.abortAllStreams();
        new Notice('AI 流已中止', 2000);
      },
    });
  }

  private registerEvents(): void {
    // Register editor events for symbol detection
    this.registerEvent(
      this.app.workspace.on('editor-change', (editor: Editor, info: MarkdownView) => {
        this.symbolDetector.handleEditorChange(editor, info);
      })
    );

    // Register keyup event for symbol detection
    this.registerDomEvent(document, 'keyup', (event: KeyboardEvent) => {
      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (activeView?.getMode() === 'source') {
        this.symbolDetector.handleKeyup(event, activeView.editor);
      }
    });

    // Register paste event for image handling
    this.registerDomEvent(document, 'paste', (event: ClipboardEvent) => {
      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (activeView?.getMode() === 'source') {
        this.handlePaste(event, activeView.editor);
      }
    });
  }

  private addSettingTab(): void {
    this.settingsTab = new SettingsTab(this.app, this);
    super.addSettingTab(this.settingsTab);
  }

  private async handleSymbolDetected(data: { symbol: '@' | '#'; position: { line: number; ch: number } }): Promise<void> {
    logger.info('Handling symbol detected event', data);
    
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) {
      logger.warn('No active markdown view for symbol detection');
      return;
    }

    const editor = activeView.editor;
    logger.info('Opening dialog for symbol', { symbol: data.symbol, position: data.position });
    this.openDialog(editor, data.symbol);
  }

  private openDialog(editor: Editor, trigger: '@' | '#', mode?: DialogContext['mode']): void {
    logger.info('Starting openDialog', { trigger, mode });
    
    try {
      const cursor = editor.getCursor();
      logger.info('Current cursor position', cursor);

      // 验证光标位置的有效性
      if (!cursor || typeof cursor.line !== 'number' || typeof cursor.ch !== 'number') {
        logger.error('Invalid cursor position', cursor);
        return;
      }

      // 验证光标位置是否在编辑器范围内
      const lastLine = editor.lastLine();
      if (cursor.line < 0 || cursor.line > lastLine) {
        logger.error('Cursor line out of bounds', { cursor, lastLine });
        return;
      }

      const selectedText = editor.getSelection();
      logger.info('Selected text', { selectedText });

      const context: DialogContext = {
        trigger,
        position: cursor,
        selectedText: selectedText || undefined,
        mode: mode || (trigger === '@' ? 'continue' : 'rewrite'),
        context: this.contextManager.getCursorContext(editor),
      };
      
      logger.info('Creating dialog context', context);

      // 根据模式决定是否使用增强对话框
      let useEnhancedDialog = false;
      if (trigger === '@' && this.settings.behavior?.enableParagraphContinuation) {
        useEnhancedDialog = true;
        logger.info('Using enhanced dialog for paragraph continuation');
      }

      logger.info('Creating FlowAIDialog instance');
      const dialog = useEnhancedDialog 
        ? createEnhancedFlowAIDialog(
            this.app,
            this,
            context,
            this.settings,
            this.streamProcessor,
            this.providerManager,
            this.contextManager
          )
        : createFlowAIDialog(
            this.app,
            this,
            context,
            this.settings,
            this.streamProcessor,
            this.providerManager,
            this.contextManager
          );
      
      logger.info('Dialog created, calling open()');
      dialog.open();
      logger.info('Dialog open() completed');
      
    } catch (error) {
      logger.error('Failed to open dialog', error);
      new Notice('打开 FlowAI 对话框失败', 3000);
    }
  }

  private handlePaste(event: ClipboardEvent, editor: Editor): void {
    const items = event.clipboardData?.items;
    if (!items) return;

    const images: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) images.push(file);
      }
    }

    if (images.length > 0) {
      event.preventDefault();
      this.openImageDialog(editor, images);
    }
  }

  private openImageDialog(editor: Editor, images: File[]): void {
    const cursor = editor.getCursor();

    const context: DialogContext = {
      trigger: '@',
      position: cursor,
      mode: 'recognize-image',
      context: '',
    };

    const dialog = createFlowAIDialog(
      this.app,
      this,
      context,
      this.settings,
      this.streamProcessor,
      this.providerManager,
      this.contextManager
    );

    dialog.open();
  }

  // Public API for other plugins
  public getSettings(): FlowAIPluginSettings {
    return this.settings;
  }

  public getConfigurationManager(): ReturnType<typeof createConfigurationManager> {
    return this.configManager;
  }

  public getProviderManager(): ReturnType<typeof createProviderManager> {
    return this.providerManager;
  }

  public isProcessing(): boolean {
    return this.streamProcessor.isProcessing();
  }

  public abortAllStreams(): void {
    this.streamProcessor.abortAllStreams();
  }

  // Settings tab access
  public getSettingsTab(): SettingsTab {
    return this.settingsTab;
  }

  // Plugin metadata
  public getPluginId(): string {
    return PLUGIN_ID;
  }

  public getPluginName(): string {
    return PLUGIN_NAME;
  }

  public getVersion(): string {
    return this.settings.version;
  }
}

// Export for other plugins
export { FlowAIPlugin };