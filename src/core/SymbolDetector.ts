import type { App, Editor, EditorPosition } from 'obsidian';
import type { FlowAIPluginSettings } from '@/types';
import { logger } from '@/utils/Logger';

export type TriggerSymbol = '@' | '#';

interface SymbolDetectorConfig {
  triggerSymbols: TriggerSymbol[];
  debounceTime: number;
  enableDetection: boolean;
}

interface SymbolDetectionResult {
  symbol: TriggerSymbol;
  position: { line: number; ch: number };
  context: string;
  isValid: boolean;
}

export class SymbolDetector {
  private config: SymbolDetectorConfig;
  private debounceTimer: number | null = null;
  private lastDetection: SymbolDetectionResult | null = null;
  private pendingSymbol: TriggerSymbol | null = null;
  private triggerCallback: (symbol: TriggerSymbol, editor: Editor, position: EditorPosition) => void;

  constructor(
    _app: App,
    settings: FlowAIPluginSettings,
    triggerCallback: (symbol: TriggerSymbol, editor: Editor, position: EditorPosition) => void
  ) {
    this.config = {
      triggerSymbols: this.buildTriggerList(settings.trigger.defaultSymbol as TriggerSymbol),
      debounceTime: settings.trigger.debounceTime,
      enableDetection: true
    };
    this.triggerCallback = triggerCallback;
  }

  updateSettings(settings: FlowAIPluginSettings): void {
    this.config = {
      triggerSymbols: this.buildTriggerList(settings.trigger.defaultSymbol as TriggerSymbol),
      debounceTime: settings.trigger.debounceTime,
      enableDetection: true
    };
  }

  handleEditorChange(_editor: Editor): void {
    if (!this.config.enableDetection) return;
    this.resetDetection();
  }

  handleKeyup(event: KeyboardEvent, editor: Editor): void {
    if (!this.config.enableDetection) {
      return;
    }

    const symbol = this.mapEventToSymbol(event);
    if (!symbol) {
      return;
    }

    if (this.isInSpecialContext(editor)) {
      return;
    }

    this.pendingSymbol = symbol;
    if (this.debounceTimer) {
      window.clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = window.setTimeout(() => {
      const pending = this.pendingSymbol;
      this.pendingSymbol = null;
      if (pending) {
        this.performDetection(pending, editor);
      }
    }, this.config.debounceTime);
  }

  private buildTriggerList(defaultSymbol: TriggerSymbol): TriggerSymbol[] {
    const base: TriggerSymbol[] = ['@', '#'];
    if (!base.includes(defaultSymbol)) {
      base.push(defaultSymbol);
    }
    return Array.from(new Set(base));
  }

  private performDetection(symbol: TriggerSymbol, editor: Editor): void {
    try {
      const cursor = editor.getCursor();
      const result = this.detectSymbolAtCursor(symbol, editor, cursor);
      if (result.isValid && this.isNewDetection(result)) {
        this.lastDetection = result;
        this.triggerCallback(result.symbol, editor, result.position);
      }
    } catch (error) {
      logger.error('Symbol detection error', error);
    }
  }

  private detectSymbolAtCursor(symbol: TriggerSymbol, editor: Editor, cursor: EditorPosition): SymbolDetectionResult {
    const line = editor.getLine(cursor.line) || '';
    const charBeforeCursor = cursor.ch > 0 ? line[cursor.ch - 1] : '';
    const charAtCursor = cursor.ch < line.length ? line[cursor.ch] : '';

    const hasSymbol = charBeforeCursor === symbol || charAtCursor === symbol;
    const symbolPosition = charBeforeCursor === symbol
      ? { line: cursor.line, ch: cursor.ch - 1 }
      : { line: cursor.line, ch: cursor.ch };

    if (!hasSymbol) {
      return {
        symbol,
        position: cursor,
        context: '',
        isValid: false
      };
    }

    const context = this.extractContextAroundCursor(editor, cursor);
    const isValid = this.isValidContext(symbol, context, line, symbolPosition.ch);

    return {
      symbol,
      position: symbolPosition,
      context,
      isValid
    };
  }

  private extractContextAroundCursor(editor: Editor, cursor: EditorPosition): string {
    const line = editor.getLine(cursor.line) || '';
    const start = Math.max(0, cursor.ch - 30);
    const end = Math.min(line.length, cursor.ch + 30);
    return line.substring(start, end);
  }

  private isValidContext(symbol: TriggerSymbol, context: string, line: string, symbolIndex: number): boolean {
    if (!context.trim()) {
      return false;
    }

    const charBefore = symbolIndex > 0 ? line.charAt(symbolIndex - 1) : '';
    const charAfter = symbolIndex + 1 < line.length ? line.charAt(symbolIndex + 1) : '';

    const isWordBefore = this.isWordChar(charBefore);
    const isWordAfter = this.isWordChar(charAfter);

    if (symbol === '@') {
      if (isWordBefore && isWordAfter) {
        return false;
      }
      const word = this.extractWord(line, symbolIndex);
      if (/^[\w.+-]+@[\w.-]+$/.test(word)) {
        return false;
      }
    }

    if (symbol === '#') {
      if (isWordBefore) {
        return false;
      }
    }

    if (context.includes('```') || context.includes('http')) {
      return false;
    }

    return true;
  }

  private extractWord(line: string, symbolIndex: number): string {
    let start = symbolIndex;
    while (start > 0 && !/\s/.test(line.charAt(start - 1))) {
      start--;
    }
    let end = symbolIndex + 1;
    while (end < line.length && !/\s/.test(line.charAt(end))) {
      end++;
    }
    return line.substring(start, end);
  }

  private isWordChar(char: string): boolean {
    return !!char && /[\p{L}\p{N}_]/u.test(char);
  }

  private isNewDetection(result: SymbolDetectionResult): boolean {
    if (!this.lastDetection) return true;
    return (
      result.symbol !== this.lastDetection.symbol ||
      result.position.line !== this.lastDetection.position.line ||
      result.position.ch !== this.lastDetection.position.ch
    );
  }

  private mapEventToSymbol(event: KeyboardEvent): TriggerSymbol | null {
    if (event.key === '@' || (event.key === '2' && event.shiftKey)) {
      return this.config.triggerSymbols.includes('@') ? '@' : null;
    }
    if (event.key === '#' || (event.key === '3' && event.shiftKey)) {
      return this.config.triggerSymbols.includes('#') ? '#': null;
    }
    return null;
  }

  private isInSpecialContext(editor: Editor): boolean {
    const cursor = editor.getCursor();
    const line = editor.getLine(cursor.line) || '';

    if (this.isInCodeBlock(editor, cursor.line)) return true;
    if (this.isInLink(line, cursor.ch)) return true;
    if (this.isInInlineCode(line, cursor.ch)) return true;
    return false;
  }

  private isInCodeBlock(editor: Editor, lineNumber: number): boolean {
    let codeBlockCount = 0;
    for (let i = 0; i <= lineNumber; i++) {
      const line = editor.getLine(i) || '';
      if (line.trim().startsWith('```')) {
        codeBlockCount++;
      }
    }
    return codeBlockCount % 2 === 1;
  }

  private isInLink(line: string, charIndex: number): boolean {
    const before = line.substring(0, charIndex);
    const after = line.substring(charIndex);
    const hasOpeningBracket = before.includes('[') && !before.includes(']');
    const hasClosingBracket = after.includes(']') && !after.includes('[');
    const hasOpeningParen = before.includes('(') && !before.includes(')');
    const hasClosingParen = after.includes(')') && !after.includes('(');
    return (hasOpeningBracket && hasClosingBracket) || (hasOpeningParen && hasClosingParen);
  }

  private isInInlineCode(line: string, charIndex: number): boolean {
    const before = line.substring(0, charIndex);
    const after = line.substring(charIndex);
    const backtickCount = (before.match(/`/g) || []).length;
    const hasOpeningBacktick = backtickCount % 2 === 1;
    const hasClosingBacktick = after.includes('`');
    return hasOpeningBacktick && hasClosingBacktick;
  }

  private resetDetection(): void {
    if (this.debounceTimer) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.lastDetection = null;
    this.pendingSymbol = null;
  }

  destroy(): void {
    this.resetDetection();
  }

  getConfig(): SymbolDetectorConfig {
    return { ...this.config };
  }

  setTriggerCallback(callback: (symbol: TriggerSymbol, editor: Editor, position: EditorPosition) => void): void {
    this.triggerCallback = callback;
  }
}

export function createSymbolDetector(
  app: App,
  settings: FlowAIPluginSettings,
  triggerCallback: (symbol: TriggerSymbol, editor: Editor, position: EditorPosition) => void
): SymbolDetector {
  return new SymbolDetector(app, settings, triggerCallback);
}

export type { SymbolDetectorConfig, SymbolDetectionResult };
