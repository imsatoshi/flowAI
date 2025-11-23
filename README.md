# FlowAI 2.0 - AI-Enhanced Note-Taking for Obsidian

FlowAI is a powerful AI-enhanced note-taking plugin for Obsidian that brings intelligent text generation, rewriting, and analysis directly into your writing workflow. With a unified symbol-driven interface and seamless integration, FlowAI transforms your note-taking experience.

## 🚀 FlowAI 2.0 - Major Redesign

FlowAI 2.0 introduces a completely redesigned architecture with:

- **Unified Trigger System**: Single `@` symbol triggers all functions
- **Four Core Modes**: Continue, Rewrite, Image Generation, Free Chat
- **Smart Mode Detection**: Automatically detects context and switches modes
- **Enhanced Context System**: Note and folder integration with `@` picker
- **Modern UI**: Glass-morphism design with mode switching buttons
- **Multiple AI Providers**: OpenAI, Gemini, Doubao, Kimi, and custom APIs

## ✨ Key Features

### 🎯 Core AI Functions
- **Smart Text Continuation** (`@` trigger) - AI continues your text naturally
- **Intelligent Text Rewriting** (auto-detected with selection) - Rewrite, polish, translate
- **Image Generation** - Generate images from text descriptions
- **Image Recognition** - Analyze and extract information from images
- **Free Chat Mode** - General AI conversation with context

### 🧠 Advanced Capabilities
- **Context-Aware AI** - Uses your notes and folders as context
- **Multiple AI Providers** - Support for OpenAI, Gemini, Doubao, Kimi, and custom APIs
- **Streaming Responses** - Real-time AI responses with typewriter effect
- **Secure API Management** - Encrypted storage for API keys
- **Customizable Prompts** - Configure prompts for each mode

### 🎨 Seamless Integration
- **Unified Symbol Interface** - Natural `@` trigger for all functions
- **Smart Mode Detection** - Automatically switches between continue/rewrite based on selection
- **Floating Dialog** - Context-aware positioning with glass-morphism design
- **Keyboard Navigation** - Full keyboard navigation support
- **Right-Click Menu** - Quick access to FlowAI functions

## 🚀 Quick Start

### Installation

1. Download the latest release from the [releases page](https://github.com/flowai-team/flowai-obsidian/releases)
2. Extract to your Obsidian vault's `.obsidian/plugins/` folder
3. Enable the plugin in Obsidian's community plugins settings
4. Configure your AI providers in Settings → FlowAI

### Basic Usage

1. **Text Continuation**: Type `@` in your note, enter instructions, press Enter
2. **Text Rewriting**: Select text, type `@`, enter rewrite instructions, press Enter
3. **Image Generation**: Type `@` then switch to "生成图片" mode
4. **Free Chat**: Type `@` then switch to "自由对话" mode

### Context Features

- **Note Context**: Type `@` in dialog input to select specific notes
- **Folder Context**: Click 📁 button to include entire folders as knowledge base
- **Image Context**: Upload images for analysis alongside text

## ⚙️ Configuration

### Supported AI Providers

| Provider | Text Generation | Image Generation | Vision | Streaming |
|----------|----------------|------------------|---------|-----------|
| OpenAI   | ✅             | ✅              | ✅     | ✅        |
| Gemini   | ✅             | ✅              | ✅     | ✅        |
| Doubao   | ✅             | ❌              | ✅     | ✅        |
| Kimi     | ✅             | ❌              | ✅     | ✅        |
| Custom   | ✅             | Depends         | Depends| Depends   |

### Settings Structure

FlowAI 2.0 uses a comprehensive settings system:

```typescript
interface FlowAIPluginSettings {
  version: string;
  trigger: TriggerConfig;           // @ symbol configuration
  providers: ProviderConfig[];      // AI provider settings
  modelAssignment: ModelAssignment; // Model assignments per task
  modes: {
    continue: ContinueConfig;       // Text continuation settings
    rewrite: RewriteConfig;         // Text rewriting settings
    imageGen: ImageGenConfig;       // Image generation settings
    freeChat: FreeChatConfig;       // Free chat settings
  };
  context: {
    notePicker: NotePickerConfig;   // Note selection settings
    folderPicker: FolderPickerConfig; // Folder selection settings
  };
  ui: UIConfig;                     // Interface settings
}
```

## 🏗️ Architecture

### Core Components

```
FlowAIPlugin/
├── core/
│   ├── ModeSystem.ts          # Four-mode system controller
│   ├── DialogManager.ts       # Unified dialog management
│   ├── SymbolDetector.ts      # @ symbol detection
│   └── EventBus.ts            # Event system
├── services/
│   ├── ContextManager.ts      # Note/folder context extraction
│   ├── ProviderManager.ts     # AI provider management
│   └── StreamProcessor.ts     # Response streaming
├── providers/
│   ├── BaseProvider.ts        # Abstract provider interface
│   ├── OpenAIProvider.ts      # OpenAI implementation
│   ├── GeminiProvider.ts      # Gemini implementation
│   ├── DoubaoProvider.ts      # Doubao implementation
│   ├── KimiProvider.ts        # Kimi implementation
│   └── CustomProvider.ts      # Custom API support
├── ui/
│   ├── FlowAIDialog.ts        # Main dialog component
│   ├── SettingsTab.ts         # Settings interface
│   ├── NotePickerModal.ts     # Note selection modal
│   └── FolderPickerModal.ts   # Folder selection modal
└── types/
    └── index.ts               # TypeScript interfaces
```

### Four Core Modes

1. **Continue Mode**: Extends text naturally using context before cursor
2. **Rewrite Mode**: Rewrites selected text with accept/reject UI
3. **Image Gen Mode**: Generates images from text descriptions
4. **Free Chat Mode**: General AI conversation with full context support

### Unified Trigger System

The `@` symbol serves as the universal trigger:
- No selection → Continue mode (default)
- Text selected → Rewrite mode
- Manual mode switching available in dialog

### Context System

- **Cursor Context**: Text before cursor position
- **Selected Context**: Currently selected text
- **Note Context**: Content from selected note files
- **Folder Context**: Content from folder and subfolders

## 🛠️ Development

### Prerequisites

- Node.js 16+
- npm or yarn
- Obsidian app for testing

### Setup

```bash
# Clone the repository
git clone https://github.com/flowai-team/flowai-obsidian.git
cd flowai-obsidian

# Install dependencies
npm install

# Start development mode
npm run dev

# Build for production
npm run build

# Run tests
npm test

# Type checking
npm run type-check
```

### Development Commands

```bash
npm run dev              # Development mode with hot reload
npm run build            # Production build
npm run build:dev        # Development build
npm run type-check       # TypeScript type checking
npm run lint             # ESLint code linting
npm run lint:fix         # Auto-fix linting issues
npm run format           # Prettier code formatting
npm run test             # Run Jest tests
npm run test:watch       # Run tests in watch mode
npm run test:coverage    # Generate coverage report
```

### Project Structure

```
/Users/zhangjiawei/Documents/flowAI/
├── src/                          # Source code
│   ├── core/                     # Core functionality
│   ├── providers/                # AI provider implementations
│   ├── services/                 # Business logic services
│   ├── ui/                       # User interface components
│   ├── types/                    # TypeScript type definitions
│   ├── utils/                    # Utility functions
│   └── main.ts                   # Main plugin entry point
├── __tests__/                    # Test files
├── dist/                         # Build output
├── docs/                         # Documentation
└── Configuration files
```

## 🔧 API Reference

### Public Methods

```typescript
// Main plugin instance
const flowai = app.plugins.plugins['flowai-plugin'];

// Get settings
const settings = flowai.getSettings();

// Get provider manager
const providerManager = flowai.getProviderManager();

// Get mode system
const modeSystem = flowai.getModeSystem();

// Get dialog manager
const dialogManager = flowai.getDialogManager();

// Update settings
await flowai.updateSettings({
  trigger: { defaultSymbol: '@' }
});
```

### Event System

FlowAI uses an event-driven architecture:

```typescript
// Listen for dialog events
eventBus.on('dialog-submitted', (data) => {
  console.log('Dialog submitted', data);
});

// Listen for mode execution events
eventBus.on('mode-execution-started', (data) => {
  console.log('Mode execution started', data);
});

// Listen for stream events
eventBus.on('stream-chunk', (data) => {
  console.log('Stream chunk received', data.chunk);
});
```

## 🧪 Testing

The project includes comprehensive test coverage:

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm run test:coverage

# Run specific test file
npm test -- ConfigurationManager.test.ts

# Run tests matching pattern
npm test -- --testNamePattern="should emit event"
```

## 🚀 Deployment

### Building for Release

```bash
# Clean build
npm run build

# Version bump (updates manifest.json and versions.json)
npm run version

# Create release package
# Files will be in dist/ directory
```

### Installation from Source

1. Build the plugin: `npm run build`
2. Copy `dist/main.js`, `dist/manifest.json`, and `dist/styles.css` to your vault's plugins folder
3. Enable the plugin in Obsidian settings

## 📋 Troubleshooting

### Common Issues

**Plugin not loading:**
- Check browser console for errors
- Verify manifest.json is present
- Ensure all dependencies are installed

**AI providers not working:**
- Verify API keys are configured
- Check network connectivity
- Review provider-specific error messages

**Symbol detection not working:**
- Ensure detection is enabled in settings
- Check if cursor is in valid context (not in code blocks)
- Verify hotkey configuration

### Debug Mode

Enable debug logging in settings to see detailed logs:

```typescript
// Enable debug mode
this.settings.behavior.enableLogging = true;
```

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Development Workflow

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new features
5. Run tests and linting
6. Submit a pull request

### Code Style

- Use TypeScript with strict mode
- Follow existing code patterns
- Add JSDoc comments for public methods
- Keep functions focused and small
- Write comprehensive tests

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Obsidian team for the amazing note-taking platform
- All AI providers for their APIs
- Contributors and users of FlowAI
- The Obsidian plugin development community

## 📞 Support

- 📖 [Documentation](https://github.com/flowai-team/flowai-obsidian/wiki)
- 🐛 [Issue Tracker](https://github.com/flowai-team/flowai-obsidian/issues)
- 💬 [Discussions](https://github.com/flowai-team/flowai-obsidian/discussions)
- 📧 Email: support@flowai.dev

## 🔄 Changelog

See [CHANGELOG.md](CHANGELOG.md) for version history and updates.

---

**FlowAI** - Making AI-powered writing seamless and intuitive in Obsidian. ✨