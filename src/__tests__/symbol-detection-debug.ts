// Debug script to test symbol detection
import { SymbolDetector } from '@/core/SymbolDetector';
import type { FlowAIPluginSettings } from '@/types';
import { DEFAULT_SETTINGS } from '@/types';

const mockSettings: FlowAIPluginSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

// Test symbol detection
function testSymbolDetection() {
  console.log('=== FlowAI Symbol Detection Test ===');

  // Create mock editor
  const mockEditor = {
    getCursor: () => ({ line: 0, ch: 0 }),
    getLine: (line: number) => {
      const lines = [
        "Hello @ world",
        "@hello",
        "user@example.com",
        "#hashtag",
        "```",
        "@code",
        "```",
        "[link](@url)",
        "Use `@variable`"
      ];
      return lines[line] || "";
    },
    getValue: () => "",
    getSelection: () => ""
  } as any;

  const detector = new SymbolDetector(null as any, mockSettings, (symbol, _editor, position) => {
    console.log(`Trigger detected: ${symbol} at`, position);
  });

  console.log('1. Testing SymbolDetector creation and basic functionality');
  console.log('   SymbolDetector created successfully');

  console.log('\n2. Testing editor change handling:');
  detector.handleEditorChange(mockEditor);
  console.log('   Editor change handled');

  console.log('\n3. Testing keyup event handling:');
  // Simulate @ key press
  const mockEvent = { key: '@' } as KeyboardEvent;
  detector.handleKeyup(mockEvent, mockEditor);
  console.log('   Keyup event handled for @ symbol');

  // Simulate # key press
  const mockEventHash = { key: '#' } as KeyboardEvent;
  detector.handleKeyup(mockEventHash, mockEditor);
  console.log('   Keyup event handled for # symbol');

  // Simulate other key press (should not trigger)
  const mockEventOther = { key: 'a' } as KeyboardEvent;
  detector.handleKeyup(mockEventOther, mockEditor);
  console.log('   Keyup event handled for other key (no trigger expected)');

  console.log('\n4. Testing destroy:');
  detector.destroy();
  console.log('   SymbolDetector destroyed successfully');

  console.log('\n=== Test Complete ===');
}

// Run the test
testSymbolDetection();
