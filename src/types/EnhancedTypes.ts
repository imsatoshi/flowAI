/**
 * 增强的AI请求类型，包含段落续写功能
 */
export interface EnhancedAIRequest {
  prompt: string;
  providerId: string;
  modelId: string;
  mode: 'continue' | 'rewrite' | 'generate-image' | 'recognize-image';
  messages?: any[];
  systemPrompt?: string;
  paragraphContext?: ParagraphContext;
  streamId?: string;
  stream?: boolean;
  temperature?: number;
  maxTokens?: number;
}

/**
 * 段落上下文信息
 */
export interface ParagraphContext {
  currentParagraph: string;
  beforeContext: string;
  afterContext: string;
  cursorPosition: { line: number; ch: number };
  startLine: number;
  endLine: number;
}

/**
 * 段落续写选项
 */
export interface ParagraphOptions {
  includeCurrentParagraph: boolean;
  paragraphContextWindow: number; // 上下文窗口大小（字符数）
  continuationStyle?: 'natural' | 'formal' | 'creative' | 'concise';
  preserveFormatting?: boolean;
  autoInsertNewline?: boolean;
}

/**
 * 增强的对话框上下文
 */
export interface EnhancedDialogContext {
  mode: 'continue' | 'rewrite' | 'generate-image' | 'recognize-image';
  editor: any;
  cursorPosition: { line: number; ch: number };
  paragraphInfo?: ParagraphContext;
  selectedNotes: string[];
  selectedFolder: string | null;
  selectedFiles: File[];
  paragraphOptions?: ParagraphOptions;
}