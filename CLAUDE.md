# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Status

FlowAI is an AI-enhanced note-taking plugin for Obsidian implementing symbol-driven AI interactions. The codebase is **substantially implemented** but currently has **TypeScript compilation errors** that prevent building.

## Common Development Commands

### Build and Development
```bash
npm run dev              # Development mode with hot reload (esbuild)
npm run build            # Production build
npm run build:dev        # Development build
npm run type-check       # TypeScript type checking (currently shows 50+ errors)
```

### Code Quality
```bash
npm run lint             # ESLint code linting (needs TypeScript parser fix)
npm run lint:fix         # Auto-fix linting issues
npm run format           # Prettier code formatting
npm run format:check     # Check formatting without changes
```

### Testing
```bash
npm run test             # Run Jest tests
npm run test:watch       # Run tests in watch mode
npm run test:coverage    # Generate coverage report
```

### Run Single Test
```bash
npm test -- ConfigurationManager.test.ts  # Run specific test file
npm test -- --testNamePattern="should emit event"  # Run tests matching pattern
```

## High-Level Architecture

### Core Module Pattern
The plugin uses a **dependency injection pattern** with service factories:

```typescript
// main.ts - Service initialization
this.configManager = createConfigurationManager(this.app, this);
this.providerManager = createProviderManager(this.configManager);
this.streamProcessor = createStreamProcessor(this.providerManager);
this.contextManager = createContextManager(this.app, this.configManager);
```

### Event-Driven Architecture
**EventBus** (`src/core/EventBus.ts`) provides loose coupling between components:
- Symbol detection events (`symbol-detected`, `symbol-cleared`)
- Provider events (`provider-added`, `provider-removed`)
- Stream events (`stream-start`, `stream-chunk`, `stream-end`, `stream-error`)
- Dialog events (`dialog-show`, `dialog-hide`)

### Provider Adapter Pattern
All AI providers extend **BaseProvider** (`src/providers/BaseProvider.ts`) and implement:
- `generateStream(request: AIRequest): Promise<ReadableStream>`
- `getModels(): Promise<ModelConfig[]>`
- Provider-specific error handling and rate limiting

### Symbol Detection System
**SymbolDetector** (`src/core/SymbolDetector.ts`) implements:
- Debounced keyboard event listening (300ms)
- `@` trigger for text continuation
- `#` trigger for text rewriting
- Context-aware dialog positioning

### Stream Processing Engine
**StreamProcessor** (`src/services/StreamProcessor.ts`) handles:
- Server-Sent Events (SSE) parsing
- Typewriter effect with configurable speed (30-100ms)
- Multi-provider fallback logic
- Error recovery and retry mechanisms

## Critical Issues to Address

### 1. TypeScript Compilation Errors
The project has **50+ TypeScript errors** primarily due to:
- Strict mode settings (`exactOptionalPropertyTypes: true`)
- Missing `override` modifiers on inherited methods
- Interface mismatches in provider configurations
- Private property access issues

**Fix priority**: Run `npm run type-check` and fix all errors before building.

### 2. ESLint Configuration
Current `.eslintrc.js` uses JavaScript parser instead of TypeScript:
```javascript
// Current (incorrect)
parser: 'espree'

// Should be
parser: '@typescript-eslint/parser'
extends: ['@typescript-eslint/recommended']
```

### 3. Build Output Issues
- No compiled JavaScript files in `dist/` directory
- Only TypeScript build info files present
- Need to fix TypeScript errors first, then rebuild

## Key Technical Patterns

### Service Registration Pattern
```typescript
// ServiceRegistry provides typed service access
const services = {
  configManager: createConfigurationManager(app, plugin),
  providerManager: createProviderManager(configManager),
  // ... other services
};
```

### Context Assembly
```typescript
// ContextManager assembles note and folder context
const context = await this.contextManager.buildContext({
  noteContext: selectedNotes,
  folderContext: selectedFolder,
  imageContext: uploadedImages
});
```

### Secure Storage Pattern
```typescript
// SecureStorage handles API key encryption
const secureStorage = createSecureStorage(app);
await secureStorage.setProviderConfig(providerId, config);
const config = await secureStorage.getProviderConfig(providerId);
```

## Development Workflow

1. **Fix TypeScript errors first**: Run `npm run type-check` and resolve all issues
2. **Update ESLint config**: Switch to TypeScript parser and rules
3. **Test changes**: Use `npm run test:watch` during development
4. **Build verification**: Ensure `npm run build` produces valid output
5. **Format code**: Always run `npm run format` before committing

## Testing Strategy

- **Unit tests** for core services (ConfigurationManager, EventBus, SymbolDetector)
- **Provider tests** for each AI adapter with mocked responses
- **Integration tests** for stream processing and context assembly
- **UI tests** for dialog interactions and symbol detection

## Architecture Differences from Specification

The implemented architecture differs from the original specification in several ways:

1. **Service Factory Pattern**: Uses factory functions instead of direct class instantiation
2. **EventBus Centralization**: Single event bus instead of multiple event managers
3. **Enhanced Context System**: More sophisticated context assembly than originally specified
4. **Stream Processing**: Implemented with better error handling and fallback logic

## Performance Considerations

- **Debounced symbol detection**: 300ms delay to prevent excessive triggers
- **Virtual context loading**: Large folders are processed incrementally
- **Stream backpressure**: Proper handling of fast AI responses
- **Memory cleanup**: Event listener removal and stream abortion on plugin unload

## Security Implementation

- **API key encryption**: Uses Electron's `safeStorage` API
- **CORS handling**: Proper origin validation for different providers
- **Input sanitization**: User inputs are validated before sending to providers
- **Rate limiting**: Built into provider adapters with configurable limits