import { logger } from '@/utils/Logger';
import { ContextManager } from './ContextManager';
import { Editor } from 'obsidian';
import type { AIRequest, ParagraphContext } from '@/types';

/**
 * 增强的上下文管理器，专门处理段落续写功能
 */
export class EnhancedContextManager extends ContextManager {
  
  /**
   * 构建增强的请求，包含段落上下文
   */
  async buildEnhancedRequest(options: {
    prompt: string;
    providerId: string;
    modelId: string;
    mode: 'continue' | 'rewrite' | 'generate-image' | 'recognize-image';
    selectedNotes: string[];
    selectedFolder: string | null;
    selectedFiles: File[];
    context: any;
    editor: Editor;
    includeCurrentParagraph: boolean;
    paragraphContextWindow: number;
  }): Promise<AIRequest> {
    try {
      logger.info('Building enhanced request with paragraph context', {
        mode: options.mode,
        includeParagraph: options.includeCurrentParagraph,
        paragraphWindow: options.paragraphContextWindow
      });

      // 获取基础上下文（从父类）
      const baseRequest = await this.buildRequest({
        prompt: options.prompt,
        providerId: options.providerId,
        modelId: options.modelId,
        mode: options.mode,
        selectedNotes: options.selectedNotes,
        selectedFolder: options.selectedFolder,
        selectedFiles: options.selectedFiles,
        context: options.context,
      });

      // 如果启用了段落上下文，添加相关内容
      if (options.includeCurrentParagraph && options.editor) {
        const paragraphContext = this.getParagraphContext(options.editor, options.paragraphContextWindow);
        if (paragraphContext) {
          if (baseRequest.messages) {
            baseRequest.messages = this.enhanceMessagesWithParagraph(baseRequest.messages, paragraphContext);
          } else {
            baseRequest.messages = this.enhanceMessagesWithParagraph([], paragraphContext);
          }
          baseRequest.paragraphContext = paragraphContext; // 保存段落上下文用于调试
        }
      }

      return baseRequest;

    } catch (error) {
      logger.error('Error building enhanced request', error);
      throw error;
    }
  }

  /**
   * 获取当前段落上下文
   */
  private getParagraphContext(editor: Editor, windowSize: number): ParagraphContext | null {
    try {
      const cursor = editor.getCursor();
      
      // 查找当前段落的边界
      const paragraphInfo = this.findParagraphBoundaries(editor, cursor);
      if (!paragraphInfo) return null;

      // 获取当前段落内容
      const currentParagraph = this.getParagraphContent(editor, paragraphInfo.startLine, paragraphInfo.endLine);
      
      // 获取上下文
      const beforeContext = this.getContextBefore(editor, paragraphInfo.startLine, windowSize);
      const afterContext = this.getContextAfter(editor, paragraphInfo.endLine, windowSize);

      logger.debug('Paragraph context extracted', {
        currentParagraphLength: currentParagraph.length,
        beforeContextLength: beforeContext.length,
        afterContextLength: afterContext.length,
        startLine: paragraphInfo.startLine,
        endLine: paragraphInfo.endLine
      });

      return {
        currentParagraph,
        beforeContext,
        afterContext,
        cursorPosition: cursor
      };

    } catch (error) {
      logger.error('Error getting paragraph context', error);
      return null;
    }
  }

  /**
   * 查找段落边界
   */
  private findParagraphBoundaries(editor: Editor, cursor: { line: number; ch: number }): { startLine: number; endLine: number } | null {
    try {
      const totalLines = editor.lastLine();
      let startLine = cursor.line;
      let endLine = cursor.line;

      // 向前查找段落开始（遇到空行或文件开始）
      while (startLine > 0) {
        const prevLine = editor.getLine(startLine - 1);
        if (prevLine === null || prevLine.trim() === '') {
          break;
        }
        startLine--;
      }

      // 向后查找段落结束（遇到空行或文件结束）
      while (endLine < totalLines) {
        const nextLine = editor.getLine(endLine + 1);
        if (nextLine === null || nextLine.trim() === '') {
          break;
        }
        endLine++;
      }

      return { startLine, endLine };

    } catch (error) {
      logger.error('Error finding paragraph boundaries', error);
      return null;
    }
  }

  /**
   * 获取段落内容
   */
  private getParagraphContent(editor: Editor, startLine: number, endLine: number): string {
    try {
      const lines: string[] = [];
      for (let i = startLine; i <= endLine; i++) {
        const line = editor.getLine(i);
        if (line !== null) {
          lines.push(line);
        }
      }
      return lines.join('\n');
    } catch (error) {
      logger.error('Error getting paragraph content', error);
      return '';
    }
  }

  /**
   * 获取上下文前内容
   */
  private getContextBefore(editor: Editor, startLine: number, windowSize: number): string {
    try {
      const lines: string[] = [];
      let currentLine = startLine - 1;
      let charCount = 0;

      while (currentLine >= 0 && charCount < windowSize) {
        const line = editor.getLine(currentLine);
        if (line !== null) {
          lines.unshift(line);
          charCount += line.length;
        }
        currentLine--;
      }

      return lines.join('\n');
    } catch (error) {
      logger.error('Error getting before context', error);
      return '';
    }
  }

  /**
   * 获取上下文后内容
   */
  private getContextAfter(editor: Editor, endLine: number, windowSize: number): string {
    try {
      const lines: string[] = [];
      const totalLines = editor.lastLine();
      let currentLine = endLine + 1;
      let charCount = 0;

      while (currentLine <= totalLines && charCount < windowSize) {
        const line = editor.getLine(currentLine);
        if (line !== null) {
          lines.push(line);
          charCount += line.length;
        }
        currentLine++;
      }

      return lines.join('\n');
    } catch (error) {
      logger.error('Error getting after context', error);
      return '';
    }
  }

  /**
   * 使用段落上下文增强消息
   */
  private enhanceMessagesWithParagraph(messages: any[], paragraphContext: any): any[] {
    try {
      // 创建系统消息，包含段落上下文信息
      const systemMessage = {
        role: 'system',
        content: this.buildSystemPrompt(paragraphContext)
      };

      // 将系统消息添加到消息列表开头
      const enhancedMessages = [systemMessage, ...messages];

      logger.debug('Messages enhanced with paragraph context', {
        originalMessageCount: messages.length,
        enhancedMessageCount: enhancedMessages.length,
        systemPromptLength: systemMessage.content.length
      });

      return enhancedMessages;

    } catch (error) {
      logger.error('Error enhancing messages with paragraph context', error);
      return messages; // 回退到原始消息
    }
  }

  /**
   * 构建系统提示词
   */
  private buildSystemPrompt(paragraphContext: any): string {
    try {
      const { currentParagraph, beforeContext, afterContext } = paragraphContext;

      return `你是一个智能写作助手，专门用于段落续写和文本完善。

当前段落上下文：
${currentParagraph}

前上下文：
${beforeContext}

后上下文：
${afterContext}

任务要求：
1. 请根据提供的上下文信息，续写当前段落
2. 保持与原文风格一致
3. 确保语义连贯
4. 如果当前段落已经完整，可以添加相关内容或总结
5. 只生成续写内容，不要重复原文

请续写当前段落：`;

    } catch (error) {
      logger.error('Error building system prompt', error);
      return '你是一个智能写作助手，请根据上下文续写段落。';
    }
  }

  /**
   * 清理资源
   */
  override cleanup(): void {
    logger.debug('EnhancedContextManager cleanup');
    // 清理任何临时资源
  }
}