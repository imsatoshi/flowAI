# FlowAI Obsidian Plugin - AI Agent Reference

## Project Overview

FlowAI is an AI-enhanced note-taking plugin for Obsidian that provides intelligent text generation, rewriting, and analysis through symbol-driven interactions. The plugin supports multiple AI providers (OpenAI, Doubao, Kimi) and features real-time streaming responses with a typewriter effect.

**Key Philosophy**: "In-context" symbol-driven design that makes AI capabilities flow naturally like "thoughts in the brain" rather than external tools.

## Technology Stack

- **Language**: TypeScript (strict mode)
- **Build System**: esbuild for bundling
- **Testing**: Jest with jsdom environment
- **Code Quality**: ESLint + Prettier
- **Package Manager**: npm
- **Target Platform**: Obsidian (Electron-based)

## Project Structure

```
src/
├── core/                 # Core plugin functionality
│   ├── PluginContext.ts  # Dependency injection context
│   ├── EventBus.ts       # Centralized event system
│   ├── ConfigurationManager.ts # Settings management
│   ├── SymbolDetector.ts # Symbol detection logic
│   └── ServiceRegistry.ts # Service registration
├── providers/            # AI provider implementations
│   ├── AIStreamProvider.ts     # Base provider interface
│   ├── OpenAIProvider.ts       # OpenAI implementation
│   ├── DoubaoProvider.ts       # Doubao implementation
│   ├── KimiProvider.ts         # Kimi implementation
│   └── CustomProvider.ts       # Custom API support
├── services/             # Business logic services
│   ├── ProviderManager.ts      # Provider management
│   ├── StreamProcessor.ts      # Stream processing
│   └── ContextManager.ts       # Context building
├── ui/                   # User interface components
│   ├── FlowAIDialog.ts   # Main dialog component
│   ├── SettingsTab.ts    # Settings interface
│   └── various modals    # Provider/model management
├── utils/                # Utility functions
│   ├── Logger.ts         # Logging system
│   └── SecureStorage.ts  # Encrypted API key storage
├── types/                # TypeScript type definitions
└── __tests__/           # Unit tests
```

## Build and Development Commands

```bash
# Development with hot reload
npm run dev

# Production build
npm run build

# Type checking
npm run type-check

# Code quality
npm run lint           # Check code style
npm run lint:fix       # Fix linting issues
npm run format         # Format code
npm run format:check   # Check formatting

# Testing
npm test               # Run all tests
npm run test:watch     # Watch mode
npm run test:coverage  # Coverage report

# Version management
npm run version        # Bump version and update manifests
```

## Architecture Patterns

### 1. Event-Driven Architecture
- Centralized event bus for loose coupling
- Type-safe events with TypeScript
- Async event handlers support

```typescript
// Emit event
eventBus.emit('symbol-detected', { symbol: '@', position: cursor });

// Listen to event
eventBus.on('symbol-detected', (data) => {
  // Handle event
});
```

### 2. Dependency Injection
- Service registry pattern for clean dependency management
- Singleton and transient service lifetimes
- Type-safe service resolution

### 3. Provider Pattern
- Abstract base class for all AI providers
- Unified interface for different AI services
- Easy extensibility for new providers

### 4. Symbol Detection System
- Real-time monitoring of editor input
- `@` trigger for text continuation
- `#` trigger for text rewriting
- Context-aware dialog positioning

## Key Features Implementation

### Symbol Detection
- Monitors editor changes and key events
- Validates cursor position and context
- Triggers appropriate AI dialogs
- Supports both `@` and `#` symbols

### Streaming Responses
- Real-time AI response processing
- Typewriter effect with configurable speed
- Automatic stream cleanup and cancellation
- Error handling with user notifications

### Context Management
- Note context inclusion via `[[note name]]` syntax
- Folder context for knowledge base building
- Image context for multimodal AI
- Cursor context for surrounding text

### Security Features
- API key encryption using Electron's `safeStorage`
- Secure communication (HTTPS only)
- Input validation and sanitization
- Safe error messages without sensitive data

## Testing Strategy

### Unit Tests
- Service isolation with mocks
- Event system testing
- Provider interface validation
- Error handling verification

### Integration Tests
- End-to-end symbol detection
- Provider API integration
- Stream processing validation
- UI component testing

### Test Patterns
```typescript
describe('ServiceName', () => {
  let service: ServiceName;
  
  beforeEach(() => {
    service = new ServiceName();
  });
  
  it('should handle success case', async () => {
    const result = await service.operation();
    expect(result).toEqual(expected);
  });
  
  it('should handle errors gracefully', async () => {
    await expect(service.invalidOperation()).rejects.toThrow();
  });
});
```

## Code Style Guidelines

### TypeScript Configuration
- Strict mode enabled
- Explicit return types required
- No unused parameters/locals
- No implicit returns
- Exact optional property types

### Naming Conventions
- Classes: PascalCase (`SymbolDetector`)
- Functions: camelCase (`createProvider`)
- Constants: UPPER_SNAKE_CASE (`DEFAULT_SETTINGS`)
- Files: camelCase with descriptive names

### Error Handling
```typescript
// Custom error types
class FlowAIError extends Error {
  constructor(message: string, public code: string, public cause?: Error) {
    super(message);
  }
}

// Proper error handling
try {
  const result = await operation();
  return result;
} catch (error) {
  logger.error('Operation failed', error);
  throw new FlowAIError('User-friendly message', 'ERROR_CODE', error);
}
```

## Security Considerations

### API Key Management
- Encrypted storage when possible
- Never log API keys
- Secure transmission (HTTPS)
- User consent for storage

### Input Validation
- Sanitize all user inputs
- Validate file uploads
- Check API response formats
- Prevent XSS attacks

### Error Security
- Generic error messages to users
- Detailed logs for debugging
- No sensitive data in errors
- Rate limiting for API calls

## Development Workflow

### Adding New AI Providers
1. Extend `BaseAIProvider` class
2. Implement required methods (`createStream`, `getModels`)
3. Add provider type to type definitions
4. Update provider factory
5. Add UI configuration
6. Write comprehensive tests

### UI Component Development
- Use Obsidian's native components
- Follow glass-morphism design pattern
- Implement keyboard navigation
- Support theme adaptation
- Add proper accessibility

### Performance Optimization
- Debounce user inputs
- Cancel unnecessary streams
- Lazy load heavy components
- Optimize bundle size
- Memory leak prevention

## Common Issues and Solutions

### Plugin Not Loading
- Check Obsidian version (≥0.15.0)
- Verify plugin is enabled
- Check console for errors
- Validate manifest.json

### API Connection Issues
- Verify API key correctness
- Check provider status
- Test connection in settings
- Review rate limits

### Symbol Detection Problems
- Ensure plugin is enabled
- Check symbol detection setting
- Verify no conflicts with other plugins
- Restart Obsidian if needed

### Streaming Issues
- Check internet connection
- Verify provider supports streaming
- Try different models
- Check for API errors

## Debugging Tips

### Enable Debug Logging
```typescript
// In settings, enable advanced logging
Settings → FlowAI → Advanced → Enable Logging
```

### Common Debug Commands
```bash
# Check build output
npm run build -- --log-level=debug

# Run tests with verbose output
npm test -- --verbose

# Check types with trace
tsc --noEmit --traceResolution
```

### Browser Console
- Use Ctrl+Shift+I to open DevTools
- Check for JavaScript errors
- Monitor network requests
- Inspect DOM elements

## External Dependencies

### Runtime Dependencies
- `debounce`: Input debouncing
- `eventemitter3`: Event system

### Development Dependencies
- `esbuild`: Fast bundling
- `typescript`: Type safety
- `jest`: Testing framework
- `eslint` + `prettier`: Code quality
- `obsidian`: Plugin API types

### Peer Dependencies
- Obsidian 0.15.0+
- Modern browser with ES2020 support

## Deployment Process

### Build Steps
1. Run tests: `npm test`
2. Type check: `npm run type-check`
3. Lint code: `npm run lint`
4. Build bundle: `npm run build`
5. Update version: `npm run version`

### Release Checklist
- [ ] All tests passing
- [ ] Code quality checks pass
- [ ] Documentation updated
- [ ] Version bumped
- [ ] Manifest updated
- [ ] Release notes prepared

## Resources and References

### Documentation
- [Obsidian Plugin API](https://github.com/obsidianmd/obsidian-api)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [esbuild Documentation](https://esbuild.github.io/)

### Community
- [Obsidian Community](https://forum.obsidian.md/)
- [GitHub Repository](https://github.com/flowai-team/flowai-obsidian)
- [Issue Tracker](https://github.com/flowai-team/flowai-obsidian/issues)

---

*This document is intended for AI coding agents working on the FlowAI project. For user documentation, please refer to README.md and other documentation files.*