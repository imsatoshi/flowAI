import type { EditorPosition, TFile, TFolder } from 'obsidian';

// Core Settings Interface - FlowAI 2.0
export interface FlowAIPluginSettings {
  version: string;

  // Trigger configuration
  trigger: TriggerConfig;

  // Provider configuration
  providers: ProviderConfig[];

  // Model assignment
  modelAssignment: ModelAssignment;

  // Mode configurations
  modes: {
    continue: ContinueConfig;
    rewrite: RewriteConfig;
    imageGen: ImageGenConfig;
    freeChat: FreeChatConfig;
    vision: VisionConfig;
  };

  // Context configuration
  context: {
    notePicker: NotePickerConfig;
    folderPicker: FolderPickerConfig;
  };

  // UI configuration
  ui: {
    dialogWidth: number;
    dialogMaxHeight: number;
    dialogPosition: 'cursor' | 'center';
    showModeIcons: boolean;
  };
}

export interface TriggerConfig {
  defaultSymbol: '@';
  customHotkey: string;
  contextMenuEnabled: boolean;
  contextMenuLabel: string;
  debounceTime: number;
}

export interface ProviderConfig {
  id: string;
  name: string;
  type: ProviderType;
  apiKey: string;
  baseUrl: string;
  models: ModelConfig[];
  enabled: boolean;
  isCustom: boolean;
}

export type ProviderType = 'openai' | 'gemini' | 'claude' | 'doubao' | 'kimi' | 'qwen' | 'custom';

export interface ModelConfig {
  id: string;
  name: string;
  type: ModelType;
  contextLength: number;
  supportsImages: boolean;
  supportsStreaming: boolean;
  maxTokens: number;
}

export type ModelType = 'text' | 'image' | 'vision' | 'multimodal';

export interface ModelAssignment {
  text: ModelAssignmentEntry;
  image: ModelAssignmentEntry;
  vision: ModelAssignmentEntry;
}

export interface ModelAssignmentEntry {
  providerId: string;
  modelId: string;
}

export enum DialogMode {
  CONTINUE = 'continue',
  REWRITE = 'rewrite',
  IMAGE_GEN = 'image',
  FREE_CHAT = 'free',
  VISION = 'vision'
}

export interface ContinueConfig {
  contextLength: number;
  contextExtractionMode: 'characters' | 'words' | 'paragraphs';
  defaultPromptTemplate: string;
  maxOutputLength: number;
  outputMode: 'stream' | 'complete';
  autoFormat: boolean;
  completeParagraph: boolean;
}

export interface RewriteConfig {
  defaultPromptTemplate: string;
  maxOutputLength: number;
  originalTextColor: string;
  newTextColor: string;
  strikethroughOriginal: boolean;
  acceptButtonText: string;
  rejectButtonText: string;
  candidateCount: number;
}

export interface ImageGenConfig {
  defaultCount: number;
  maxCount: number;
  defaultSize: '256x256' | '512x512' | '1024x1024' | '1792x1024';
  defaultQuality: 'standard' | 'hd';
  savePath: string;
  fileNamePattern: string;
  insertPosition: 'next-line' | 'cursor' | 'end';
  insertStyle: 'block' | 'inline';
  addCaption: boolean;
}

export interface VisionConfig {
  defaultPrompt: string;
  maxImages: number;
  insertPosition: 'cursor' | 'next-line' | 'end';
}

export interface FreeChatConfig {
  outputToEditor: boolean;
  outputPosition: 'cursor' | 'end' | 'selection';
  enableNoteContext: boolean;
  enableFolderContext: boolean;
  preserveHistory: boolean;
  maxHistoryLength: number;
}

export interface NotePickerConfig {
  triggerSymbol: '@';
  searchScope: 'all' | 'current-folder' | 'tags';
  multiSelect: boolean;
  maxSelections: number;
  showPreview: boolean;
  fuzzySearch: boolean;
  maxContextCharsPerNote?: number;
  maxTotalContextChars?: number;
}

export interface FolderPickerConfig {
  enabled: boolean;
  maxDepth: number;
  excludePatterns: string[];
  maxTotalSize: number;
  autoSummarize: boolean;
  maxFileChars?: number;
}

// AI Request Types
export interface AIRequest {
  model: string;
  messages?: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }>;
  prompt?: string;
  context?: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  // Context support - using noteContext and folderContext as per provider implementations
  noteContext?: TFile[];
  folderContext?: TFolder;
  images?: File[];
}

export interface TextGenRequest {
  model: string;
  prompt: string;
  context?: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
}

export interface ImageGenRequest {
  model: string;
  prompt: string;
  n?: number;
  size?: string;
  quality?: string;
}

export interface DialogSubmitData {
  mode: DialogMode;
  prompt: string;
  noteContext?: TFile[];
  folderContext?: TFolder | undefined;
  position?: EditorPosition | undefined; // 用于@符号检测的特殊位置
  options?: Record<string, any>;
}

export interface ModeExecutionOptions {
  prompt?: string | undefined;
  context?: string | undefined;
  noteContext?: TFile[] | undefined;
  folderContext?: TFolder | undefined;
  images?: File[] | undefined;
  position?: EditorPosition | undefined; // 用于@符号检测的特殊位置
  signal?: AbortSignal | undefined; // 用于支持中断操作
  [key: string]: any;
}

// Provider Interface
export interface AIProvider {
  id: string;
  name: string;
  type: ProviderType;

  // Text generation
  generateText(request: TextGenRequest): Promise<string>;
  streamText(request: TextGenRequest): Promise<ReadableStream<string>>;

  // Image generation
  generateImages(request: ImageGenRequest): Promise<Blob[]>;

  // Image analysis
  analyzeImage(image: File, prompt?: string, modelId?: string): Promise<string>;

  // Model management
  getAvailableModels(type?: ModelType): Promise<ModelInfo[]>;
  validateConnection(): Promise<boolean>;
}

export interface ModelInfo {
  id: string;
  name: string;
  type: ModelType;
  contextLength: number;
  maxTokens: number;
  supportsImages?: boolean;
  supportsStreaming?: boolean;
}

// UI Types
export interface DialogContext {
  trigger: '@' | '#';  // Unified trigger
  position: EditorPosition;
  selectedText?: string | undefined;
  mode: DialogMode;
  context: string;
}

export interface ModeIndicator {
  mode: DialogMode;
  icon: string;
  label: string;
  color: string;
  active: boolean;
}

// Event Types
export interface FlowAIEventMap {
  'symbol-detected': { symbol: '@' | '#'; position: { line: number; ch: number } };
  'dialog-opened': { context: DialogContext };
  'dialog-closed': { context: DialogContext };
  'dialog-submitted': DialogSubmitData;
  'request-started': { request: TextGenRequest | ImageGenRequest };
  'request-completed': { request: TextGenRequest | ImageGenRequest; response: string };
  'request-failed': { request: TextGenRequest | ImageGenRequest; error: Error };
  'mode-execution-started': { mode: DialogMode; request?: TextGenRequest | ImageGenRequest };
  'mode-execution-completed': { mode: DialogMode };
  'mode-execution-error': { mode: DialogMode; error: Error };
  'stream-started': { request: TextGenRequest };
  'stream-chunk': { chunk: string; total: string };
  'stream-completed': { text: string };
  'stream-error': { error: Error };
  'settings-changed': { settings: FlowAIPluginSettings };
  'free-chat-response': { prompt: string; response: string };
}

// Default Settings - FlowAI 2.0
export const DEFAULT_SETTINGS: FlowAIPluginSettings = {
  version: '2.0.0',

  trigger: {
    defaultSymbol: '@',
    customHotkey: 'Mod+Shift+A',
    contextMenuEnabled: true,
    contextMenuLabel: 'FlowAI',
    debounceTime: 300
  },

  providers: [
    {
      id: 'doubao',
      name: '豆包',
      type: 'doubao',
      apiKey: '',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v4',
      models: [
        {
          id: 'doubao-seed-1-6-lite-251015',
          name: 'Doubao Seed 1.6 Lite (251015)',
          type: 'text',
          contextLength: 256000,
          supportsImages: true,
          supportsStreaming: true,
          maxTokens: 32000
        },
        {
          id: 'doubao-seed-1-6-vision-250815',
          name: 'Doubao Seed 1.6 Vision (250815)',
          type: 'vision',
          contextLength: 256000,
          supportsImages: true,
          supportsStreaming: true,
          maxTokens: 32000
        }
      ],
      enabled: true,
      isCustom: false
    }
  ],

  modelAssignment: {
    text: {
      providerId: 'doubao',
      modelId: 'doubao-seed-1-6-lite-251015'
    },
    image: {
      providerId: '',
      modelId: ''
    },
    vision: {
      providerId: '',
      modelId: ''
    }
  },

  modes: {
    continue: {
      contextLength: 2000,
      contextExtractionMode: 'paragraphs',
      // 设计稿要求保持连贯与逻辑，这里进一步强调“技术说明体”并显式禁止虚构情节
      defaultPromptTemplate: '请基于以下上下文，使用中文的技术说明体续写或回答，重点阐述原理、机制、意义或步骤，保持条理清晰、用词专业。严禁虚构剧情或小说化叙事，严禁添加人物对白，只能做客观说明。\n\n{{context}}\n\n请直接继续技术说明：',
      maxOutputLength: 500,
      outputMode: 'stream',
      autoFormat: true,
      completeParagraph: true
    },
    rewrite: {
      defaultPromptTemplate: '改写以下内容，使其更加清晰、准确、流畅。',
      maxOutputLength: 500,
      originalTextColor: '#ff0000',
      newTextColor: '#00ff00',
      strikethroughOriginal: true,
      acceptButtonText: '✓ 接受',
      rejectButtonText: '✗ 拒绝',
      candidateCount: 3
    },
    imageGen: {
      defaultCount: 1,
      maxCount: 4,
      defaultSize: '1024x1024',
      defaultQuality: 'standard',
      savePath: 'assets/flowai-images',
      fileNamePattern: 'flowai-{timestamp}-{index}.png',
      insertPosition: 'next-line',
      insertStyle: 'block',
      addCaption: true
    },
    freeChat: {
      outputToEditor: true,
      outputPosition: 'cursor',
      enableNoteContext: true,
      enableFolderContext: true,
      preserveHistory: false,
      maxHistoryLength: 10
    },
    vision: {
      defaultPrompt: '请描述图片中的关键信息。',
      maxImages: 2,
      insertPosition: 'next-line'
    }
  },

  context: {
    notePicker: {
      triggerSymbol: '@',
      searchScope: 'all',
      multiSelect: true,
      maxSelections: 10,
      showPreview: true,
      fuzzySearch: true,
      maxContextCharsPerNote: 4000,
      maxTotalContextChars: 20000
    },
    folderPicker: {
      enabled: true,
      maxDepth: 3,
      excludePatterns: ['*.excalidraw', '*.canvas'],
      maxTotalSize: 50000,
      autoSummarize: true,
      maxFileChars: 4000
    }
  },

  ui: {
    dialogWidth: 500,
    dialogMaxHeight: 400,
    dialogPosition: 'cursor',
    showModeIcons: true
  }
};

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

// Constants
export const PLUGIN_ID = 'flowai';
export const PLUGIN_NAME = 'FlowAI';
export const PLUGIN_VERSION = '2.0.0';

// Mode Indicators - FlowAI 2.0
export const MODE_INDICATORS: Record<DialogMode, ModeIndicator> = {
  [DialogMode.CONTINUE]: {
    mode: DialogMode.CONTINUE,
    icon: '✍️',
    label: '续写',
    color: '#3b82f6',
    active: true
  },
  [DialogMode.REWRITE]: {
    mode: DialogMode.REWRITE,
    icon: '✏️',
    label: '改写',
    color: '#10b981',
    active: false
  },
  [DialogMode.IMAGE_GEN]: {
    mode: DialogMode.IMAGE_GEN,
    icon: '🎨',
    label: '生成图片',
    color: '#f59e0b',
    active: false
  },
  [DialogMode.FREE_CHAT]: {
    mode: DialogMode.FREE_CHAT,
    icon: '💬',
    label: '自由对话',
    color: '#8b5cf6',
    active: false
  },
  [DialogMode.VISION]: {
    mode: DialogMode.VISION,
    icon: '👁️',
    label: '图像解析',
    color: '#ec4899',
    active: false
  }
};
