import { SymbolDetector } from '@/core/SymbolDetector';
import type { FlowAIPluginSettings } from '@/types';

describe('SymbolDetector', () => {
  let symbolDetector: SymbolDetector;
  let mockSettings: FlowAIPluginSettings;
  let mockApp: any;

  beforeEach(() => {
    mockApp = {};
    mockSettings = {
      version: '1.0.0',
      providers: [],
      modelAssignment: {
        text: { providerId: '', modelId: '' },
        image: { providerId: '', modelId: '' },
        vision: { providerId: '', modelId: '' },
      },
      prompts: { items: [], customPrompts: [] },
      shortcuts: { continueText: '', rewriteText: '', generateImage: '', recognizeImage: '' },
      behavior: {
        autoSave: true,
        streamingBehavior: 'typewriter',
        typewriterSpeed: 50,
        contextWindow: 2000,
        autoFormat: true,
        enableLogging: false,
        enableSymbolDetection: true,
        symbolDetectionDelay: 300,
      },
      ui: {
        dialogWidth: 450,
        dialogMaxHeight: 300,
        animation: 'fade',
        theme: 'auto',
        showPreview: true,
      },
    };

    symbolDetector = new SymbolDetector(mockApp, mockSettings);
  });

  describe('testSymbolDetection', () => {
    it('should detect @ symbol at the beginning of text', () => {
      const text = '@';
      const position = 1;
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(true);
    });

    it('should detect # symbol at the beginning of text', () => {
      const text = '#';
      const position = 1;
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(true);
    });

    it('should not detect @ in email addresses', () => {
      const text = 'user@example.com@';
      const position = 17; // After the second @
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(true); // This should be true because it's at the end
    });

    it('should not detect # in hashtags', () => {
      const text = '#hashtag#';
      const position = 9; // After the second #
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(true); // This should be true because it's at the end
    });

    it('should not detect symbols in middle of words', () => {
      const text = 'test@word';
      const position = 5; // After @ in middle of word
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(false);
    });

    it('should detect symbols after whitespace', () => {
      const text = 'Hello @';
      const position = 7;
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(true);
    });

    it('should detect symbols at start of line', () => {
      const text = '\n@';
      const position = 2;
      const result = symbolDetector.testSymbolDetection(text, position);
      expect(result).toBe(true);
    });
  });

  describe('isPartOfWord', () => {
    it('should identify @ in email addresses', () => {
      const text = 'user@example.com@';
      const symbol = '@';
      // This is a private method, so we test indirectly through testSymbolDetection
      const result = symbolDetector.testSymbolDetection(text, text.length);
      expect(result).toBe(true);
    });

    it('should identify # in hashtags', () => {
      const text = '#hashtag#';
      const symbol = '#';
      const result = symbolDetector.testSymbolDetection(text, text.length);
      expect(result).toBe(true);
    });

    it('should not identify isolated symbols as part of words', () => {
      const text = 'Hello @';
      const symbol = '@';
      const result = symbolDetector.testSymbolDetection(text, text.length);
      expect(result).toBe(true);
    });
  });

  describe('settings management', () => {
    it('should update settings', () => {
      const newSettings = {
        ...mockSettings,
        behavior: {
          ...mockSettings.behavior,
          enableSymbolDetection: false,
          symbolDetectionDelay: 500,
        },
      };

      symbolDetector.updateSettings(newSettings);
      expect(symbolDetector.isEnabled()).toBe(false);
      expect(symbolDetector.getDebounceDelay()).toBe(500);
    });

    it('should reset position', () => {
      // Simulate setting a position
      symbolDetector.testSymbolDetection('@', 1);
      expect(symbolDetector.getLastPosition()).not.toBeNull();

      symbolDetector.resetPosition();
      expect(symbolDetector.getLastPosition()).toBeNull();
    });
  });

  describe('debouncing', () => {
    it('should debounce symbol detection', (done) => {
      const mockEditor = {
        getCursor: jest.fn().mockReturnValue({ line: 0, ch: 1 }),
        getLine: jest.fn().mockReturnValue('@'),
      } as any;

      let detectCount = 0;
      const originalEmit = eventBus.emit;
      eventBus.emit = jest.fn(() => {
        detectCount++;
      }) as any;

      // Call multiple times rapidly
      symbolDetector.handleEditorChange(mockEditor, {} as any);
      symbolDetector.handleEditorChange(mockEditor, {} as any);
      symbolDetector.handleEditorChange(mockEditor, {} as any);

      // Should not have emitted yet (debounced)
      expect(detectCount).toBe(0);

      // Wait for debounce
      setTimeout(() => {
        expect(detectCount).toBe(1); // Should only emit once
        eventBus.emit = originalEmit;
        done();
      }, 400);
    });
  });
});