import type { AIRequest, StreamOptions } from '@/types';
import { eventBus } from '@/core/EventBus';
import { logger } from '@/utils/Logger';
import type { Editor } from 'obsidian';

/**
 * 增强的流处理器，专门处理段落续写功能
 */
export class EnhancedStreamProcessor {
  private activeStreams = new Map<string, ReadableStream>();
  private abortControllers = new Map<string, AbortController>();

  /**
   * 处理段落续写流
   * @param stream - 可读流
   * @param streamId - 流ID
   * @param editor - 编辑器实例
   * @param paragraphEnd - 段落结束位置
   */
  async processParagraphStream(
    stream: ReadableStream<Uint8Array>,
    streamId: string,
    editor: Editor,
    paragraphEnd: { line: number; ch: number }
  ): Promise<void> {
    logger.info('Starting paragraph stream processing', { streamId, paragraphEnd });

    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    let isFirstChunk = true;

    try {
      eventBus.emit('stream-started', { request: { streamId } });

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          accumulatedText += chunk;

          // 处理完整的SSE行
          const lines = accumulatedText.split('\n');
          accumulatedText = lines.pop() || ''; // 保留不完整的行

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);

              if (data === '[DONE]') {
                eventBus.emit('stream-completed', { text: this.extractTextFromAccumulated(accumulatedText) });
                return;
              }

              try {
                const parsed = JSON.parse(data);
                const content = this.extractContentFromStream(parsed);

                if (content) {
                  if (isFirstChunk) {
                    // 第一个chunk，添加适当的分隔符
                    const separator = this.getParagraphSeparator(editor, paragraphEnd);
                    await this.insertWithSeparator(editor, separator, paragraphEnd);
                    isFirstChunk = false;
                  }

                  // 插入内容到段落末尾
                  await this.insertContentAtParagraphEnd(editor, content, paragraphEnd);
                  
                  // 更新段落结束位置
                  paragraphEnd = this.updateParagraphEnd(editor, paragraphEnd, content);

                  eventBus.emit('stream-chunk', {
                    chunk: content,
                    total: this.extractTextFromAccumulated(accumulatedText)
                  });
                }
              } catch (parseError) {
                logger.warn('Failed to parse stream data', parseError);
              }
            }
          }
        }
      }

      // 处理剩余的数据
      if (accumulatedText.trim()) {
        const lines = accumulatedText.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data !== '[DONE]') {
              try {
                const parsed = JSON.parse(data);
                const content = this.extractContentFromStream(parsed);
                if (content) {
                  await this.insertContentAtParagraphEnd(editor, content, paragraphEnd);
                  paragraphEnd = this.updateParagraphEnd(editor, paragraphEnd, content);
                }
              } catch (parseError) {
                logger.warn('Failed to parse final stream data', parseError);
              }
            }
          }
        }
      }

      eventBus.emit('stream-completed', { text: this.extractTextFromAccumulated(accumulatedText) });

    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        logger.info('Stream aborted');
      } else {
        logger.error('Error in paragraph stream processing', error);
        throw error;
      }
    } finally {
      reader.releaseLock();
      this.cleanupStream(streamId);
    }
  }

  /**
   * 获取段落分隔符
   * 根据段落的结束位置和编辑器内容，决定添加什么分隔符
   */
  private getParagraphSeparator(editor: Editor, paragraphEnd: { line: number; ch: number }): string {
    try {
      const endLineText = editor.getLine(paragraphEnd.line);
      
      if (!endLineText || endLineText.trim() === '') {
        return ''; // 空行，不需要分隔符
      }
      
      // 如果段落结束行有内容，添加换行符
      return '\n';
    } catch (error) {
      logger.error('Error getting paragraph separator', error);
      return '\n'; // 默认添加换行符
    }
  }

  /**
   * 在段落末尾插入内容
   */
  private async insertContentAtParagraphEnd(editor: Editor, content: string, paragraphEnd: { line: number; ch: number }): Promise<void> {
    try {
      logger.debug('Inserting content at paragraph end', { 
        content: content.substring(0, 50) + '...',
        endPosition: paragraphEnd
      });

      // 在段落末尾插入内容
      editor.replaceRange(content, paragraphEnd);

      // 如果内容不以换行符结尾，添加一个换行符以保持格式
      if (!content.endsWith('\n')) {
        const newEndPosition = {
          line: paragraphEnd.line,
          ch: paragraphEnd.ch + content.length
        };
        editor.replaceRange('\n', newEndPosition);
      }

      logger.debug('Content inserted at paragraph end successfully');

    } catch (error) {
      logger.error('Error inserting content at paragraph end', error);
      throw error;
    }
  }

  /**
   * 更新段落结束位置
   */
  private updateParagraphEnd(editor: Editor, originalEnd: { line: number; ch: number }, content: string): { line: number; ch: number } {
    try {
      // 计算内容中的换行符数量
      const newlines = (content.match(/\n/g) || []).length;
      
      if (newlines > 0) {
        // 内容包含换行符，更新行号和字符位置
        const lines = content.split('\n');
        const lastLineLength = lines[lines.length - 1].length;
        
        return {
          line: originalEnd.line + newlines,
          ch: lastLineLength
        };
      } else {
        // 内容在同一行，只更新字符位置
        return {
          line: originalEnd.line,
          ch: originalEnd.ch + content.length
        };
      }
    } catch (error) {
      logger.error('Error updating paragraph end position', error);
      return originalEnd; // 回退到原始位置
    }
  }

  /**
   * 从累积的文本中提取内容
   */
  private extractTextFromAccumulated(accumulatedText: string): string {
    // 这里可以实现从累积文本中提取最终内容的逻辑
    // 对于现在，我们直接返回累积的文本
    return accumulatedText.trim();
  }

  /**
   * 从流数据中提取内容
   */
  private extractContentFromStream(parsed: any): string {
    // Handle different response formats from different providers
    if (parsed.choices?.[0]?.delta?.content) {
      return parsed.choices[0].delta.content;
    }

    if (parsed.content) {
      return parsed.content;
    }

    return '';
  }

  /**
   * 清理流资源
   */
  private cleanupStream(streamId: string): void {
    this.activeStreams.delete(streamId);
    this.abortControllers.delete(streamId);
  }

  /**
   * 中止所有活跃的流
   */
  abortAllStreams(): void {
    for (const [streamId] of this.activeStreams) {
      this.abortStream(streamId);
    }
  }

  /**
   * 中止指定的流
   */
  abortStream(streamId: string): void {
    const controller = this.abortControllers.get(streamId);
    if (controller) {
      controller.abort();
      this.cleanupStream(streamId);
    }
  }

  /**
   * 检查是否有活跃的流
   */
  isProcessing(): boolean {
    return this.activeStreams.size > 0;
  }

  /**
   * 获取活跃的流列表
   */
  getActiveStreams(): string[] {
    return Array.from(this.activeStreams.keys());
  }
}