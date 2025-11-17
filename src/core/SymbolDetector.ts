import type { App, Editor, MarkdownView } from 'obsidian';
import type { FlowAIPluginSettings } from '@/types';
import { eventBus } from './EventBus';
import { logger } from '@/utils/Logger';
import debounce from 'debounce';

export class SymbolDetector {
  private app: App;
  private settings: FlowAIPluginSettings;
  private lastPosition: { line: number; ch: number } | null = null;
  private debouncedCheck: ReturnType<typeof debounce>;

  constructor(app: App, settings: FlowAIPluginSettings) {
    this.app = app;
    this.settings = settings;
    this.debouncedCheck = debounce(this.checkForSymbol.bind(this), 300);
  }

  handleEditorChange(editor: Editor, view: MarkdownView): void {
    logger.debug('Editor change detected', { isEnabled: this.isEnabled() });
    if (!this.isEnabled()) return;
    
    // This is called on every editor change, but we debounce the actual processing
    this.debouncedCheck(editor);
  }

  handleKeyup(event: KeyboardEvent, editor: Editor): void {
    logger.debug('Keyup event', { key: event.key, isEnabled: this.isEnabled() });
    
    if (!this.isEnabled()) return;
    
    // Handle specific key events for more responsive detection
    if (event.key === '@' || event.key === '#') {
      logger.debug('Trigger key detected', event.key);
      this.checkForSymbol(editor);
    }
  }

  private checkForSymbol(editor: Editor): void {
    try {
      logger.debug('Checking for symbol', { isEnabled: this.isEnabled() });
      
      if (!this.isEnabled()) {
        logger.debug('Symbol detection disabled');
        return;
      }

      const cursor = editor.getCursor();
      logger.debug('Current cursor position', cursor);
      
      const line = editor.getLine(cursor.line);
      logger.debug('Current line text', { line, cursor });

      // Check if we're at the beginning of the line or after whitespace
      const beforeCursor = line.substring(0, cursor.ch);
      const afterCursor = line.substring(cursor.ch);

      logger.debug('Text analysis', { beforeCursor, afterCursor });

      // Look for @ or # symbols
      const symbolMatch = beforeCursor.match(/[@#]$/);
      logger.debug('Symbol match check', { symbolMatch, beforeCursor });
      
      if (!symbolMatch) return;

      const symbol = symbolMatch[0] as '@' | '#';
      logger.debug('Symbol found', symbol);

      // Check if this is a new symbol (not part of an existing word)
      if (this.isPartOfWord(beforeCursor, symbol)) {
        logger.debug('Symbol is part of word, ignoring');
        return;
      }

      // Check if we already processed this position
      if (this.lastPosition &&
          this.lastPosition.line === cursor.line &&
          this.lastPosition.ch === cursor.ch) {
        logger.debug('Same position as last detection, ignoring');
        return;
      }

      this.lastPosition = { ...cursor };

      logger.info('Symbol detected - emitting event', { symbol, position: cursor });
      eventBus.emit('symbol-detected', { symbol, position: cursor });

    } catch (error) {
      logger.error('Error in symbol detection', error);
    }
  }

  private isPartOfWord(beforeCursor: string, symbol: string): boolean {
    // Check if the symbol is part of an existing word (e.g., email address, hashtag)
    const remainingText = beforeCursor.slice(0, -1);

    // If there's text immediately before the symbol, it might be part of a word
    if (remainingText.length > 0) {
      const lastChar = remainingText.slice(-1);
      // Check if the character before is alphanumeric or underscore
      if (/[a-zA-Z0-9_]/.test(lastChar)) {
        return true;
      }
    }

    // Check for specific patterns
    if (symbol === '@') {
      // Check if this looks like an email address
      const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]*$/;
      if (emailPattern.test(beforeCursor)) {
        return true;
      }
    }

    if (symbol === '#') {
      // Check if this looks like a hashtag
      const hashtagPattern = /#[a-zA-Z0-9_]*$/;
      if (hashtagPattern.test(beforeCursor)) {
        return true;
      }
    }

    return false;
  }

  updateSettings(settings: FlowAIPluginSettings): void {
    this.settings = settings;
  }

  resetPosition(): void {
    this.lastPosition = null;
  }

  isEnabled(): boolean {
    return this.settings.behavior.enableSymbolDetection ?? true;
  }

  getDebounceDelay(): number {
    return this.settings.behavior.symbolDetectionDelay ?? 300;
  }

  // Utility methods for testing
  testSymbolDetection(text: string, position: number): boolean {
    const beforeCursor = text.substring(0, position);
    const symbolMatch = beforeCursor.match(/[@#]$/);

    if (!symbolMatch) return false;

    const symbol = symbolMatch[0] as '@' | '#';
    return !this.isPartOfWord(beforeCursor, symbol);
  }

  getLastPosition(): { line: number; ch: number } | null {
    return this.lastPosition;
  }
}