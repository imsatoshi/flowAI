# Contributing to FlowAI

Thank you for your interest in contributing to FlowAI! This document provides guidelines and information for contributors.

## 🚀 Getting Started

### Prerequisites

- Node.js 16+
- npm or yarn
- Obsidian 0.15.0+
- TypeScript knowledge
- Understanding of async/await and promises

### Development Setup

1. Fork the repository
2. Clone your fork:
   ```bash
   git clone https://github.com/YOUR_USERNAME/flowai-obsidian.git
   cd flowai-obsidian
   ```

3. Install dependencies:
   ```bash
   npm install
   ```

4. Start development mode:
   ```bash
   npm run dev
   ```

5. Link to your Obsidian vault for testing:
   ```bash
   # Create symlink to your vault's plugins folder
   ln -s $(pwd) /path/to/your/vault/.obsidian/plugins/flowai-plugin
   ```

## 📋 Development Guidelines

### Code Style

We use ESLint and Prettier for code formatting:

```bash
# Check code style
npm run lint

# Fix code style issues
npm run lint:fix

# Format code
npm run format
```

### TypeScript Guidelines

- Use strict TypeScript configuration
- Define explicit return types for functions
- Use proper error types and handling
- Leverage TypeScript's type system for safety

```typescript
// Good
function processRequest(request: AIRequest): Promise<AIResult> {
  // Implementation
}

// Avoid
function processRequest(request: any) {
  // Implementation
}
```

### Architecture Patterns

#### Dependency Injection
Use the service registry pattern:

```typescript
// Register service
serviceRegistry.register<IProviderManager>(
  'ProviderManager',
  ProviderManager,
  { singleton: true }
);

// Resolve service
const providerManager = serviceRegistry.resolve<IProviderManager>('ProviderManager');
```

#### Event-Driven Architecture
Use the centralized event bus:

```typescript
// Emit event
eventBus.emit('symbol-detected', { symbol: '@', position: cursor });

// Listen to event
const unsubscribe = eventBus.on('symbol-detected', (data) => {
  // Handle event
});

// Clean up
unsubscribe();
```

### Provider Implementation

When adding new AI providers:

1. Extend `BaseAIProvider`:
```typescript
export class NewProvider extends BaseAIProvider {
  async createStream(request: AIRequest): Promise<ReadableStream<Uint8Array>> {
    // Implementation
  }

  async getModels(): Promise<ModelInfo[]> {
    // Implementation
  }
}
```

2. Register in `ProviderFactory`:
```typescript
// In ProviderFactory
case 'new-provider':
  return new NewProvider(config);
```

3. Add provider type to types
4. Update settings UI
5. Add comprehensive tests

### Error Handling

Use custom error types:

```typescript
// Good
try {
  const result = await provider.createStream(request);
} catch (error) {
  if (error instanceof ProviderError) {
    // Handle provider-specific errors
  } else {
    throw new FlowAIError('Unexpected error', 'UNKNOWN_ERROR', error);
  }
}
```

## 🧪 Testing

### Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- EventBus.test.ts
```

### Writing Tests

Follow these patterns for testing:

```typescript
describe('MyService', () => {
  let service: MyService;

  beforeEach(() => {
    service = new MyService();
  });

  afterEach(() => {
    // Clean up
  });

  it('should handle success case', () => {
    const result = service.doSomething();
    expect(result).toBe(expectedValue);
  });

  it('should handle error case', () => {
    expect(() => service.doSomethingInvalid()).toThrow(Error);
  });

  it('should handle async operations', async () => {
    const result = await service.doSomethingAsync();
    expect(result).toBe(expectedValue);
  });
});
```

### Mocking

Use Jest mocks appropriately:

```typescript
// Mock external dependencies
jest.mock('@/utils/Logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock functions
const mockCallback = jest.fn();

// Mock return values
jest.fn().mockReturnValue('mocked-value');
jest.fn().mockResolvedValue('mocked-async-value');
```

## 📝 Commit Guidelines

### Commit Message Format

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>[<optional scope>]: <description>

[optional body]

[optional footer(s)]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes
- `refactor`: Code refactoring
- `test`: Test changes
- `chore`: Maintenance tasks

Examples:
```
feat: add support for GPT-4 vision model
fix: resolve stream processing memory leak
docs: update API documentation
refactor: improve provider factory pattern
test: add unit tests for SymbolDetector
```

### Commit Size

- Keep commits focused and atomic
- Each commit should represent one logical change
- Avoid large commits that are hard to review

## 🔄 Pull Request Process

### Before Submitting

1. **Sync with main branch**:
   ```bash
   git fetch upstream
   git rebase upstream/main
   ```

2. **Run quality checks**:
   ```bash
   npm run lint
   npm run type-check
   npm test
   ```

3. **Update documentation** if needed

### PR Template

Use this template for pull requests:

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Unit tests pass
- [ ] Integration tests pass
- [ ] Manual testing completed

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Documentation updated
- [ ] Tests added/updated
```

### Review Process

1. All PRs require at least one review
2. Address review feedback promptly
3. Keep PRs focused and reasonably sized
4. Ensure CI checks pass

## 🏗️ Project Architecture

### Core Components

```
src/
├── core/           # Core plugin functionality
├── providers/      # AI provider implementations
├── services/       # Business logic services
├── ui/            # User interface components
├── utils/         # Utility functions
└── types/         # TypeScript definitions
```

### Key Design Patterns

1. **Dependency Injection**: Clean service management
2. **Event-Driven Architecture**: Loose coupling between components
3. **Provider Pattern**: Unified interface for AI services
4. **Observer Pattern**: Reactive UI updates
5. **Factory Pattern**: Dynamic provider creation

### Data Flow

```
User Input → SymbolDetector → EventBus → FlowAIDialog → ProviderManager
    ↓
StreamProcessor → ContextManager → AI Provider → Response Stream
    ↓
Editor Integration → Real-time Updates
```

## 🚨 Common Pitfalls

### Memory Management

- Always clean up event listeners
- Cancel streams when no longer needed
- Clear timeouts and intervals

```typescript
// Good
global.setTimeout(() => {
  // Do something
}, 1000);

// Better - with cleanup
const timeoutId = global.setTimeout(() => {
  // Do something
}, 1000);

// Clean up
return () => clearTimeout(timeoutId);
```

### Async/Await

- Always handle promise rejections
- Use try-catch for async operations
- Avoid unhandled promise rejections

```typescript
// Good
try {
  const result = await asyncOperation();
  return result;
} catch (error) {
  logger.error('Operation failed', error);
  throw new FlowAIError('Operation failed', 'OPERATION_ERROR', error);
}
```

### Type Safety

- Use strict TypeScript configuration
- Define explicit return types
- Avoid `any` type
- Use proper null checking

## 📚 Resources

### Documentation
- [Obsidian Plugin API](https://github.com/obsidianmd/obsidian-api)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Jest Documentation](https://jestjs.io/docs/getting-started)

### Tools
- [Obsidian Plugin Template](https://github.com/obsidianmd/obsidian-sample-plugin)
- [TypeScript ESLint](https://typescript-eslint.io/)
- [Prettier](https://prettier.io/)

## ❓ Getting Help

### Community
- [Obsidian Community](https://forum.obsidian.md/)
- [GitHub Discussions](https://github.com/flowai-team/flowai-obsidian/discussions)

### Issues
- Check existing [issues](https://github.com/flowai-team/flowai-obsidian/issues)
- Create new issue with detailed description
- Include steps to reproduce
- Add relevant logs and screenshots

## 🎯 Release Process

1. Update version in `package.json`
2. Run `npm run version` to update manifest
3. Create release notes
4. Tag release with version
5. Build release artifacts
6. Create GitHub release

---

Thank you for contributing to FlowAI! 🎉 Your contributions help make AI-powered note-taking better for everyone. If you have questions, feel free to reach out through GitHub issues or discussions. Happy coding! ✨

## 📄 License

By contributing to FlowAI, you agree that your contributions will be licensed under the MIT License. You retain copyright to your contributions, but grant a license to the project and its users. See [LICENSE](LICENSE) for details. Happy coding! ✨