# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

FlowAI is an AI-enhanced note-taking plugin for Obsidian that implements symbol-driven AI interactions. This is currently a design specification document (not yet implemented code).

## Key Architecture Patterns

### 1. Symbol-Driven Interaction Pattern
- `@` symbol triggers text continuation
- `#` symbol triggers text rewriting
- Real-time symbol detection via keyboard event listeners
- Context-aware dialog positioning at cursor location

### 2. Provider Adapter Pattern
- Unified interface for multiple AI providers (OpenAI, Gemini, Doubao, Kimi)
- Extensible architecture for custom API providers
- Model assignment system for different use cases (text, image, vision)

### 3. Stream Processing Engine
- Server-Sent Events (SSE) for real-time AI response streaming
- Typewriter effect with configurable character insertion speed (30-100ms)
- Fallback mechanisms for provider failures

### 4. Context Management System
- Note file selection via `[[note]]` syntax
- Folder-based knowledge base integration
- Context window management with intelligent truncation

## Core Module Structure

```
FlowAIPlugin/
├── core/
│   ├── FlowAIEventManager.ts      # Symbol detection & keyboard events
│   ├── DialogManager.ts           # Floating dialog lifecycle
│   ├── StreamManager.ts           # SSE stream handling
│   └── ProviderManager.ts         # AI provider adapters
├── ui/
│   ├── FlowAIDialog.ts            # Main dialog component
│   ├── NotePicker.ts              # Note selection interface
│   └── components/                # Reusable UI components
├── providers/
│   ├── OpenAIAdapter.ts
│   ├── GeminiAdapter.ts
│   ├── DoubaoAdapter.ts
│   ├── KimiAdapter.ts
│   └── CustomAPIAdapter.ts
├── types/
│   ├── interfaces.ts              # Core TypeScript interfaces
│   └── configs.ts                 # Configuration types
└── utils/
    ├── secureStorage.ts           # Encrypted API key storage
    ├── contentProcessor.ts        # Text processing utilities
    └── contextBuilder.ts          # Context assembly logic
```

## Key Technical Interfaces

### AI Request Structure
```typescript
interface AIRequest {
  prompt: string;
  context: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  images?: File[];
  noteContext?: TFile[];
  folderContext?: TFolder;
}
```

### Provider Configuration
```typescript
interface ProviderConfig {
  id: string;
  name: string;
  type: 'openai' | 'gemini' | 'doubao' | 'kimi' | 'custom';
  apiKey: string;
  baseUrl: string;
  models: ModelConfig[];
  enabled: boolean;
}
```

## Development Commands

Since this is currently a design specification, there are no build/test commands yet. When implementing:

1. **TypeScript Compilation**: `tsc` or `npm run build`
2. **Obsidian Plugin Development**: Use `npm run dev` for hot reload
3. **Testing**: Implement unit tests for provider adapters and stream processing
4. **Linting**: Configure ESLint for TypeScript/Obsidian APIs

## Security Considerations

- API keys must be encrypted using Electron's `safeStorage` API
- Implement proper CORS handling for different AI providers
- Validate and sanitize user inputs before sending to AI providers
- Implement rate limiting and request queuing

## UI/UX Design Principles

- **In-context design**: Dialogs appear at cursor position without disrupting flow
- **Glass-morphism styling**: `backdrop-filter: blur(10px)` with transparency
- **Responsive layout**: Auto-resizing textarea with smooth animations
- **Keyboard navigation**: `Ctrl+Enter` to submit, `Escape` to cancel

## Provider Integration Notes

- Each provider adapter must implement the `AIStreamProvider` interface
- Handle provider-specific error responses and rate limits
- Implement fallback logic when primary provider fails
- Support both streaming and non-streaming response modes

## Configuration Management

- Settings stored in Obsidian's plugin data system
- Encrypted storage for sensitive data (API keys)
- Support for custom provider configurations
- Model assignment per use case (text/image/vision)

## Performance Optimizations

- Debounce symbol detection (300ms) to prevent duplicate triggers
- Implement virtual scrolling for large context selections
- Cache provider models list to reduce API calls
- Use Web Workers for heavy text processing tasks

## Error Handling Strategy

- Graceful degradation when AI providers are unavailable
- User-friendly error messages with retry options
- Logging system for debugging provider issues
- Fallback to alternative providers on failure

## Testing Considerations

- Mock AI provider responses for unit tests
- Test symbol detection across different editor states
- Validate stream processing with various response formats
- Test context assembly with nested folder structures