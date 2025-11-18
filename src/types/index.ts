import type { Editor, EditorPosition, TFile, TFolder, Plugin, Modal } from 'obsidian';
import type { ProviderManager } from '@/services/ProviderManager';

// Core Types
export interface FlowAIPluginSettings {
  version: string;
  providers: ProviderConfig[];
  modelAssignment: ModelAssignment;
  prompts: PromptLibrary;
  shortcuts: ShortcutConfig;
  behavior: BehaviorConfig;
  ui: UIConfig;
}

export interface ProviderConfig {
  id: string;
  name: string;
  type: 'openai' | 'gemini' | 'doubao' | 'kimi' | 'custom';
  apiKey: string;
  baseUrl: string;
  models: ModelConfig[];
  enabled: boolean;
  isCustom: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface ModelConfig {
  id: string;
  name: string;
  type: 'text' | 'image' | 'vision' | 'multimodal';
  contextLength: number;
  supportsImages: boolean;
  supportsStreaming: boolean;
  maxTokens: number;
  temperature?: number;
  description?: string;
}

export interface ModelAssignment {
  text: {
    providerId: string;
    modelId: string;
  };
  image: {
    providerId: string;
    modelId: string;
  };
  vision: {
    providerId: string;
    modelId: string;
  };
}

export interface PromptLibrary {
  items: PromptItem[];
  customPrompts: CustomPrompt[];
}

export interface PromptItem {
  id: string;
  name: string;
  prompt: string;
  category: 'polish' | 'translate' | 'summarize' | 'custom';
  hotkey?: string;
}

export interface CustomPrompt {
  id: string;
  name: string;
  prompt: string;
  createdAt: number;
  updatedAt: number;
}

export interface ShortcutConfig {
  continueText: string;
  rewriteText: string;
  generateImage: string;
  recognizeImage: string;
}

export interface BehaviorConfig {
  autoSave: boolean;
  streamingBehavior: 'typewriter' | 'chunk';
  typewriterSpeed: number; // ms per character
  contextWindow: number;
  autoFormat: boolean;
  enableLogging: boolean;
  enableSymbolDetection?: boolean;
  symbolDetectionDelay?: number;
  enableParagraphContinuation?: boolean; // 新增：启用段落续写功能
  paragraphContextWindow?: number;       // 新增：段落上下文窗口大小
}

export interface UIConfig {
  dialogWidth: number;
  dialogMaxHeight: number;
  animation: 'fade' | 'slide' | 'none';
  theme: 'auto' | 'light' | 'dark';
  showPreview: boolean;
}

// Provider Types
export interface AIStreamProvider {
  createStream(request: AIRequest): Promise<ReadableStream<Uint8Array>>;
  cancelStream(streamId: string): Promise<void>;
  getModels(): Promise<ModelInfo[]>;
  testConnection(): Promise<boolean>;
}

export interface AIRequest {
  prompt: string;
  context: string;
  model: string;
  providerId: string;
  temperature?: number;
  maxTokens?: number;
  images?: File[] | undefined;
  noteContext?: TFile[] | undefined;
  folderContext?: TFolder | undefined;
  stream?: boolean;
}

export interface ModelInfo {
  id: string;
  name: string;
  type: 'text' | 'image' | 'vision' | 'multimodal';
  contextLength: number;
  supportsImages: boolean;
  supportsStreaming: boolean;
  maxTokens: number;
}

// UI Types
export interface DialogContext {
  trigger: '@' | '#';
  position: EditorPosition;
  selectedText?: string | undefined;
  mode: 'continue' | 'rewrite' | 'generate-image' | 'recognize-image';
  context: string;
  providerManager?: ProviderManager | undefined;
}

export interface DialogOptions {
  width?: number;
  maxHeight?: number;
  position?: 'cursor' | 'caret' | 'screen-center';
  animation?: 'fade' | 'slide' | 'none';
}

export interface StreamOptions {
  mode: 'typewriter' | 'chunk';
  speed?: number;
  onProgress?: (text: string) => void;
  onComplete?: (text: string) => void;
  onError?: (error: Error) => void;
}

// Event Types
export interface FlowAIEventMap {
  'symbol-detected': { symbol: '@' | '#'; position: EditorPosition };
  'dialog-opened': { context: DialogContext };
  'dialog-closed': { context: DialogContext };
  'request-started': { request: AIRequest };
  'request-completed': { request: AIRequest; response: string };
  'request-failed': { request: AIRequest; error: Error };
  'stream-started': { request: AIRequest };
  'stream-chunk': { chunk: string; total: string };
  'stream-completed': { text: string };
  'stream-error': { error: Error };
  'settings-changed': { settings: FlowAIPluginSettings };
}

// Result Types
export interface AIResult {
  success: boolean;
  data?: string;
  error?: Error;
  metadata?: {
    model: string;
    provider: string;
    tokensUsed?: number;
    processingTime?: number;
  };
}

export interface StreamResult {
  text: string;
  metadata?: {
    model: string;
    provider: string;
    tokensUsed?: number;
    processingTime?: number;
  };
}

// Error Types
export class FlowAIError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'FlowAIError';
  }
}

export class ProviderError extends FlowAIError {
  constructor(
    message: string,
    public provider: string,
    public statusCode?: number,
    details?: unknown,
  ) {
    super(message, 'PROVIDER_ERROR', details);
    this.name = 'ProviderError';
  }
}

export class ConfigurationError extends FlowAIError {
  constructor(message: string, details?: unknown) {
    super(message, 'CONFIGURATION_ERROR', details);
    this.name = 'ConfigurationError';
  }
}

// Utility Types
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Nullable<T> = T | null;
export type Optional<T> = T | undefined;

// Constants
export const PLUGIN_ID = 'flowai-plugin';
export const PLUGIN_NAME = 'FlowAI';

export const DEFAULT_SETTINGS: FlowAIPluginSettings = {
  version: '1.0.0',
  providers: [
    {
      id: 'openai-default',
      name: 'OpenAI',
      type: 'openai',
      apiKey: '',
      baseUrl: 'https://api.openai.com/v1',
      models: [
        {
          id: 'gpt-3.5-turbo',
          name: 'GPT-3.5 Turbo',
          type: 'text',
          contextLength: 4096,
          supportsImages: false,
          supportsStreaming: true,
          maxTokens: 2048,
          description: 'Fast and efficient GPT-3.5 model'
        },
        {
          id: 'gpt-4',
          name: 'GPT-4',
          type: 'text',
          contextLength: 8192,
          supportsImages: false,
          supportsStreaming: true,
          maxTokens: 4096,
          description: 'Most capable GPT-4 model'
        }
      ],
      enabled: false,
      isCustom: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
    {
      id: 'doubao-default',
      name: '豆包 (Doubao)',
      type: 'doubao',
      apiKey: '',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      models: [
        {
          id: 'doubao-lite-4k',
          name: '豆包 Lite 4K',
          type: 'text',
          contextLength: 4096,
          supportsImages: false,
          supportsStreaming: true,
          maxTokens: 2048,
          description: '轻量级豆包模型'
        }
      ],
      enabled: false,
      isCustom: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
  ],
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
    enableParagraphContinuation: true,   // 默认启用段落续写
    paragraphContextWindow: 1000,        // 默认段落上下文窗口
  },
  ui: {
    dialogWidth: 450,
    dialogMaxHeight: 300,
    animation: 'fade',
    theme: 'auto',
    showPreview: true,
  },
};