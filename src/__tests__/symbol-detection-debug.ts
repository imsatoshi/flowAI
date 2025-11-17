// Debug script to test symbol detection
import { SymbolDetector } from '@/core/SymbolDetector';
import type { FlowAIPluginSettings } from '@/types';

// Mock settings
const mockSettings: FlowAIPluginSettings = {
  version: '1.0.0',
  providers: [],
  modelAssignment: {
    text: { providerId: '', modelId: '' },
    image: { providerId: '', modelId: '' },
    vision: { providerId: '', modelId: '' },
  },
  prompts: {
    items: [],
    customPrompts: [],
  },
  shortcuts: {
    continueText: '',
    rewriteText: '',
    generateImage: '',
    recognizeImage: '',
  },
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

// Test symbol detection
function testSymbolDetection() {
  console.log('=== FlowAI Symbol Detection Test ===');
  
  const detector = new SymbolDetector(null as any, mockSettings);
  
  console.log('1. Basic Settings Check:');
  console.log('   Symbol Detection Enabled:', detector.isEnabled());
  console.log('   Debounce Delay:', detector.getDebounceDelay());
  
  console.log('\n2. Test Cases:');
  
  // Test case 1: Simple @ symbol
  const test1 = "Hello @ world";
  const result1 = detector.testSymbolDetection(test1, 7);
  console.log('   Test 1 - "Hello @ world" at pos 7:', result1);
  
  // Test case 2: @ at beginning
  const test2 = "@hello";
  const result2 = detector.testSymbolDetection(test2, 1);
  console.log('   Test 2 - "@hello" at pos 1:', result2);
  
  // Test case 3: Email address (should NOT trigger)
  const test3 = "user@example.com";
  const result3 = detector.testSymbolDetection(test3, 10);
  console.log('   Test 3 - "user@example.com" at pos 10:', result3);
  
  // Test case 4: # hashtag (should NOT trigger)
  const test4 = "#hashtag";
  const result4 = detector.testSymbolDetection(test4, 1);
  console.log('   Test 4 - "#hashtag" at pos 1:', result4);
  
  // Test case 5: # symbol alone
  const test5 = "Hello # world";
  const result5 = detector.testSymbolDetection(test5, 7);
  console.log('   Test 5 - "Hello # world" at pos 7:', result5);
  
  console.log('\n3. Edge Cases:');
  
  // Empty string
  const result6 = detector.testSymbolDetection("", 0);
  console.log('   Empty string:', result6);
  
  // Single @
  const result7 = detector.testSymbolDetection("@", 1);
  console.log('   Single "@":', result7);
  
  // Single #
  const result8 = detector.testSymbolDetection("#", 1);
  console.log('   Single "#":', result8);
  
  console.log('\n=== Test Complete ===');
}

// Run the test
testSymbolDetection();