# FlowAI Symbol Detection Troubleshooting

## Current Issue: @ symbol not triggering dialog

After the recent text scrambling fix, the @ symbol detection appears to have stopped working. Let's systematically debug this.

## Step 1: Enable Debug Logging

1. Open Obsidian Developer Tools (Ctrl+Shift+I or Cmd+Option+I)
2. In the Console tab, run:
```javascript
localStorage.setItem('flowai-debug', 'true');
```
3. Reload Obsidian or restart the plugin
4. Watch the console for FlowAI debug messages when typing @

## Step 2: Check Basic Settings

1. Go to Settings → FlowAI → Behavior
2. Verify "Enable Symbol Detection" is checked
3. Check that "Symbol Detection Delay" is set (default: 300ms)

## Step 3: Console Debug Commands

Run these commands in the console to check the plugin state:

```javascript
// Get plugin instance
const plugin = app.plugins.plugins['flowai-plugin'];

// Check if plugin is loaded
console.log('Plugin loaded:', !!plugin);

// Check symbol detection settings
if (plugin) {
  console.log('Symbol detection enabled:', plugin.symbolDetector.isEnabled());
  console.log('Debounce delay:', plugin.symbolDetector.getDebounceDelay());
  console.log('Last position:', plugin.symbolDetector.getLastPosition());
}
```

## Step 4: Test Symbol Detection Directly

```javascript
// Test with current editor
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
  const editor = activeView.editor;
  const cursor = editor.getCursor();
  
  console.log('Current cursor:', cursor);
  console.log('Current line:', editor.getLine(cursor.line));
  
  // Test symbol detection
  plugin.symbolDetector.handleKeyup({ key: '@' }, editor);
}
```

## Step 5: Test Event Bus

```javascript
// Listen for symbol detection events
const originalHandler = plugin.handleSymbolDetected;
plugin.handleSymbolDetected = function(data) {
  console.log('SYMBOL DETECTED EVENT RECEIVED:', data);
  return originalHandler.call(this, data);
};

// Manually trigger event
plugin.symbolDetector.resetPosition(); // Reset to allow new detection
plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);
```

## Step 6: Check Event Registration

```javascript
// Check if events are properly registered
console.log('Registered events count:', plugin.registeredEvents?.length || 0);
console.log('Registered DOM events count:', plugin.registeredDomEvents?.length || 0);

// Test event listeners
const testEditor = activeView.editor;
console.log('Testing editor change...');
plugin.symbolDetector.handleEditorChange(testEditor, activeView);
```

## Step 7: Force Symbol Detection

```javascript
// Force enable and test
plugin.settings.behavior.enableSymbolDetection = true;
plugin.symbolDetector.updateSettings(plugin.settings);

// Create test scenario
const testLine = "Test line @ ";
editor.setLine(0, testLine);
editor.setCursor({ line: 0, ch: testLine.length });

// Try detection
console.log('Testing with line:', editor.getLine(0));
console.log('Cursor at:', editor.getCursor());
plugin.symbolDetector.checkForSymbol(editor);
```

## Common Issues and Solutions

### Issue 1: Symbol Detection Disabled
```javascript
// Fix: Force enable
plugin.settings.behavior.enableSymbolDetection = true;
plugin.symbolDetector.updateSettings(plugin.settings);
```

### Issue 2: Wrong Editor Mode
```javascript
// Check mode
console.log('Editor mode:', activeView.getMode()); // Should be 'source'

// Symbol detection only works in source mode
if (activeView.getMode() !== 'source') {
  console.log('Switch to source mode for symbol detection');
}
```

### Issue 3: Position Already Processed
```javascript
// Reset last position
plugin.symbolDetector.resetPosition();
```

### Issue 4: Symbol Filter Too Strict
```javascript
// Check if symbol is being filtered
const line = "Test @ symbol";
const cursor = { line: 0, ch: 7 };
const beforeCursor = line.substring(0, cursor.ch);

console.log('Before cursor:', beforeCursor);
console.log('Is part of word check:', plugin.symbolDetector.testSymbolDetection(line, cursor.ch));
```

## Expected Debug Output

When working correctly, you should see:

1. **On typing @**:
```
[FlowAI] Keyup event {key: "@", isEnabled: true}
[FlowAI] Trigger key detected @
[FlowAI] Checking for symbol {isEnabled: true}
[FlowAI] Current cursor position {line: 0, ch: 6}
[FlowAI] Current line text "Test @ "
[FlowAI] Text analysis {beforeCursor: "Test @", afterCursor: " "}
[FlowAI] Symbol match check {symbolMatch: ["@"], beforeCursor: "Test @"}
[FlowAI] Symbol found @
[FlowAI] Symbol detected - emitting event {symbol: "@", position: {line: 0, ch: 6}}
[FlowAI] Symbol detection event received {symbol: "@", position: {line: 0, ch: 6}}
[FlowAI] Handling symbol detected event {symbol: "@", position: {line: 0, ch: 6}}
[FlowAI] Opening dialog for symbol {symbol: "@", position: {line: 0, ch: 6}}
```

## If Nothing Works

1. **Check for JavaScript errors** in console
2. **Verify plugin is enabled** in community plugins
3. **Try reinstalling** the plugin
4. **Check Obsidian version** compatibility
5. **Test in a new vault** with only FlowAI plugin

## Quick Fix Commands

If you need to force it to work:

```javascript
// Nuclear option - force everything
plugin.settings.behavior.enableSymbolDetection = true;
plugin.settings.behavior.symbolDetectionDelay = 300;
plugin.symbolDetector.updateSettings(plugin.settings);
plugin.symbolDetector.resetPosition();

// Register events again
plugin.registerEvents();

// Test with manual trigger
setTimeout(() => {
  plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);
}, 1000);
```

## Reporting Results

After running these tests, report:
1. What debug messages you see (or don't see)
2. Results of the test commands
3. Any error messages in console
4. Your Obsidian version and plugin version
5. Whether symbol detection was working before the recent changes