import type { TFile, TFolder, Editor } from 'obsidian';
import type { AIRequest, DialogContext } from '@/types';
import { logger } from '@/utils/Logger';

export interface ContextBuildOptions {
  prompt: string;
  providerId: string;
  modelId: string;
  mode: DialogContext['mode'];
  selectedNotes: string[];
  selectedFolder: string | null;
  selectedFiles: File[];
  context: DialogContext;
  editor: Editor;
}

export class ContextManager {
  constructor() {}

  async buildRequest(options: ContextBuildOptions): Promise<AIRequest> {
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
    } = options;

    logger.debug('Building context request', { mode, hasNotes: selectedNotes.length > 0, hasFolder: !!selectedFolder });

    // Build context from editor
    const editorContext = context.position ? this.buildEditorContext(editor, context.position) : '';

    // Build note context
    const noteContext = await this.buildNoteContext(selectedNotes);

    // Build folder context
    const folderContext = selectedFolder ? await this.buildFolderContext(selectedFolder) : null;

    // Build system prompt based on mode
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

  private buildEditorContext(editor: Editor, position: { line: number; ch: number }): string {
    try {
      // Validate editor and position
      if (!editor || !position || typeof position.line !== 'number' || typeof position.ch !== 'number') {
        logger.warn('Invalid editor or position for context building', { editor: !!editor, position });
        return '';
      }

      // Check if editor has required methods
      if (typeof editor.lastLine !== 'function' || typeof editor.getLine !== 'function') {
        logger.warn('Editor missing required methods for context building');
        return '';
      }

      const totalLines = editor.lastLine();
      if (typeof totalLines !== 'number' || totalLines < 0) {
        logger.warn('Invalid totalLines from editor', { totalLines });
        return '';
      }

      // Validate position is within bounds
      if (position.line < 0 || position.line > totalLines) {
        logger.warn('Position line out of bounds', { position, totalLines });
        return '';
      }

      const contextWindow = 2000; // Should come from settings

      let context = '';
      let currentLength = 0;

      // Get context before cursor
      let line = position.line;
      let char = position.ch;

      while (line >= 0 && currentLength < contextWindow) {
        try {
          const lineText = editor.getLine(line);
          if (!lineText) break;

          // Validate character position for this line
          const lineLength = lineText.length;
          const safeChar = Math.min(char, lineLength);

          const startChar = line === position.line ? 0 : 0;
          const endChar = line === position.line ? safeChar : lineLength;

          const textToAdd = lineText.substring(startChar, endChar);
          if (textToAdd.trim()) {
            context = textToAdd + '\n' + context;
            currentLength += textToAdd.length;
          }

          line--;
          if (line === position.line) {
            char = 0;
          }
        } catch (lineError) {
          logger.warn(`Error processing line ${line}`, lineError);
          break;
        }
      }

      // Add some context after cursor if available
      currentLength = 0;
      line = position.line;
      char = position.ch;

      while (line <= totalLines && currentLength < contextWindow / 2) {
        try {
          const lineText = editor.getLine(line);
          if (!lineText) break;

          // Validate character position for this line
          const lineLength = lineText.length;
          const safeChar = Math.min(char, lineLength);

          const startChar = line === position.line ? safeChar : 0;
          const textToAdd = lineText.substring(startChar);

          if (textToAdd.trim()) {
            context += '\n' + textToAdd;
            currentLength += textToAdd.length;
          }

          line++;
        } catch (lineError) {
          logger.warn(`Error processing line ${line}`, lineError);
          break;
        }
      }

      return context.trim();
    } catch (error) {
      logger.error('Error building editor context', error);
      return '';
    }
  }

  private async buildNoteContext(notePaths: string[]): Promise<TFile[]> {
    // This would be implemented with actual Obsidian file access
    // For now, return empty array
    return [];
  }

  private async buildFolderContext(folderPath: string): Promise<TFolder | null> {
    // This would be implemented with actual Obsidian folder access
    // For now, return null
    return null;
  }

  private buildSystemPrompt(mode: DialogContext['mode'], userPrompt: string): string {
    switch (mode) {
      case 'continue':
        return `Continue the following text naturally and coherently:\n\n${userPrompt}`;

      case 'rewrite':
        if (userPrompt.startsWith('@改写：')) {
          const rewritePrompt = userPrompt.replace('@改写：', '').trim();
          return `Please rewrite the following text according to this instruction: "${rewritePrompt}"`;
        }
        return `Please rewrite the following text: ${userPrompt}`;

      case 'generate-image':
        return userPrompt;

      case 'recognize-image':
        return `Please analyze the uploaded image and provide information about: ${userPrompt}`;

      default:
        return userPrompt;
    }
  }

  extractTextFromSelection(editor: Editor): string {
    const selection = editor.getSelection();
    if (selection) {
      return selection;
    }

    // If no selection, get current line
    const cursor = editor.getCursor();
    const line = editor.getLine(cursor.line);
    return line.trim();
  }

  getCursorContext(editor: Editor, lines: number = 5): string {
    try {
      const cursor = editor.getCursor();

      // Validate cursor position
      if (!cursor || typeof cursor.line !== 'number') {
        logger.warn('Invalid cursor in getCursorContext', cursor);
        return '';
      }

      const lastLine = editor.lastLine();
      if (typeof lastLine !== 'number' || lastLine < 0) {
        logger.warn('Invalid lastLine in getCursorContext', lastLine);
        return '';
      }

      // Ensure cursor line is within valid range
      const safeLine = Math.max(0, Math.min(cursor.line, lastLine));
      const startLine = Math.max(0, safeLine - lines);
      const endLine = Math.min(lastLine, safeLine + lines);

      let context = '';
      for (let i = startLine; i <= endLine; i++) {
        try {
          const line = editor.getLine(i);
          if (line) {
            context += line + '\n';
          }
        } catch (lineError) {
          logger.warn(`Error getting line ${i} in getCursorContext`, lineError);
        }
      }

      return context.trim();
    } catch (error) {
      logger.error('Error getting cursor context', error);
      return '';
    }
  }

  async buildSearchQuery(query: string): Promise<string> {
    // Enhance search query with context
    return query;
  }

  sanitizeContext(context: string): string {
    // Remove sensitive information, normalize whitespace, etc.
    return context
      .replace(/\s+/g, ' ')
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
      .trim();
  }
}

export const createContextManager = (): ContextManager => {
  return new ContextManager();
};