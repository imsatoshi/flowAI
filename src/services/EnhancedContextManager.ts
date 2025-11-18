import type { TFile, TFolder, Editor } from 'obsidian';
import type { AIRequest, DialogContext } from '@/types';
import { logger } from '@/utils/Logger';

export interface EnhancedContextOptions {
  prompt: string;
  providerId: string;
  modelId: string;
  mode: DialogContext['mode'];
  selectedNotes: string[];
  selectedFolder: string | null;
  selectedFiles: File[];
  context: DialogContext;
  editor: Editor;
  includeCurrentParagraph?: boolean; // 新增：是否包含当前段落
  paragraphContextWindow?: number;   // 新增：段落上下文窗口大小
}

export class EnhancedContextManager {
  constructor() {}

  async buildEnhancedRequest(options: EnhancedContextOptions): Promise<AIRequest> {
    const {
      prompt,
      providerId,
      modelId,
      mode,
      selectedNotes,
      selectedFolder,
      selectedFiles,
      context,
      editor,
      includeCurrentParagraph = false,
      paragraphContextWindow = 1000,
    } = options;

    logger.debug('Building enhanced context request', { 
      mode, 
      hasNotes: selectedNotes.length > 0, 
      hasFolder: !!selectedFolder,
      includeCurrentParagraph,
      paragraphContextWindow
    });

    // 构建基础上下文
    let editorContext = context.position ? this.buildEditorContext(editor, context.position) : '';
    
    // 如果启用了当前段落上下文，增强它
    if (includeCurrentParagraph && context.position) {
      const paragraphContext = this.buildCurrentParagraphContext(editor, context.position, paragraphContextWindow);
      if (paragraphContext) {
        editorContext = `${editorContext}\n\n${paragraphContext}`;
      }
    }

    // 构建其他上下文
    const noteContext = await this.buildNoteContext(selectedNotes);
    const folderContext = selectedFolder ? await this.buildFolderContext(selectedFolder) : null;
    const systemPrompt = this.buildSystemPrompt(mode, prompt);

    return {
      prompt: systemPrompt,
      context: editorContext,
      model: modelId,
      providerId: providerId,
      noteContext: noteContext.length > 0 ? noteContext : undefined,
      folderContext: folderContext || undefined,
      images: selectedFiles.length > 0 ? selectedFiles : undefined,
      stream: true,
    };
  }

  /**
   * 构建当前段落作为上下文
   * 获取当前段落的前后内容，为AI提供更好的上下文理解
   */
  private buildCurrentParagraphContext(editor: Editor, position: { line: number; ch: number }, windowSize: number): string {
    try {
      logger.debug('Building current paragraph context', { position, windowSize });

      if (!editor || !position) {
        logger.warn('Invalid editor or position for paragraph context');
        return '';
      }

      // 找到当前段落的开始和结束
      const paragraphBounds = this.findParagraphBounds(editor, position);
      logger.debug('Paragraph bounds found', paragraphBounds);

      if (!paragraphBounds) {
        logger.warn('Could not determine paragraph bounds');
        return '';
      }

      // 获取整个段落的内容
      let paragraphContent = '';
      for (let i = paragraphBounds.startLine; i <= paragraphBounds.endLine; i++) {
        const lineText = editor.getLine(i);
        if (lineText !== null) {
          if (i === paragraphBounds.startLine && i === paragraphBounds.endLine) {
            // 单行段落
            paragraphContent += lineText;
          } else if (i === paragraphBounds.startLine) {
            // 段落开始行
            paragraphContent += lineText;
          } else if (i === paragraphBounds.endLine) {
            // 段落结束行
            paragraphContent += '\n' + lineText;
          } else {
            // 段落中间行
            paragraphContent += '\n' + lineText;
          }
        }
      }

      // 清理和格式化
      paragraphContent = paragraphContent.trim();
      
      // 如果内容太长，进行截断
      if (paragraphContent.length > windowSize) {
        paragraphContent = paragraphContent.substring(0, windowSize) + '...';
      }

      logger.debug('Built paragraph context', { 
        contentLength: paragraphContent.length,
        preview: paragraphContent.substring(0, 100) + '...'
      });

      return paragraphContent;

    } catch (error) {
      logger.error('Error building paragraph context', error);
      return '';
    }
  }

  /**
   * 找到当前段落的边界
   * 段落定义为以空行分隔的文本块
   */
  private findParagraphBounds(editor: Editor, position: { line: number; ch: number }): { startLine: number; endLine: number } | null {
    try {
      const totalLines = editor.lastLine();
      let startLine = position.line;
      let endLine = position.line;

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
      logger.error('Error finding paragraph bounds', error);
      return null;
    }
  }

  /**
   * 构建段落续写的特殊提示
   */
  private buildParagraphContinuationPrompt(originalPrompt: string, paragraphContext: string): string {
    return `${originalPrompt}

---

**上下文**: 上面的段落内容如下：
${paragraphContext}

**续写要求**: 请基于上述段落的语境、风格和主题进行自然续写，保持内容的一致性和连贯性。`;
  }

  // 复用原有的方法
  private buildEditorContext(editor: Editor, position: { line: number; ch: number }): string {
    // 这里可以复用原有的buildEditorContext逻辑
    // 但为了简化，我们先返回空字符串，让主ContextManager处理
    return '';
  }

  private async buildNoteContext(selectedNotes: string[]): Promise<TFile[]> {
    // 复用原有的buildNoteContext逻辑
    return [];
  }

  private async buildFolderContext(selectedFolder: string): Promise<TFolder | null> {
    // 复用原有的buildFolderContext逻辑
    return null;
  }

  private buildSystemPrompt(mode: DialogContext['mode'], prompt: string): string {
    // 复用原有的buildSystemPrompt逻辑
    return prompt;
  }
}