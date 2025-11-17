import type { AIRequest, DialogContext, StreamOptions } from '@/types';
import { eventBus } from '@/core/EventBus';
import { logger } from '@/utils/Logger';
import { ProviderFactory } from '@/providers';
import type { Editor } from 'obsidian';

export interface StreamRequest {
  request: AIRequest;
  context: DialogContext;
  editor: Editor;
  position: number;
}

export class StreamProcessor {
  private activeStreams = new Map<string, ReadableStream>();
  private abortControllers = new Map<string, AbortController>();

  async process(request: StreamRequest): Promise<void> {
    const streamId = this.generateStreamId();
    logger.info('Starting stream processing', { streamId, mode: request.context.mode });

    try {
      eventBus.emit('stream-started', { request: request.request });

      // Get the appropriate provider
      const provider = ProviderFactory.createProvider({
        id: request.request.model,
        name: request.request.model,
        type: 'openai', // This should be determined from settings
        apiKey: '', // This should be retrieved from settings
        baseUrl: '',
        models: [],
        enabled: true,
        isCustom: false,
      });

      // Create the stream
      const stream = await provider.createStream(request.request);
      this.activeStreams.set(streamId, stream);

      // Process the stream
      await this.processStream(stream, streamId, request);

    } catch (error) {
      logger.error('Stream processing failed', error);
      eventBus.emit('stream-error', { error: error as Error });
      this.showError(request.context, error as Error);
    } finally {
      this.cleanupStream(streamId);
    }
  }

  private async processStream(
    stream: ReadableStream,
    streamId: string,
    request: StreamRequest
  ): Promise<void> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let isFirstChunk = true;

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        // Decode the chunk
        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk;

        // Process complete lines
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);

            if (data === '[DONE]') {
              eventBus.emit('stream-completed', { text: this.extractText(request.context) });
              return;
            }

            try {
              const parsed = JSON.parse(data);
              const content = this.extractContent(parsed);

              if (content) {
                if (isFirstChunk) {
                  // Insert cursor and start typing
                  this.insertCursor(request);
                  isFirstChunk = false;
                }

                // Type the content
                await this.typeContent(request, content);

                eventBus.emit('stream-chunk', {
                  chunk: content,
                  total: this.extractText(request.context)
                });
              }
            } catch (error) {
              logger.warn('Failed to parse stream data', error);
            }
          }
        }
      }

      // Process any remaining buffer
      if (buffer.trim()) {
        const content = this.extractContentFromBuffer(buffer);
        if (content) {
          await this.typeContent(request, content);
        }
      }

    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        logger.info('Stream aborted');
      } else {
        throw error;
      }
    } finally {
      reader.releaseLock();
      this.removeCursor(request);
    }
  }

  private extractContent(parsed: any): string {
    // Handle different response formats from different providers
    if (parsed.choices?.[0]?.delta?.content) {
      return parsed.choices[0].delta.content;
    }

    if (parsed.content) {
      return parsed.content;
    }

    return '';
  }

  private extractContentFromBuffer(buffer: string): string {
    try {
      // Try to extract content from incomplete JSON
      const contentMatch = buffer.match(/"content":"([^"]*)"/);
      if (contentMatch) {
        return contentMatch[1];
      }

      const deltaMatch = buffer.match(/"delta":\s*{\s*"content":"([^"]*)"/);
      if (deltaMatch) {
        return deltaMatch[1];
      }
    } catch {
      // Ignore parsing errors
    }
    return '';
  }

  private async typeContent(request: StreamRequest, content: string): Promise<void> {
    const { editor, context } = request;
    const speed = 50; // ms per character - should come from settings

    // Type each character with a delay
    for (const char of content) {
      if (this.abortControllers.has(this.generateStreamId())) {
        const controller = this.abortControllers.get(this.generateStreamId());
        if (controller?.signal.aborted) {
          break;
        }
      }

      try {
        // Get current cursor and validate it
        const currentCursor = editor.getCursor();

        // Validate cursor position
        if (!currentCursor || typeof currentCursor.line !== 'number' || typeof currentCursor.ch !== 'number') {
          logger.warn('Invalid cursor position during typing', currentCursor);
          break;
        }

        // Validate cursor is within bounds
        const lastLine = editor.lastLine();
        if (currentCursor.line < 0 || currentCursor.line > lastLine) {
          logger.warn('Cursor out of bounds during typing', { cursor: currentCursor, lastLine });
          break;
        }

        // Get the line text to validate character position
        const lineText = editor.getLine(currentCursor.line);
        if (lineText === null || lineText === undefined) {
          logger.warn('Cannot get line text during typing', { line: currentCursor.line });
          break;
        }

        // Safe character insertion
        editor.replaceRange(char, currentCursor);

        // Update cursor position safely
        const newCursor = {
          line: currentCursor.line,
          ch: Math.min(currentCursor.ch + char.length, lineText.length + char.length)
        };
        editor.setCursor(newCursor);

      } catch (typingError) {
        logger.error('Error during character typing', typingError);
        break;
      }

      // Add typing delay
      await new Promise(resolve => setTimeout(resolve, speed));
    }
  }

  private insertCursor(request: StreamRequest): void {
    const { editor } = request;

    try {
      const cursor = editor.getCursor();

      // Validate cursor position
      if (!cursor || typeof cursor.line !== 'number' || typeof cursor.ch !== 'number') {
        logger.warn('Invalid cursor position during insertCursor');
        return;
      }

      // Validate cursor is within bounds
      const lastLine = editor.lastLine();
      if (cursor.line < 0 || cursor.line > lastLine) {
        logger.warn('Cursor out of bounds during insertCursor', { cursor, lastLine });
        return;
      }

      // Insert a temporary marker
      editor.replaceRange('█', cursor);
      editor.setCursor(cursor);

    } catch (error) {
      logger.error('Error inserting cursor marker', error);
    }
  }

  private removeCursor(request: StreamRequest): void {
    const { editor } = request;

    try {
      const cursor = editor.getCursor();

      // Validate cursor position
      if (!cursor || typeof cursor.line !== 'number' || typeof cursor.ch !== 'number') {
        logger.warn('Invalid cursor position during removeCursor');
        return;
      }

      // Validate cursor is within bounds
      const lastLine = editor.lastLine();
      if (cursor.line < 0 || cursor.line > lastLine) {
        logger.warn('Cursor out of bounds during removeCursor', { cursor, lastLine });
        return;
      }

      // Get line text safely
      const line = editor.getLine(cursor.line);
      if (line === null || line === undefined) {
        logger.warn('Cannot get line text during removeCursor', { line: cursor.line });
        return;
      }

      // Remove the temporary marker
      const markerIndex = line.indexOf('█');

      if (markerIndex !== -1) {
        const from = { line: cursor.line, ch: markerIndex };
        const to = { line: cursor.line, ch: markerIndex + 1 };
        editor.replaceRange('', from, to);
      }

    } catch (error) {
      logger.error('Error removing cursor marker', error);
    }
  }

  private extractText(context: DialogContext): string {
    // This should extract the generated text from the editor
    // For now, return empty string
    return '';
  }

  private showError(context: DialogContext, error: Error): void {
    // Show error notification
    console.error('FlowAI Error:', error);
  }

  private generateStreamId(): string {
    return `stream_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private cleanupStream(streamId: string): void {
    this.activeStreams.delete(streamId);
    this.abortControllers.delete(streamId);
  }

  abortStream(streamId: string): void {
    const controller = this.abortControllers.get(streamId);
    if (controller) {
      controller.abort();
      this.cleanupStream(streamId);
    }
  }

  abortAllStreams(): void {
    for (const [streamId] of this.activeStreams) {
      this.abortStream(streamId);
    }
  }

  getActiveStreams(): string[] {
    return Array.from(this.activeStreams.keys());
  }

  isProcessing(): boolean {
    return this.activeStreams.size > 0;
  }
}

export const createStreamProcessor = (): StreamProcessor => {
  return new StreamProcessor();
};