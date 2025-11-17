# FlowAI Symbol Detection Debug Guide

## Quick Diagnostic Steps

### 1. Check if Symbol Detection is Enabled
- Go to Settings → FlowAI → Behavior
- Ensure "Enable Symbol Detection" is checked
- Check the debounce delay (default: 300ms)

### 2. Test Basic Symbol Detection
Try these test cases in a note:
```
@  // Should trigger dialog
#  // Should trigger dialog  
@hello  // Should NOT trigger (part of word)
hello@  // Should trigger
#tag  // Should NOT trigger (part of hashtag)
```

### 3. Check Console for Errors
1. Open Obsidian Developer Tools (Ctrl+Shift+I)
2. Look for FlowAI-related errors in console
3. Check for any symbol detection logs

### 4. Manual Testing
Add this test code to check if symbol detection is working:

```javascript
// Run this in console to test symbol detection
const plugin = app.plugins.plugins['flowai-plugin'];
if (plugin) {
  const detector = plugin.symbolDetector;
  console.log('Symbol Detection Enabled:', detector.isEnabled());
  console.log('Debounce Delay:', detector.getDebounceDelay());
  
  // Test detection
  const testText = "Hello @ world";
  const result = detector.testSymbolDetection(testText, 7);
  console.log('Test result for "@":', result);
}
```

## Common Issues and Solutions

### Issue 1: Symbol Detection Disabled
**Solution**: Enable in settings or check:
```javascript
// Force enable if needed
plugin.settings.behavior.enableSymbolDetection = true;
plugin.symbolDetector.updateSettings(plugin.settings);
```

### Issue 2: Wrong Editor Mode
**Solution**: Symbol detection only works in source mode
```javascript
// Check current mode
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
console.log('Current mode:', activeView?.getMode()); // Should be 'source'
```

### Issue 3: Event Listeners Not Registered
**Solution**: Check if events are properly registered:
```javascript
// Check registered events
console.log('Registered events:', plugin.registeredEvents);
console.log('Registered dom events:', plugin.registeredDomEvents);
```

### Issue 4: Symbol Filter Too Strict
**Solution**: The `isPartOfWord` method might be filtering valid symbols

## Debug Logging

Enable debug logging to see what's happening:

1. Add this to your note and run in console:
```javascript
// Enable debug logging
localStorage.setItem('flowai-debug', 'true');
```

2. Check console for detailed logs when typing `@` or `#`

3. Look for these log patterns:
- `[FlowAI] Symbol detected`
- `[FlowAI] Dialog opened`
- `[FlowAI] Stream processing`

## Quick Fix Commands

If symbol detection is completely broken, try these:

```javascript
// 1. Reset symbol detector
const plugin = app.plugins.plugins['flowai-plugin'];
plugin.symbolDetector.resetPosition();

// 2. Force re-registration of events
plugin.registerEvents();

// 3. Check and fix settings
plugin.settings.behavior.enableSymbolDetection = true;
plugin.settings.behavior.symbolDetectionDelay = 300;
plugin.symbolDetector.updateSettings(plugin.settings);

// 4. Test manual detection
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
  plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);
}
```

## Testing Symbol Detection

Create a test note with this content and try typing `@` at different positions:

```
Test line 1
Test line 2 @
Test line 3

@ Should trigger here
email@example.com // Should NOT trigger
# Should trigger here
#hashtag // Should NOT trigger
```

## Reporting Issues

If none of these work, report with:
1. Obsidian version
2. Plugin version  
3. Console error messages
4. Settings screenshot
5. Test results from above steps