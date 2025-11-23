import { SymbolDetector } from '@/core/SymbolDetector';
import type { Editor } from 'obsidian';
import { DEFAULT_SETTINGS } from '@/types';

describe('SymbolDetector', () => {
  const createSettings = () => JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

  const createEditor = (lineText: string, cursorCh: number): Editor => ({
    getCursor: jest.fn().mockReturnValue({ line: 0, ch: cursorCh }),
    getLine: jest.fn().mockReturnValue(lineText),
    getSelection: jest.fn().mockReturnValue(''),
    getValue: jest.fn().mockReturnValue(''),
    getTokenAt: jest.fn().mockReturnValue(null),
    replaceRange: jest.fn()
  } as unknown as Editor);

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('emits callback for standalone @ symbol', () => {
    const callback = jest.fn();
    const detector = new SymbolDetector({} as any, createSettings(), callback);
    const editor = createEditor('Hello @', 7);

    detector.handleKeyup({ key: '@', shiftKey: true } as KeyboardEvent, editor);
    jest.runAllTimers();

    expect(callback).toHaveBeenCalledTimes(1);
    const [symbol, passedEditor, position] = callback.mock.calls[0];
    expect(symbol).toBe('@');
    expect(passedEditor).toBe(editor);
    expect(position).toEqual({ line: 0, ch: 6 });
  });

  it('emits callback for # trigger when isolated', () => {
    const callback = jest.fn();
    const detector = new SymbolDetector({} as any, createSettings(), callback);
    const editor = createEditor('# rewrite this', 1);

    detector.handleKeyup({ key: '#', shiftKey: true } as KeyboardEvent, editor);
    jest.runAllTimers();

    expect(callback).toHaveBeenCalledWith('#', editor, { line: 0, ch: 0 });
  });

  it('does not trigger for symbols embedded in words/emails', () => {
    const callback = jest.fn();
    const detector = new SymbolDetector({} as any, createSettings(), callback);
    const editor = createEditor('user@example.com', 16);

    detector.handleKeyup({ key: '@', shiftKey: true } as KeyboardEvent, editor);
    jest.runAllTimers();

    expect(callback).not.toHaveBeenCalled();
  });

  it('ignores symbols inside inline code', () => {
    const callback = jest.fn();
    const detector = new SymbolDetector({} as any, createSettings(), callback);
    const editor = createEditor('Use `@variable` here', 9);

    detector.handleKeyup({ key: '@', shiftKey: true } as KeyboardEvent, editor);
    jest.runAllTimers();

    expect(callback).not.toHaveBeenCalled();
  });

  it('debounces repeated key presses', () => {
    const callback = jest.fn();
    const detector = new SymbolDetector({} as any, createSettings(), callback);
    const editor = createEditor('Hello @', 7);

    detector.handleKeyup({ key: '@', shiftKey: true } as KeyboardEvent, editor);
    detector.handleKeyup({ key: '@', shiftKey: true } as KeyboardEvent, editor);
    jest.runAllTimers();

    expect(callback).toHaveBeenCalledTimes(1);
  });
});
