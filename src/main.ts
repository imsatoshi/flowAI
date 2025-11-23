import { Plugin, Editor, MarkdownView, Notice, Menu } from 'obsidian';
import type { FlowAIPluginSettings, DialogContext, DialogSubmitData } from './types';
import { DEFAULT_SETTINGS, PLUGIN_ID, PLUGIN_NAME, DialogMode as DialogModeEnum } from './types';
import { logger } from './utils/Logger';
import { eventBus } from './core/EventBus';
import { createProviderManager } from './services/ProviderManager';
import { createContextManager } from './services/ContextManager';
import { createModeSystem } from './core/ModeSystem';
import { createDialogManager } from './core/DialogManager';
import { createSymbolDetector } from './core/SymbolDetector';
import { SettingsTab } from './ui/SettingsTab';
import { createConfigurationManager, type IConfigurationManager } from './core/ConfigurationManager';

// FlowAI 2.0 Main Plugin Class
export default class FlowAIPlugin extends Plugin {
  private settings!: FlowAIPluginSettings;
  private providerManager!: ReturnType<typeof createProviderManager>;
  private contextManager!: ReturnType<typeof createContextManager>;
  private modeSystem!: ReturnType<typeof createModeSystem>;
  private dialogManager!: ReturnType<typeof createDialogManager>;
  private symbolDetector!: ReturnType<typeof createSymbolDetector>;
  private settingsTab!: SettingsTab;
  private configurationManager!: IConfigurationManager;
  private isOperationActive = false; // Track if AI operation is running

  override async onload(): Promise<void> {
    logger.info(`${PLUGIN_NAME} 插件加载中`);

    await this.loadSettings();
    logger.info(`${PLUGIN_NAME} v${this.settings.version} 插件初始化中`);

    this.initializeServices();
    this.setupEventListeners();
    this.registerCommands();
    this.registerEvents();
    this.setupSettingTab();

    logger.info(`${PLUGIN_NAME} v${this.settings.version} 插件加载成功`);
  }

  override async onunload(): Promise<void> {
    logger.info(`${PLUGIN_NAME} 插件卸载中`);

    // Cleanup resources
    this.dialogManager?.destroy();
    // this.symbolDetector?.destroy(); // Disabled for simplified approach
    eventBus.removeAllListeners();

    logger.info(`${PLUGIN_NAME} 插件卸载完成`);
  }

  private async loadSettings(): Promise<void> {
    try {
      const loadedData = await this.loadData();
      logger.info('正在加载设置数据', { loadedData: loadedData ? '有数据' : '无数据' });

      // CRITICAL DEBUG: 详细记录加载的提供商信息
      if (loadedData && loadedData.providers) {
        logger.info('加载的提供商配置详情', {
          providerCount: loadedData.providers.length,
          providers: loadedData.providers.map((p: any) => ({
            id: p.id,
            name: p.name,
            type: p.type,
            enabled: p.enabled,
            hasApiKey: !!p.apiKey,
            modelsCount: p.models?.length || 0,
            isCustom: p.isCustom,
            baseUrl: p.baseUrl
          }))
        });
      }

      // CRITICAL FIX: 避免自动添加默认提供商，尊重用户配置
      if (!loadedData || typeof loadedData !== 'object') {
        logger.warn('加载的设置数据无效，使用默认设置');
        // 只有当用户完全没有配置时，才使用默认设置
        this.settings = { ...DEFAULT_SETTINGS };
      } else {
        // CRITICAL FIX: 如果用户有配置，完全使用用户配置，不合并默认设置
        // 这样可以避免自动添加用户未配置的提供商
        this.settings = {
          ...DEFAULT_SETTINGS,
          ...loadedData,
          // 关键：使用用户的providers配置，而不是合并
          providers: loadedData.providers || DEFAULT_SETTINGS.providers
        };
      }

      logger.info('设置加载完成', {
        version: this.settings.version,
        hasProviders: this.settings.providers?.length || 0,
        hasTrigger: !!this.settings.trigger,
        // CRITICAL DEBUG: 显示最终设置中的提供商
        finalProviders: this.settings.providers?.map((p: any) => ({
          id: p.id,
          name: p.name,
          type: p.type,
          enabled: p.enabled,
          isCustom: p.isCustom
        })) || []
      });
    } catch (error) {
      logger.error('加载设置失败，使用默认设置', error);
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  public async saveSettings(): Promise<void> {
    try {
      // CRITICAL DEBUG: 详细记录要保存的提供商信息
      if (this.settings.providers) {
        logger.info('正在保存设置 - 提供商详情', {
          providerCount: this.settings.providers.length,
          providers: this.settings.providers.map(p => ({
            id: p.id,
            name: p.name,
            type: p.type,
            enabled: p.enabled,
            isCustom: p.isCustom
          }))
        });
      }

      await this.saveData(this.settings);
      eventBus.emit('settings-changed', { settings: this.settings });
      logger.info('设置已保存');

      // CRITICAL DEBUG: 立即验证保存的数据
      const savedData = await this.loadData();
      if (savedData && savedData.providers) {
        logger.info('保存验证 - 提供商详情', {
          savedProviderCount: savedData.providers.length,
          savedProviders: savedData.providers.map(p => ({
            id: p.id,
            name: p.name,
            type: p.type,
            enabled: p.enabled
          }))
        });
      }
    } catch (error) {
      logger.error('保存设置失败', error);
    }
  }

  private initializeServices(): void {
    logger.info('正在初始化服务...');

    this.configurationManager = createConfigurationManager(this.settings, async (updatedSettings) => {
      Object.assign(this.settings, updatedSettings);
      await this.saveSettings();
    });

    // Initialize provider manager
    try {
      this.providerManager = createProviderManager(this.configurationManager);
      logger.info('Provider manager initialized');
      void this.providerManager.updateProviders(this.settings.providers);
    } catch (error) {
      logger.error('Failed to initialize provider manager', error);
      throw error;
    }

    // Initialize context manager
    try {
      this.contextManager = createContextManager(this.app, this.settings);
      logger.info('Context manager initialized');
    } catch (error) {
      logger.error('Failed to initialize context manager', error);
      throw error;
    }

    // Initialize mode system
    try {
    this.modeSystem = createModeSystem(this.app, this.settings, this.providerManager, this.contextManager);
      logger.info('Mode system initialized');
    } catch (error) {
      logger.error('Failed to initialize mode system', error);
      throw error;
    }

    // Initialize dialog manager
    try {
      this.dialogManager = createDialogManager(this.app, this.settings);
      logger.info('Dialog manager initialized');
    } catch (error) {
      logger.error('Failed to initialize dialog manager', error);
      throw error;
    }

    // Initialize symbol detector
    try {
      this.symbolDetector = createSymbolDetector(this.app, this.settings, (symbol, editor, position) => {
        if (symbol === '#') {
          this.ensureRewriteSelection(editor, position);
        }
        this.handleSymbolTriggerWithPosition(symbol, editor, position.line, position.ch);
      });
      logger.info('Symbol detector initialized');
    } catch (error) {
      logger.error('Failed to initialize symbol detector', error);
      throw error;
    }

    logger.info('所有服务初始化完成');
  }

  private setupEventListeners(): void {
    // Listen for dialog events
    eventBus.on('dialog-submitted', async (data: DialogSubmitData) => {
      logger.info('Dialog submitted', data);
      await this.handleDialogSubmit(data);
    });

    // CRITICAL FIX: Listen for dialog closed events to abort ongoing operations
    eventBus.on('dialog-closed', (data) => {
      logger.info('Dialog closed - aborting current operation', data);
      this.modeSystem.abortCurrentOperation();
      this.isOperationActive = false; // Reset operation flag
    });

    // Listen for mode execution events
    eventBus.on('mode-execution-started', (data) => {
      logger.info('Mode execution started', data);
      this.isOperationActive = true;
    });

    eventBus.on('mode-execution-completed', (data) => {
      logger.info('Mode execution completed', data);
      this.isOperationActive = false;
    });

    eventBus.on('mode-execution-error', (data) => {
      logger.error('Mode execution error', data.error);
      new Notice(`FlowAI 错误: ${data.error.message}`, 5000);
      this.isOperationActive = false;
    });

    // Listen for settings changes
    eventBus.on('settings-changed', (data) => {
      logger.info('Settings changed', data);
      this.providerManager.updateProviders(data.settings.providers);
    });
  }

  private registerCommands(): void {
    // Main FlowAI trigger command
    this.addCommand({
      id: 'trigger-flowai',
      name: '启动 FlowAI',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'a' }],
      editorCallback: (editor: Editor) => {
        this.handleSymbolTrigger('@', editor);
      }
    });

    // Quick continue command
    this.addCommand({
      id: 'quick-continue',
      name: '快速续写',
      editorCallback: (editor: Editor) => {
        this.modeSystem.quickContinue(editor);
      }
    });

    // Quick rewrite command
    this.addCommand({
      id: 'quick-rewrite',
      name: '快速改写',
      editorCheckCallback: (checking, editor) => {
        const selection = editor.getSelection();
        if (checking) return !!selection;

        this.modeSystem.quickRewrite(editor, selection);
        return true; // Return true to indicate the command was executed
      }
    });

    // Abort current operation
    this.addCommand({
      id: 'abort-operation',
      name: '中止当前操作',
      callback: () => {
        this.modeSystem.abortCurrentOperation();
        new Notice('当前操作已中止', 2000);
      }
    });
  }

  private registerEvents(): void {
    this.registerDomEvent(document, 'keyup', (event: KeyboardEvent) => {
      const editor = this.getActiveEditor();
      if (!editor || !this.symbolDetector) {
        return;
      }
      this.symbolDetector.handleKeyup(event, editor);
    });

    this.registerEvent(
      this.app.workspace.on('editor-change', (editor: Editor) => {
        this.symbolDetector?.handleEditorChange(editor);
      })
    );

    // Register context menu
    this.registerEvent(
      this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor) => {
        this.addContextMenuItems(menu, editor);
      })
    );

    // Register paste event for image handling
    this.registerDomEvent(document, 'paste', (event: ClipboardEvent) => {
      const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
      if (activeView?.getMode() === 'source') {
        this.handlePaste(event, activeView.editor);
      }
    });
  }

  private setupSettingTab(): void {
    this.settingsTab = new SettingsTab(this.app, this);
    super.addSettingTab(this.settingsTab);
  }

  private getActiveEditor(): Editor | null {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) return null;
    if (activeView.getMode() !== 'source') return null;
    return activeView.editor;
  }


  private handleSymbolTrigger(trigger: '@' | '#', editor: Editor): void {
    logger.info('Symbol trigger detected', { trigger });

    // Safety check: ensure all services are initialized
    if (!this.modeSystem || !this.contextManager || !this.dialogManager) {
      logger.error('Services not properly initialized');
      new Notice('FlowAI 服务未正确初始化，请重启 Obsidian', 5000);
      return;
    }

    // Detect mode based on editor state
    const selectedText = editor.getSelection();
    const cursor = editor.getCursor();
    const atPosition = this.resolveAtSymbolPosition(editor, cursor) || cursor;
    if (trigger === '#' && !selectedText) {
      this.ensureRewriteSelection(editor, atPosition);
    }
    const mode = trigger === '#' ? DialogModeEnum.REWRITE : this.modeSystem.detectMode(editor);

    const context: DialogContext = {
      trigger,
      position: atPosition,
      selectedText: selectedText || undefined,
      mode,
      context: this.contextManager.getCursorContext(editor)
    };

    // Open dialog with detected mode
    this.dialogManager.open(context);
  }

  private resolveAtSymbolPosition(editor: Editor, cursor: EditorPosition): EditorPosition | null {
    const lineText = editor.getLine(cursor.line) || '';

    if (cursor.ch > 0 && lineText[cursor.ch - 1] === '@') {
      return { line: cursor.line, ch: cursor.ch - 1 };
    }

    if (lineText[cursor.ch] === '@') {
      return { line: cursor.line, ch: cursor.ch };
    }

    logger.debug('No @ symbol adjacent to cursor, falling back to cursor position', {
      cursor,
      lineText
    });
    return null;
  }

  private removeTriggerSymbol(editor: Editor, position: EditorPosition): void {
    const line = editor.getLine(position.line) || '';
    const char = line[position.ch];
    if (char !== '@' && char !== '#') {
      return;
    }
    editor.replaceRange('', { line: position.line, ch: position.ch }, { line: position.line, ch: position.ch + 1 });
  }

  private ensureRewriteSelection(editor: Editor, position: EditorPosition): void {
    const selected = editor.getSelection();
    if (selected) {
      return;
    }

    const line = editor.getLine(position.line) || '';
    if (!line) {
      return;
    }

    let start = position.ch;
    while (start > 0 && !/\s/.test(line[start - 1])) {
      start--;
    }

    let end = position.ch;
    while (end < line.length && !/\s/.test(line[end])) {
      end++;
    }

    if (start === end) {
      return;
    }

    editor.setSelection({ line: position.line, ch: start }, { line: position.line, ch: end });
  }

  private handleSymbolTriggerWithPosition(trigger: '@' | '#', editor: Editor, atLine: number, atCh: number): void {
    logger.info('Symbol trigger with position detected - 严格按照设计文档', {
      trigger,
      atPosition: { line: atLine, ch: atCh },
      currentCursor: editor.getCursor()
    });

    // Safety check: ensure all services are initialized
    if (!this.modeSystem || !this.contextManager || !this.dialogManager) {
      logger.error('Services not properly initialized');
      new Notice('FlowAI 服务未正确初始化，请重启 Obsidian', 5000);
      return;
    }

    // 严格按照设计文档 - 使用@符号的位置创建上下文
    // 创建一个特殊的位置对象，表示@符号的位置
    const atPosition: EditorPosition = { line: atLine, ch: atCh };

    if (trigger === '#' && !editor.getSelection()) {
      this.ensureRewriteSelection(editor, atPosition);
    }

    const selectedText = editor.getSelection();
    const mode = trigger === '#' ? DialogModeEnum.REWRITE : this.modeSystem.detectMode(editor);

    const context: DialogContext = {
      trigger,
      position: atPosition, // 重要：使用@符号的位置，不是当前光标位置
      selectedText: selectedText || undefined,
      mode,
      context: this.contextManager.getCursorContext(editor)
    };

    logger.info('Opening dialog with @ position - 严格按照设计文档', {
      context: context,
      atPosition: atPosition,
      currentCursor: editor.getCursor()
    });

    // Open dialog with detected mode
    this.dialogManager.open(context);
  }

  private async handleDialogSubmit(data: DialogSubmitData): Promise<void> {
    try {
      // Safety check: ensure mode system is initialized
      if (!this.modeSystem) {
        logger.error('Mode system not initialized');
        new Notice('FlowAI 模式系统未初始化', 5000);
        return;
      }

      await this.modeSystem.execute(data.mode, data);
    } catch (error) {
      logger.error('Mode execution failed', error);
      new Notice(`执行失败: ${(error as Error).message}`, 5000);
    }
  }

  private addContextMenuItems(menu: Menu, editor: Editor): void {
    // Main FlowAI menu item
    menu.addItem((item) => {
      item
        .setTitle('FlowAI')
        .setIcon('bot')
        .onClick(() => {
          this.handleSymbolTrigger('@', editor);
        });
    });

    // Quick rewrite if text is selected
    const selection = editor.getSelection();
    if (selection) {
      menu.addItem((item) => {
        item
          .setTitle('FlowAI: 快速改写')
          .setIcon('edit')
          .onClick(() => {
            this.modeSystem.quickRewrite(editor, selection);
          });
      });
    }

    // Quick continue if no text is selected
    if (!selection) {
      menu.addItem((item) => {
        item
          .setTitle('FlowAI: 快速续写')
          .setIcon('pen-tool')
          .onClick(() => {
            this.modeSystem.quickContinue(editor);
          });
      });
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
      this.handleImagePaste(editor, images);
    }
  }

  private handleImagePaste(editor: Editor, images: File[]): void {
    logger.info('Image pasted', { count: images.length });

    // Open dialog in free chat mode with images
    const cursor = editor.getCursor();
    const context: DialogContext = {
      trigger: '@',
      position: cursor,
      mode: DialogModeEnum.FREE_CHAT,
      context: ''
    };

    this.dialogManager.open(context, { images });
  }

  // Public API for other plugins
  public getSettings(): FlowAIPluginSettings {
    return this.settings;
  }

  public getProviderManager(): ReturnType<typeof createProviderManager> {
    return this.providerManager;
  }

  public getModeSystem(): ReturnType<typeof createModeSystem> {
    return this.modeSystem;
  }

  public getDialogManager(): ReturnType<typeof createDialogManager> {
    return this.dialogManager;
  }

  public getConfigurationManager(): IConfigurationManager {
    return this.configurationManager;
  }

  public getSettingsTab(): SettingsTab | undefined {
    return this.settingsTab;
  }

  public async updateSettings(settings: Partial<FlowAIPluginSettings>): Promise<void> {
    // Keep the settings object identity stable so dependent services always see
    // the latest user configuration without needing to be re-instantiated.
    Object.assign(this.settings, settings);
    this.configurationManager?.setSettings(this.settings);
    await this.saveSettings();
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
