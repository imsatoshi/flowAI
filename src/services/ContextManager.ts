import type { App, Editor, TFile, TFolder } from 'obsidian';
import type { FlowAIPluginSettings } from '@/types';
import { logger } from '@/utils/Logger';

// Context Manager - Handles note and folder context extraction
export class ContextManager {
  constructor(
    private app: App,
    private settings: FlowAIPluginSettings
  ) {}

  updateSettings(settings: FlowAIPluginSettings): void {
    this.settings = settings;
  }

  // Get cursor context - text before cursor
  getCursorContext(editor: Editor): string {
    const cursor = editor.getCursor();
    const doc = editor.getValue();
    const cursorOffset = editor.posToOffset(cursor);

    // Extract text before cursor (limited by context window)
    const config = this.settings.modes.continue;
    const startOffset = Math.max(0, cursorOffset - config.contextLength);

    return doc.substring(startOffset, cursorOffset);
  }

  // Get selected text context
  getSelectedContext(editor: Editor): string {
    const selectedText = editor.getSelection();
    if (!selectedText) return '';

    return selectedText;
  }

  // Get note context from multiple files
  async getNoteContext(files: TFile[]): Promise<string> {
    if (!files || files.length === 0) return '';

    const config = this.settings.context.notePicker;
    const perNoteLimit = config.maxContextCharsPerNote ?? 4000;
    const totalLimit = config.maxTotalContextChars ?? perNoteLimit * config.maxSelections;
    let context = '';
    let totalChars = 0;

    for (const file of files) {
      try {
        const content = await this.app.vault.read(file);
        const trimmed = this.trimContent(content, perNoteLimit);
        const fileContext = this.formatFileContext(file, trimmed, config);
        context += fileContext;
        totalChars += fileContext.length;

        if (totalChars >= totalLimit) {
          logger.warn('Note context total limit reached, truncating', {
            totalLimit,
            file: file.path
          });
          break;
        }
      } catch (error) {
        logger.error(`Failed to read file ${file.path}`, error);
      }
    }

    return context;
  }

  // Get folder context from folder and its contents
  async getFolderContext(folder: TFolder): Promise<string> {
    if (!folder) return '';

    const config = this.settings.context.folderPicker;
    const files = await this.getMarkdownFilesInFolder(folder, config.maxDepth);

    let context = `# 文件夹: ${folder.name}\n\n`;
    let totalSize = context.length;
    const perFileLimit = config.maxFileChars ?? 4000;
    const totalLimit = config.maxTotalSize;

    for (const file of files) {
      try {
        // Check exclude patterns
        if (this.isExcluded(file.path, config.excludePatterns)) {
          continue;
        }

        const content = await this.app.vault.read(file);
        const trimmed = this.trimContent(content, perFileLimit);
        const addition = this.formatFileContext(file, trimmed, { showPreview: false });
        const nextTotal = totalSize + addition.length;

        if (config.maxTotalSize > 0 && nextTotal > config.maxTotalSize) {
          if (config.autoSummarize) {
            const remainingFiles = files.slice(files.indexOf(file));
            const summary = await this.summarizeFiles(remainingFiles);
            context += `## 其他文件摘要\n${summary}\n\n`;
          }
          break;
        }

        context += addition;
        totalSize = nextTotal;

      } catch (error) {
        logger.error(`Failed to read file ${file.path}`, error);
      }
    }

    return context;
  }

  // Get all markdown files in folder recursively
  private async getMarkdownFilesInFolder(folder: TFolder, maxDepth: number, currentDepth = 0): Promise<TFile[]> {
    if (currentDepth >= maxDepth) return [];

    const files: TFile[] = [];

    for (const child of folder.children) {
      if (child instanceof TFile && child.extension === 'md') {
        files.push(child);
      } else if (child instanceof TFolder) {
        const subFiles = await this.getMarkdownFilesInFolder(child, maxDepth, currentDepth + 1);
        files.push(...subFiles);
      }
    }

    return files.sort((a, b) => a.path.localeCompare(b.path));
  }

  // Check if file path matches exclude patterns
  private isExcluded(filePath: string, excludePatterns: string[]): boolean {
    return excludePatterns.some(pattern => {
      try {
        const regex = new RegExp(pattern);
        return regex.test(filePath);
      } catch (error) {
        logger.error(`Invalid exclude pattern: ${pattern}`, error);
        return false;
      }
    });
  }

  // Format file context
  private formatFileContext(file: TFile, content: string, config: { showPreview?: boolean }): string {
    const title = file.basename;
    const preview = config.showPreview ? this.getContentPreview(content) : '';

    return `## ${title}\n${preview ? preview + '\n' : ''}${content}\n\n`;
  }

  private trimContent(content: string, limit: number): string {
    if (!content) return '';
    if (limit <= 0 || content.length <= limit) {
      return content;
    }

    const trimmed = content.slice(0, limit);
    const lastSentence = trimmed.lastIndexOf('。');
    const lastPeriod = trimmed.lastIndexOf('.');
    const cut = Math.max(lastSentence, lastPeriod);
    if (cut > limit * 0.6) {
      return trimmed.slice(0, cut + 1) + '…';
    }
    return trimmed + '…';
  }

  // Get content preview (first few lines)
  private getContentPreview(content: string, maxLines = 5): string {
    const lines = content.split('\n');
    const previewLines = lines.slice(0, maxLines);

    if (lines.length > maxLines) {
      previewLines.push('...');
    }

    return previewLines.join('\n');
  }

  // Summarize multiple files when size limit is reached
  private async summarizeFiles(files: TFile[]): Promise<string> {
    // This is a placeholder implementation
    // In a real implementation, you might use AI to summarize the content
    const fileNames = files.map(f => f.basename);
    return `包含以下文件: ${fileNames.join(', ')}`;
  }

  // Build complete context from all sources
  async buildCompleteContext(options: {
    editor?: Editor;
    noteContext?: TFile[];
    folderContext?: TFolder;
    selectedText?: string;
  }): Promise<string> {
    let context = '';

    // Add selected text context if available
    if (options.selectedText) {
      context += `## 选中文本\n${options.selectedText}\n\n`;
    }

    // Add cursor context if editor is available
    if (options.editor) {
      const cursorContext = this.getCursorContext(options.editor);
      if (cursorContext) {
        context += `## 当前位置上下文\n${cursorContext}\n\n`;
      }
    }

    // Add note context
    if (options.noteContext && options.noteContext.length > 0) {
      const noteContext = await this.getNoteContext(options.noteContext);
      if (noteContext) {
        context += `## 笔记上下文\n${noteContext}\n\n`;
      }
    }

    // Add folder context
    if (options.folderContext) {
      const folderContext = await this.getFolderContext(options.folderContext);
      if (folderContext) {
        context += `## 文件夹上下文\n${folderContext}\n\n`;
      }
    }

    return context.trim();
  }

  // Search for files by name or content
  async searchFiles(query: string, scope: 'all' | 'current-folder' | 'tags' = 'all'): Promise<TFile[]> {
    const files: TFile[] = [];
    const allFiles = this.app.vault.getMarkdownFiles();

    for (const file of allFiles) {
      let shouldInclude = false;

      switch (scope) {
        case 'all':
          shouldInclude = true;
          break;
        case 'current-folder':
          const activeFile = this.app.workspace.getActiveFile();
          if (activeFile) {
            shouldInclude = file.parent?.path === activeFile.parent?.path;
          }
          break;
        case 'tags':
          // This would require frontmatter parsing
          shouldInclude = await this.hasTag(file, query);
          break;
      }

      if (shouldInclude) {
        // Fuzzy search logic
        if (this.fuzzyMatch(file.basename, query)) {
          files.push(file);
        }
      }
    }

    return files;
  }

  // Simple fuzzy matching
  private fuzzyMatch(text: string, query: string): boolean {
    const textLower = text.toLowerCase();
    const queryLower = query.toLowerCase();

    let textIndex = 0;
    let queryIndex = 0;

    while (queryIndex < queryLower.length && textIndex < textLower.length) {
      if (queryLower[queryIndex] === textLower[textIndex]) {
        queryIndex++;
      }
      textIndex++;
    }

    return queryIndex === queryLower.length;
  }

  // Check if file has specific tag (simplified implementation)
  private async hasTag(file: TFile, tag: string): Promise<boolean> {
    try {
      const content = await this.app.vault.read(file);
      // Simple tag detection - would need proper frontmatter parsing
      return content.includes(`#${tag}`) || content.includes(`tags: ${tag}`);
    } catch (error) {
      logger.error(`Failed to check tags for ${file.path}`, error);
      return false;
    }
  }

  // Get statistics about context
  getContextStats(context: string): {
    totalLength: number;
    wordCount: number;
    lineCount: number;
    fileCount: number;
  } {
    const words = context.split(/\s+/).filter(word => word.length > 0);
    const lines = context.split('\n');
    const fileMatches = context.match(/##\s+([^\n]+)/g) || [];

    return {
      totalLength: context.length,
      wordCount: words.length,
      lineCount: lines.length,
      fileCount: fileMatches.length
    };
  }
}

// Factory function
export function createContextManager(
  app: App,
  settings: FlowAIPluginSettings
): ContextManager {
  return new ContextManager(app, settings);
}
