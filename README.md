# FlowAI - AI-Enhanced Note-Taking for Obsidian

FlowAI is a powerful AI-enhanced note-taking plugin for Obsidian that brings intelligent text generation, rewriting, and analysis directly into your writing workflow. With symbol-driven interactions and seamless integration, FlowAI transforms your note-taking experience.

## ✨ Features

### 🚀 Core AI Functions
- **Smart Text Continuation** (`@` trigger) - AI continues your text naturally
- **Intelligent Text Rewriting** (`#` trigger) - Rewrite, polish, translate, or summarize
- **Image Generation** - Generate images from text descriptions
- **Image Recognition** - Analyze and extract information from images

### 🎯 Advanced Capabilities
- **Context-Aware AI** - Uses your notes and folders as context
- **Multiple AI Providers** - Support for OpenAI, Gemini, Doubao, Kimi, and custom APIs
- **Streaming Responses** - Real-time AI responses with typewriter effect
- **Secure API Management** - Encrypted storage for API keys
- **Customizable Prompts** - Create and manage your own prompt templates

### 🎨 Seamless Integration
- **Symbol-Driven Interface** - Natural `@` and `#` triggers
- **Floating Dialog** - Context-aware positioning with glass-morphism design
- **Keyboard Shortcuts** - Full keyboard navigation support
- **Theme Integration** - Adapts to your Obsidian theme

## 🚀 Quick Start

### Installation

1. Download the latest release from the [releases page](https://github.com/flowai-team/flowai-obsidian/releases)
2. Extract to your Obsidian vault's `.obsidian/plugins/` folder
3. Enable the plugin in Obsidian's community plugins settings
4. Configure your AI providers in Settings → FlowAI

### Basic Usage

1. **Text Continuation**: Type `@` in your note, enter instructions, press Enter
2. **Text Rewriting**: Select text, type `#`, enter rewrite instructions, press Enter
3. **Image Generation**: Type `@generate image: your description`
4. **Image Recognition**: Paste an image, type `@analyze this image`

### Context Features

- **Note Context**: Type `@[[Note Name]]` to include specific notes as context
- **Folder Context**: Click 📁 button to include entire folders as knowledge base
- **Image Context**: Upload images for analysis alongside text

## ⚙️ Configuration

### Supported AI Providers

#### OpenAI
- **Models**: GPT-4, GPT-4 Turbo, GPT-3.5 Turbo
- **Features**: Text generation, image recognition, streaming
- **Setup**: Get API key from [OpenAI Platform](https://platform.openai.com)

#### Doubao (豆包)
- **Models**: Doubao Pro 32K, Doubao Pro 128K, Doubao Vision
- **Features**: Text generation, image recognition, Chinese optimization
- **Setup**: Get API key from [Volcano Engine](https://www.volcengine.com/)

#### Kimi (月之暗面)
- **Models**: Moonshot V1 8K, Moonshot V1 32K, Moonshot V1 128K
- **Features**: Long context support, Chinese optimization
- **Setup**: Get API key from [Moonshot AI](https://www.moonshot.cn/)

#### Custom APIs
- **Support**: Any OpenAI-compatible API
- **Setup**: Configure base URL and API key

### Model Assignments

Assign specific models for different use cases:
- **Text Generation**: For continuation and rewriting
- **Image Generation**: For creating images from text
- **Image Recognition**: For analyzing uploaded images

## 📚 Documentation

### Core Documentation
- [INSTALL.md](INSTALL.md) - Installation and setup guide
- [DESIGN.md](DESIGN.md) - Technical design and architecture
- [MODAL_SYSTEM.md](MODAL_SYSTEM.md) - Modal system technical documentation
- [DEVELOPMENT.md](DEVELOPMENT.md) - Developer guide and debugging
- [CONTRIBUTING.md](CONTRIBUTING.md) - Guidelines for contributors

### AI Agent Reference
- [AGENTS.md](AGENTS.md) - Reference for AI coding agents

### Historical Documentation
- [docs/history/CLEANUP.md](docs/history/CLEANUP.md) - Code cleanup history
- [docs/history/DEVELOPMENT.md](docs/history/DEVELOPMENT.md) - Development process history
- [docs/history/FINAL.md](docs/history/FINAL.md) - Final summary of development

## 🛠️ Development

### Project Structure

```
src/
├── core/                 # Core plugin functionality
│   ├── PluginContext.ts  # Dependency injection context
│   ├── EventBus.ts       # Event system
│   ├── ConfigurationManager.ts # Settings management
│   └── SymbolDetector.ts # Symbol detection logic
├── providers/            # AI provider implementations
│   ├── AIStreamProvider.ts     # Base provider interface
│   ├── OpenAIProvider.ts       # OpenAI implementation
│   ├── DoubaoProvider.ts       # Doubao implementation
│   └── KimiProvider.ts         # Kimi implementation
├── services/             # Business logic services
│   ├── ProviderManager.ts      # Provider management
│   ├── StreamProcessor.ts      # Stream processing
│   └── ContextManager.ts       # Context building
├── ui/                   # User interface components
│   ├── FlowAIDialog.ts   # Main dialog component
│   ├── SettingsTab.ts    # Settings interface
│   └── styles.css        # Component styles
├── utils/                # Utility functions
│   ├── Logger.ts         # Logging system
│   └── SecureStorage.ts  # Secure storage
└── types/                # TypeScript type definitions
```

### Development Setup

```bash
# Clone the repository
git clone https://github.com/flowai-team/flowai-obsidian.git
cd flowai-obsidian

# Install dependencies
npm install

# Development mode with hot reload
npm run dev

# Build for production
npm run build

# Run tests
npm test

# Type checking
npm run type-check

# Linting
npm run lint
```

### Architecture Overview

#### Dependency Injection
- Uses service registry pattern for clean dependency management
- Services are registered and resolved through `ServiceRegistry`
- Supports singleton and transient service lifetimes

#### Event-Driven Architecture
- Centralized event bus for loose coupling
- Type-safe events with TypeScript
- Supports async event handlers

#### Provider Pattern
- Abstract base class for all AI providers
- Unified interface for different AI services
- Easy extensibility for new providers

#### Stream Processing
- Real-time streaming with proper error handling
- Typewriter effect with configurable speed
- Automatic stream cleanup and cancellation

## 🧪 Testing

### Unit Tests
```bash
npm test
```

### Integration Tests
```bash
npm run test:integration
```

### Coverage Report
```bash
npm run test:coverage
```

## 🔒 Security

- **API Key Encryption**: Uses Electron's `safeStorage` API when available
- **Secure Communication**: All API calls use HTTPS
- **Input Validation**: Comprehensive input sanitization
- **Error Handling**: Secure error messages without sensitive data

## 🐛 Troubleshooting

### Common Issues

#### Plugin Not Loading
- Check Obsidian version compatibility (requires 0.15.0+)
- Verify plugin is enabled in community plugins
- Check console for error messages

#### API Connection Failed
- Verify API key is correct
- Check provider status and limits
- Test connection in settings

#### Symbol Detection Not Working
- Ensure plugin is enabled
- Check if symbol detection is enabled in settings
- Try restarting Obsidian

#### Streaming Issues
- Check internet connection
- Verify provider supports streaming
- Try different model assignments

### Debug Mode
Enable debug logging in settings to see detailed logs:
```
Settings → FlowAI → Advanced → Enable Logging
```

## 📚 API Reference

### Public Methods

```typescript
// Check if plugin is processing
plugin.isProcessing(): boolean

// Abort all active streams
plugin.abortAllStreams(): void

// Get current settings
plugin.getSettings(): FlowAIPluginSettings

// Get configuration manager
plugin.getConfigurationManager(): ConfigurationManager

// Get provider manager
plugin.getProviderManager(): ProviderManager
```

### Event System

```typescript
// Listen for events
eventBus.on('symbol-detected', (data) => {
  console.log('Symbol detected:', data);
});

// Emit events
eventBus.emit('custom-event', { data: 'value' });
```

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

### Development Guidelines

1. Follow TypeScript best practices
2. Write comprehensive tests
3. Update documentation
4. Follow code style guidelines
5. Submit pull requests with clear descriptions

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Obsidian team for the amazing platform
- All AI providers for their APIs
- Contributors and testers
- The Obsidian community

## 📞 Support

- 🐛 [Report Issues](https://github.com/flowai-team/flowai-obsidian/issues)
- 💡 [Feature Requests](https://github.com/flowai-team/flowai-obsidian/discussions)
- 📧 [Email Support](mailto:support@flowai.dev)

## 🗺️ Roadmap

### Version 1.1
- [ ] Voice input support
- [ ] PDF analysis
- [ ] Multi-language UI
- [ ] Theme marketplace

### Version 2.0
- [ ] Collaborative editing
- [ ] External knowledge base integration
- [ ] Workflow automation
- [ ] Plugin API for extensions

### Version 3.0
- [ ] Edge AI model support
- [ ] Biometric authentication
- [ ] AR integration
- [ ] Blockchain content verification

---

**FlowAI** - Making AI-powered note-taking accessible, secure, and delightful. ✨