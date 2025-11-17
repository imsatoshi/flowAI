# FlowAI Development Guide

## 🚀 Getting Started

This guide is for developers who want to understand, debug, or contribute to the FlowAI plugin.

## 🔍 Symbol Detection System

### Overview
FlowAI uses a sophisticated symbol detection system that monitors keyboard input and editor changes to trigger AI dialogs.

### How It Works

1. **Keyboard Event Monitoring**
   ```typescript
   handleKeyup(event: KeyboardEvent, editor: Editor): void {
     if (event.key === '@' || event.key === '#') {
       this.checkForSymbol(editor);
     }
   }
   ```

2. **Editor Change Monitoring**
   ```typescript
   handleEditorChange(editor: Editor, view: MarkdownView): void {
     this.debouncedCheck(editor);
   }
   ```

3. **Symbol Validation**
   ```typescript
   private checkForSymbol(editor: Editor): void {
     const cursor = editor.getCursor();
     const line = editor.getLine(cursor.line);
     const beforeCursor = line.substring(0, cursor.ch);
     
     // Look for @ or # symbols
     const symbolMatch = beforeCursor.match(/[@#]$/);
     if (!symbolMatch) return;
   }
   ```

### Debugging Symbol Detection

If symbol detection isn't working, check these common issues:

#### 1. Verify Settings
```javascript
// In Obsidian console
const plugin = app.plugins.plugins['flowai-plugin'];
console.log('Symbol detection enabled:', plugin.symbolDetector.isEnabled());
console.log('Debounce delay:', plugin.symbolDetector.getDebounceDelay());
```

#### 2. Test Symbol Detection
```javascript
// Test with current editor
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
  const testResult = plugin.symbolDetector.testSymbolDetection("Hello @ world", 7);
  console.log('Test result:', testResult);
}
```

#### 3. Check Event Registration
```javascript
console.log('Registered events:', plugin.registeredEvents?.length || 0);
console.log('Registered DOM events:', plugin.registeredDomEvents?.length || 0);
```

### Common Issues and Solutions

#### Issue: Symbol detection not triggering
**Possible causes:**
- Symbol detection disabled in settings
- Not in source mode editor
- Symbol is part of a word (email, hashtag)

**Solutions:**
```javascript
// Force enable
plugin.settings.behavior.enableSymbolDetection = true;
plugin.symbolDetector.updateSettings(plugin.settings);

// Check mode
console.log('Editor mode:', activeView.getMode()); // Should be 'source'

// Reset position
plugin.symbolDetector.resetPosition();
```

#### Issue: Symbol detected but dialog not opening
**Debugging steps:**
```javascript
// Add comprehensive logging
plugin.symbolDetector.checkForSymbol = function(editor) {
  console.log('Symbol detection triggered');
  const cursor = editor.getCursor();
  const line = editor.getLine(cursor.line);
  console.log('Current line:', line);
  console.log('Cursor position:', cursor);
  
  // Original logic here...
};
```

## 🧪 Testing Framework

### Unit Tests
Run the test suite:
```bash
npm test
```

### Integration Tests
Test the complete flow:
```javascript
// In Obsidian console
loadScript('/path/to/verify_modal_fix.js');
```

### Manual Testing
Use the debug scripts:
- `debug_modal.js` - Modal debugging
- `test_modal_simple.js` - Simple functionality test
- `verify_modal_fix.js` - Comprehensive verification

## 🔧 Development Setup

### Prerequisites
- Node.js 16+ 
- npm or yarn
- Obsidian 0.15.0+

### Installation
```bash
# Clone the repository
git clone <repository-url>
cd flowAI

# Install dependencies
npm install

# Build the plugin
npm run build

# Run tests
npm test
```

### Development Workflow
1. Make changes to source code
2. Run `npm run build` to compile
3. Load plugin in Obsidian for testing
4. Use debug scripts for verification
5. Run test suite before committing

## 🐛 Common Debugging Scenarios

### Modal Not Visible
1. Check CSS class application
2. Verify modal element creation
3. Test with simple modal first
4. Check for JavaScript errors

### Stream Processing Errors
1. Verify provider configuration
2. Check API key validity
3. Test provider connection
4. Review error logs

### Provider Loading Issues
1. Verify provider settings
2. Check model availability
3. Test provider API endpoints
4. Validate response formats

## 📊 Performance Monitoring

### Key Metrics
- Symbol detection latency
- Modal creation time
- Stream processing speed
- Memory usage

### Monitoring Tools
Use the built-in logging system:
```typescript
logger.info('Performance metric', { metric: value });
logger.warn('Potential issue', { details: info });
logger.error('Error occurred', error);
```

## 🚀 Advanced Topics

### Custom Provider Integration
To add a new AI provider:
1. Create provider class extending `BaseAIProvider`
2. Implement required methods (`createStream`, `getModels`, `testConnection`)
3. Add provider configuration to settings
4. Update provider factory

### Theme Integration
The plugin supports Obsidian themes through CSS variables:
```css
.flowai-dialog {
  background: var(--modal-background);
  border: 1px solid var(--modal-border-color);
}
```

### Accessibility
Future improvements:
- Keyboard navigation
- Screen reader support
- High contrast mode
- Focus management

## 📚 Additional Resources

- [Obsidian Plugin Development](https://github.com/obsidianmd/obsidian-sample-plugin)
- [Obsidian API Documentation](https://github.com/obsidianmd/obsidian-api)
- [TypeScript Documentation](https://www.typescriptlang.org/docs/)
- [Jest Testing Framework](https://jestjs.io/docs/getting-started)

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on contributing to the project.

---

**Happy coding!** 🎉