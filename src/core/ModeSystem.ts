import { App, MarkdownView, Notice } from 'obsidian';
import type { Editor, EditorPosition } from 'obsidian';
import type { FlowAIPluginSettings, DialogMode, DialogSubmitData, ModeExecutionOptions, TextGenRequest, ImageGenRequest, RewriteConfig, ImageGenConfig, VisionConfig, AIRequest } from '@/types';
import { DialogMode as DialogModeEnum } from '@/types';
import { logger } from '@/utils/Logger';
import { buildContextualPrompt } from '@/utils/PromptBuilder';
import { eventBus } from './EventBus';
import type { ProviderManager } from '@/services/ProviderManager';
import type { ContextManager } from '@/services/ContextManager';
import { createRewritePreviewModal } from '@/ui/RewritePreviewModal';
import { createRewriteCandidatesModal } from '@/ui/RewriteCandidatesModal';

// Mode Handler Interface
interface ModeHandler {
  execute(editor: Editor, options: ModeExecutionOptions): Promise<void>;
}

// Continue Mode Implementation
class ContinueMode implements ModeHandler {
  constructor(
    private settings: FlowAIPluginSettings,
    private providerManager: ProviderManager,
    private _contextManager: ContextManager
  ) {}

  async execute(editor: Editor, options: ModeExecutionOptions): Promise<void> {
    logger.info('Executing continue mode - 严格按照设计文档', options);

    const config = this.settings.modes.continue;

    // 重要：解析触发位置，确保上下文紧贴@符号
    const trigger = this.resolveTriggerPosition(editor, options.position);
    const cursor = trigger.contextPosition;
    const insertionPosition = trigger.insertionPosition;

    logger.info('Resolved trigger position - 严格按照设计文档', {
      source: trigger.source,
      contextPosition: cursor,
      insertionPosition,
      willRemove: trigger.shouldDelete
    });

    // Extract context before cursor - 严格按照设计文档
    logger.info('About to extract context - 严格按照设计文档', {
      cursorPosition: cursor,
      maxLength: config.contextLength,
      hasSpecialPosition: !!options.position
    });

    const primaryContext = this.extractContext(editor, cursor, config.contextLength);

    const backgroundSections: string[] = [];
    if (options.noteContext) {
      const noteContext = await this._contextManager.getNoteContext(options.noteContext);
      if (noteContext.trim()) {
        backgroundSections.push(['--- 笔记上下文 ---', noteContext.trim(), '--- 结束 ---'].join('\n'));
      }
    }

    if (options.folderContext) {
      const folderContext = await this._contextManager.getFolderContext(options.folderContext);
      if (folderContext.trim()) {
        backgroundSections.push(['--- 文件夹上下文 ---', folderContext.trim(), '--- 结束 ---'].join('\n'));
      }
    }

    const backgroundContext = backgroundSections.length > 0
      ? backgroundSections.join('\n\n')
      : '';

    const promptTemplate = options.prompt?.trim() || config.defaultPromptTemplate;
    const continuationPrompt = buildContextualPrompt(promptTemplate, primaryContext);
    const prompt = backgroundContext ? `${backgroundContext}\n\n${continuationPrompt}` : continuationPrompt;

    logger.info('Continue mode - building request', {
      extractedContext: primaryContext,
      backgroundLength: backgroundContext.length,
      promptTemplate: promptTemplate,
      finalPrompt: prompt,
      contextLength: primaryContext.length,
      contextPreview: primaryContext.slice(-50)
    });

    // CRITICAL FIX: 动态模型分配 - 优先使用用户选择的提供商和模型
    let assignment = this.settings.modelAssignment.text;

    // CRITICAL FIX: 如果用户通过对话框选择了特定的提供商和模型，优先使用用户的选择
    if (options.providerId && options.modelId) {
      logger.info('Using user-selected provider and model from dialog - 严格调试模式', {
        userSelectedProviderId: options.providerId,
        userSelectedModelId: options.modelId
      });

      assignment = {
        providerId: options.providerId,
        modelId: options.modelId
      };
    } else {
      // 检查用户实际配置的提供商
      const userEnabledProviders = this.settings.providers.filter(p => p.enabled);

      logger.info('Current provider configuration - 严格调试模式', {
        hardcodedAssignment: assignment,
        userEnabledProviders: userEnabledProviders.map(p => ({ id: p.id, name: p.name, enabled: p.enabled })),
        totalProviders: this.settings.providers.length
      });

      // CRITICAL FIX: 如果硬编码分配指向不存在的提供商，使用用户配置的第一个可用提供商
      if (userEnabledProviders.length > 0) {
        const hardcodedProvider = this.providerManager.getProvider(assignment.providerId);

        if (!hardcodedProvider) {
          logger.warn('Hardcoded assignment points to unavailable provider - 严格调试模式', {
            hardcodedProviderId: assignment.providerId,
            availableProviders: userEnabledProviders.map(p => p.id)
          });

          // 使用用户配置的第一个可用提供商
          const firstAvailableProvider = userEnabledProviders[0];
          assignment = {
            providerId: firstAvailableProvider.id,
            modelId: firstAvailableProvider.models[0]?.id || ''
          };

          logger.info('Updated to user-configured provider - 严格调试模式', {
            newAssignment: assignment,
            selectedProvider: firstAvailableProvider.name
          });
        } else {
          logger.info('Using hardcoded assignment - 严格调试模式', {
            provider: assignment.providerId,
            model: assignment.modelId
          });
        }
      } else {
        logger.error('No enabled providers found - 严格调试模式', {
          message: '用户需要至少启用一个提供商'
        });
      }
    }

    logger.info('Final assignment - 严格调试模式', {
      finalAssignment: assignment,
      contextLength: primaryContext.length,
      hasNoteContext: !!options.noteContext,
      hasFolderContext: !!options.folderContext
    });

    let provider = this.providerManager.getProvider(assignment.providerId);

    // If assigned provider not found, try to find any available provider
    if (!provider) {
      logger.warn('Assigned provider not found, looking for fallback', { assignedProviderId: assignment.providerId });

      // Try to find any enabled provider
      const enabledProviders = this.settings.providers.filter(p => p.enabled);

      if (enabledProviders.length === 0) {
        logger.error('No enabled providers found', {
          totalProviders: this.settings.providers.length,
          allProviders: this.settings.providers.map(p => ({ id: p.id, enabled: p.enabled, hasApiKey: !!p.apiKey }))
        });

        throw new Error(
          '没有可用的AI服务提供商。\n\n' +
          '请按以下步骤解决：\n' +
          '1. 在设置中启用至少一个服务提供商\n' +
          '2. 或者配置API密钥并启用提供商\n' +
          '3. 当前配置的所有提供商都被禁用了'
        );
      }

      if (enabledProviders.length > 0) {
        const fallbackProvider = enabledProviders[0];
        logger.info('Using fallback provider', { fallbackProviderId: fallbackProvider.id });
        provider = this.providerManager.getProvider(fallbackProvider.id);

        // Update the assignment to use the fallback
        if (provider) {
          assignment.providerId = fallbackProvider.id;
          assignment.modelId = fallbackProvider.models[0]?.id || assignment.modelId;

          logger.info('Updated assignment to use fallback provider', {
            newProviderId: assignment.providerId,
            newModelId: assignment.modelId
          });
        }
      }
    }

    if (!provider) {
      logger.error('No provider found', {
        assignedProviderId: assignment.providerId,
        availableProviders: this.settings.providers.map(p => ({
          id: p.id,
          enabled: p.enabled,
          hasApiKey: !!p.apiKey,
          name: p.name
        }))
      });

      // 提供更详细的错误信息和解决方案
      const providerList = this.settings.providers.map(p =>
        `- ${p.name} (${p.id}): ${p.enabled ? '已启用' : '已禁用'}${p.apiKey ? ' (已配置API密钥)' : ' (未配置API密钥)'}`
      ).join('\n');

      throw new Error(
        `没有可用的AI服务提供商。\n\n` +
        `当前配置：\n${providerList}\n\n` +
        `请按以下步骤解决：\n` +
        `1. 打开插件设置\n` +
        `2. 选择一个服务提供商\n` +
        `3. 配置API密钥\n` +
        `4. 启用该提供商\n\n` +
        `或者直接在设置中启用已配置的提供商。`
      );
    }

    // Create request
    const request: TextGenRequest = {
      model: assignment.modelId,
      prompt: prompt,
      context: primaryContext,
      maxTokens: Math.min(config.maxOutputLength * 2, 2000), // Approximate tokens
      stream: config.outputMode === 'stream'
    };

    try {
      eventBus.emit('mode-execution-started', { mode: DialogModeEnum.CONTINUE, request });

      if (config.outputMode === 'stream') {
        logger.info('Starting stream output - 严格按照设计文档', {
          insertionPosition: insertionPosition,
          hasPosition: !!options.position,
          position: options.position
        });

        await this.runWithFallback(async (activeProvider, activeModel) => {
          request.model = activeModel;
          await this.streamOutput(editor, insertionPosition, request, activeProvider, options);
        }, provider, assignment);

        logger.info('Stream output completed - 严格按照设计文档', {
          insertionPosition: insertionPosition,
          hasPosition: !!options.position
        });

        if (trigger.shouldDelete) {
          logger.info('Calling removeAtSymbol - 严格按照设计文档', {
            position: cursor
          });
          this.removeAtSymbol(editor, cursor);
        } else {
          logger.info('No position provided, skipping @ symbol removal - 严格按照设计文档');
        }
      }

      eventBus.emit('mode-execution-completed', { mode: DialogModeEnum.CONTINUE });
    } catch (error) {
      eventBus.emit('mode-execution-error', { mode: DialogModeEnum.CONTINUE, error: error as Error });
      throw error;
    }
  }

  private async runWithFallback(
    executor: (provider: any, modelId: string) => Promise<void>,
    provider: any,
    assignment: { providerId: string; modelId: string }
  ): Promise<void> {
    try {
      await executor(provider, assignment.modelId);
    } catch (error) {
      const fallbackAssignment = this.settings.modelAssignment.text;
      const shouldFallback = assignment.providerId !== fallbackAssignment.providerId;
      if (!shouldFallback) {
        throw error;
      }

      const fallbackProvider = this.providerManager.getProvider(fallbackAssignment.providerId);
      if (!fallbackProvider) {
        throw error;
      }

      new Notice(`当前模型不可用，已切换至 ${fallbackAssignment.providerId}`);
      logger.warn('Provider fallback triggered', {
        from: assignment.providerId,
        to: fallbackAssignment.providerId
      });

      await executor(fallbackProvider, fallbackAssignment.modelId);
    }
  }

  private extractContext(editor: Editor, cursor: EditorPosition, maxLength: number): string {
    const doc = editor.getValue();
    const rawOffset = editor.posToOffset(cursor);
    const docLength = doc.length;

    // CRITICAL FIX: clamp raw offset to document bounds to avoid invalid slices
    const clampedOffset = Math.min(Math.max(rawOffset, 0), docLength);

    // CRITICAL FIX: align extraction offset with the actual @ trigger if possible
    const { extractionOffset, foundTrigger } = this.resolveExtractionOffset(doc, clampedOffset, maxLength);

    const beforeCursor = doc.slice(0, extractionOffset);
    const sanitized = this.removeTrailingTrigger(beforeCursor);
    const mode = this.settings.modes.continue.contextExtractionMode ?? 'characters';

    let context = '';
    switch (mode) {
      case 'words':
        context = this.extractContextByWords(sanitized, maxLength);
        break;
      case 'paragraphs':
        context = this.extractContextByParagraphs(sanitized, maxLength);
        break;
      case 'characters':
      default:
        context = this.extractContextByCharacters(sanitized, maxLength);
        break;
    }

    logger.info('Context extraction completed - 严格调试模式', {
      mode,
      requestedLength: maxLength,
      contextLength: context.length,
      contextPreview: context.slice(-120),
      rawOffset,
      clampedOffset,
      extractionOffset,
      foundTrigger
    });

    return context;
  }

  /**
   * Try to align the extraction offset with the actual @ trigger so that:
   * - Context stops *before* the @ symbol
   * - Even if the incoming cursor is off by one (common in keyup/debounce flows),
   *   we still capture the correct preceding text.
   */
  private resolveExtractionOffset(doc: string, offset: number, searchLimit: number): { extractionOffset: number; foundTrigger: boolean } {
    const docLength = doc.length;
    let extractionOffset = offset;
    let foundTrigger = false;

    // Helper to stop before a located trigger
    const stopBefore = (idx: number): number => Math.max(0, Math.min(idx, docLength));

    // Case 1: cursor is right after @
    if (offset > 0 && doc[offset - 1] === '@') {
      extractionOffset = stopBefore(offset - 1);
      foundTrigger = true;
    }
    // Case 2: cursor is on @
    else if (offset < docLength && doc[offset] === '@') {
      extractionOffset = stopBefore(offset);
      foundTrigger = true;
    }
    // Case 3: search backwards for nearest @ within a reasonable window
    else {
      const start = Math.max(0, offset - Math.max(50, Math.min(searchLimit, 4000)));
      for (let i = offset - 1; i >= start; i--) {
        if (doc[i] === '@') {
          extractionOffset = stopBefore(i);
          foundTrigger = true;
          break;
        }
      }
    }

    return { extractionOffset, foundTrigger };
  }

  private resolveTriggerPosition(editor: Editor, provided?: EditorPosition): {
    contextPosition: EditorPosition;
    insertionPosition: EditorPosition;
    shouldDelete: boolean;
    source: 'provided' | 'heuristic' | 'cursor';
  } {
    const clamp = (pos: EditorPosition): EditorPosition => {
      const line = Math.max(0, Math.min(pos.line, editor.lastLine()));
      const lineText = editor.getLine(line) || '';
      const ch = Math.max(0, Math.min(pos.ch, lineText.length));
      return { line, ch };
    };

    if (provided) {
      const c = clamp(provided);
      return {
        contextPosition: c,
        insertionPosition: { line: c.line, ch: c.ch + 1 },
        shouldDelete: true,
        source: 'provided'
      };
    }

    const cursor = editor.getCursor();
    const lineText = editor.getLine(cursor.line) || '';
    const nearestAt = this.findNearestLooseAt(lineText, cursor.ch);

    if (nearestAt !== -1) {
      const pos = clamp({ line: cursor.line, ch: nearestAt });
      return {
        contextPosition: pos,
        insertionPosition: { line: pos.line, ch: pos.ch + 1 },
        shouldDelete: false, // 避免误删，将删除动作限定在明确位置
        source: 'heuristic'
      };
    }

    const fallback = clamp(cursor);
    return {
      contextPosition: fallback,
      insertionPosition: fallback,
      shouldDelete: false,
      source: 'cursor'
    };
  }

  private findNearestLooseAt(line: string, cursorCh: number): number {
    if (!line) return -1;
    const window = 30;
    const start = Math.max(0, cursorCh - window);
    const end = Math.min(line.length, cursorCh + window);
    let best = -1;
    let bestDist = Number.MAX_SAFE_INTEGER;

    for (let i = start; i < end; i++) {
      if (line[i] !== '@') continue;
      const dist = Math.abs(i - cursorCh);
      const word = this.extractWord(line, i);
      if (/^[\\w.+-]+@[\\w.-]+$/.test(word)) continue;
      if (dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    }

    return best;
  }

  private removeTrailingTrigger(text: string): string {
    return text.replace(/[@#]\s*$/, '');
  }

  private extractContextByCharacters(text: string, limit: number): string {
    if (!text) return '';
    const safeLimit = Math.max(0, limit);
    return safeLimit > 0 ? text.slice(-safeLimit) : text;
  }

  private extractContextByWords(text: string, wordLimit: number): string {
    if (!text) return '';
    const tokens = text.trim().split(/\s+/);
    const safeLimit = Math.max(1, wordLimit || 1);
    const slice = tokens.slice(-safeLimit);
    return slice.join(' ');
  }

  private extractContextByParagraphs(text: string, paragraphLimit: number): string {
    if (!text) return '';
    const paragraphs = text
      .split(/\n\s*\n/)
      .map(p => p.trim())
      .filter(Boolean);
    const safeLimit = Math.max(1, paragraphLimit || 1);
    const slice = paragraphs.slice(-safeLimit);
    return slice.join('\n\n');
  }

  private removeAtSymbol(editor: Editor, atPosition: EditorPosition): void {
    // 严格按照设计文档 - 删除@符号
    const line = editor.getLine(atPosition.line);

    if (!line) {
      logger.error('Line not found for @ symbol removal - 严格按照设计文档', {
        lineNumber: atPosition.line,
        position: atPosition
      });
      return;
    }

    const lineLength = line.length;

    // CRITICAL FIX: 确保位置在有效范围内
    if (atPosition.ch >= lineLength) {
      logger.error('Position out of bounds for @ symbol removal - 严格按照设计文档', {
        atPosition: atPosition,
        lineLength: lineLength,
        lineContent: line
      });
      return;
    }

    const atChar = line[atPosition.ch];

    logger.info('Removing @ symbol - 严格按照设计文档', {
      atPosition: atPosition,
      line: atPosition.line,
      character: atPosition.ch,
      currentChar: atChar,
      fullLine: line,
      lineLength: lineLength
    });

    if (atChar === '@') {
      // 删除@符号 - 用空字符串替换它
      const deleteFrom = { line: atPosition.line, ch: atPosition.ch };
      const deleteTo = { line: atPosition.line, ch: atPosition.ch + 1 };

      // CRITICAL FIX: 再次检查删除范围是否有效
      if (deleteTo.ch > lineLength) {
        logger.error('Delete range out of bounds - 严格按照设计文档', {
          deleteFrom: deleteFrom,
          deleteTo: deleteTo,
          lineLength: lineLength
        });
        return;
      }

      editor.replaceRange('', deleteFrom, deleteTo);

      logger.info('@ symbol removed successfully - 严格按照设计文档', {
        deleteFrom: deleteFrom,
        deleteTo: deleteTo
      });
    } else {
      logger.warn('Character at position is not @ symbol - 严格按照设计文档', {
        expected: '@',
        actual: atChar,
        position: atPosition,
        lineContent: line
      });
    }
  }

  private async streamOutput(editor: Editor, position: EditorPosition, request: TextGenRequest, provider: any, options: ModeExecutionOptions = {}): Promise<void> {
    // 严格按照设计文档实现 - 简单直接的流式输出
    // 首先转换请求格式
    const aiRequest: AIRequest = {
      model: request.model,
      prompt: request.prompt,
      systemPrompt: request.systemPrompt,
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      stream: request.stream,
      context: request.context, // 重要：传递上下文
      noteContext: options.noteContext,
      folderContext: options.folderContext
    };

    logger.info('Stream output request - 严格按照设计文档', {
      textRequest: request,
      aiRequest: aiRequest
    });

    const stream = await provider.streamText(aiRequest);
    const reader = stream.getReader();

    // 使用传入的位置 - 严格按照设计文档
    let currentPos = this.ensureGapBeforeStreaming(editor, position);
    const continueConfig = this.settings.modes.continue;
    let aggregatedText = '';

    logger.info('Stream output - 严格按照设计文档', {
      startPosition: position,
      requestPrompt: request.prompt,
      requestContext: request.context
    });

    try {
      while (true) {
        // CRITICAL FIX: Check for abort signal before each read
        if (options.signal?.aborted) {
          logger.info('Stream output aborted by signal');
          break;
        }

        const { done, value } = await reader.read();
        if (done) break;

        // CRITICAL FIX: Check for abort signal after read as well
        if (options.signal?.aborted) {
          logger.info('Stream output aborted after read');
          break;
        }

        // 严格按照设计文档 - 逐字符插入
        logger.info('Inserting text chunk', {
          text: value,
          position: currentPos,
          textLength: value.length
        });

        // CRITICAL FIX: 确保位置在有效范围内
        const docLength = editor.getLine(currentPos.line)?.length || 0;
        const safePosition = {
          line: currentPos.line,
          ch: Math.min(currentPos.ch, docLength) // 确保不超过行长度
        };

        logger.info('Safe position calculation - 严格按照设计文档', {
          originalPosition: currentPos,
          safePosition: safePosition,
          lineLength: docLength,
          textToInsert: value
        });

        editor.replaceRange(value, safePosition);

        // 更新位置用于下一个插入 - 严格按照设计文档
        currentPos = {
          line: safePosition.line,
          ch: safePosition.ch + value.length
        };

        aggregatedText += value;

        // CRITICAL FIX: 确保更新后的位置仍然有效
        const newLineLength = editor.getLine(currentPos.line)?.length || 0;
        if (currentPos.ch > newLineLength) {
          logger.warn('Updated position beyond line length, adjusting - 严格按照设计文档', {
            currentPos: currentPos,
            newLineLength: newLineLength,
            valueInserted: value
          });
          currentPos.ch = newLineLength;
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (continueConfig.completeParagraph && aggregatedText.trim().length > 0) {
      this.ensureParagraphBoundary(editor, currentPos);
    }
  }

  private ensureGapBeforeStreaming(editor: Editor, position: EditorPosition): EditorPosition {
    const lineText = editor.getLine(position.line) ?? '';
    const charBefore = position.ch > 0 ? lineText[position.ch - 1] : '';
    if (charBefore && /\S/.test(charBefore) && charBefore !== ' ') {
      editor.replaceRange(' ', position);
      return { line: position.line, ch: position.ch + 1 };
    }
    return position;
  }

  private ensureParagraphBoundary(editor: Editor, position: EditorPosition): void {
    const lineText = editor.getLine(position.line) ?? '';
    const charBefore = position.ch > 0 ? lineText[position.ch - 1] : '';
    const insertText = charBefore === '\n' ? '\n' : '\n\n';
    editor.replaceRange(insertText, position);
  }

  // private async completeOutput(editor: Editor, position: EditorPosition, request: TextGenRequest, _provider: any): Promise<void> {
  //   const response = await _provider.generateText(request);
  //   editor.replaceRange(response, position);
  // }
}

// Rewrite Mode Implementation
class RewriteMode implements ModeHandler {
  constructor(
    private app: App,
    private settings: FlowAIPluginSettings,
    private providerManager: ProviderManager
  ) {}

  async execute(editor: Editor, options: ModeExecutionOptions): Promise<void> {
    logger.info('Executing rewrite mode', options);

    const config = this.settings.modes.rewrite;
    const selectedText = editor.getSelection();

    if (!selectedText) {
      throw new Error('没有选中文本进行改写');
    }

    const prompt = options.prompt || config.defaultPromptTemplate;

    // CRITICAL FIX: 动态模型分配 - 优先使用用户选择的提供商和模型
    let assignment = this.settings.modelAssignment.text;

    // CRITICAL FIX: 如果用户通过对话框选择了特定的提供商和模型，优先使用用户的选择
    if (options.providerId && options.modelId) {
      logger.info('Using user-selected provider and model from dialog - RewriteMode', {
        userSelectedProviderId: options.providerId,
        userSelectedModelId: options.modelId
      });

      assignment = {
        providerId: options.providerId,
        modelId: options.modelId
      };
    }

    const provider = this.providerManager.getProvider(assignment.providerId);
    if (!provider) {
      throw new Error(`Provider ${assignment.providerId} not found`);
    }

    // Create request
    const request: TextGenRequest = {
      model: assignment.modelId,
      prompt: `${prompt}\n\n原文：${selectedText}`,
      maxTokens: Math.min(config.maxOutputLength * 2, 2000),
      stream: false // Use complete output for rewrite
    };

    try {
      eventBus.emit('mode-execution-started', { mode: DialogModeEnum.REWRITE, request });

      const selectionStart = editor.getCursor('from');
      const selectionEnd = editor.getCursor('to');
      const candidateCount = Math.max(1, config.candidateCount || 1);
      const candidates = await this.generateRewriteCandidates(provider, request, candidateCount);

      if (candidates.length === 0) {
        throw new Error('未生成改写结果');
      }

      const applyRewrite = (text: string) => {
        editor.replaceRange(text, selectionStart, selectionEnd);
        new Notice('改写已应用');
      };

      if (candidates.length === 1) {
        const singleText = candidates[0];
        const modal = createRewritePreviewModal(this.app, {
          originalText: selectedText,
          rewrittenText: singleText,
          config,
          onAccept: () => applyRewrite(singleText),
          onReject: () => {
            new Notice('已保留原文');
          }
        });
        modal.open();
      } else {
        const modal = createRewriteCandidatesModal(this.app, {
          originalText: selectedText,
          candidates,
          onAccept: (text) => applyRewrite(text),
          onPreview: (text) => {
            const preview = createRewritePreviewModal(this.app, {
              originalText: selectedText,
              rewrittenText: text,
              config,
              onAccept: () => applyRewrite(text),
              onReject: () => {
                new Notice('已保留原文');
              }
            });
            preview.open();
          }
        });
        modal.open();
      }

      eventBus.emit('mode-execution-completed', { mode: DialogModeEnum.REWRITE });
    } catch (error) {
      eventBus.emit('mode-execution-error', { mode: DialogModeEnum.REWRITE, error: error as Error });
      throw error;
    }
  }

  private async generateRewriteCandidates(provider: any, request: TextGenRequest, count: number): Promise<string[]> {
    const candidates: string[] = [];
    const seen = new Set<string>();
    let attempts = 0;

    while (candidates.length < count && attempts < count * 3) {
      attempts++;
      const text = (await provider.generateText(request)).trim();
      if (text && !seen.has(text)) {
        seen.add(text);
        candidates.push(text);
      }
    }

    return candidates;
  }
}

// Image Generation Mode Implementation
class ImageGenMode implements ModeHandler {
  constructor(
    private app: App,
    private settings: FlowAIPluginSettings,
    private providerManager: ProviderManager
  ) {}

  async execute(editor: Editor, options: ModeExecutionOptions): Promise<void> {
    logger.info('Executing image generation mode', options);

    const config = this.settings.modes.imageGen;
    const prompt = options.prompt;

    if (!prompt) {
      throw new Error('图片生成需要提示词');
    }

    // CRITICAL FIX: 动态模型分配 - 优先使用用户选择的提供商和模型
    let assignment = this.settings.modelAssignment.image;

    // CRITICAL FIX: 如果用户通过对话框选择了特定的提供商和模型，优先使用用户的选择
    if (options.providerId && options.modelId) {
      logger.info('Using user-selected provider and model from dialog - ImageGenMode', {
        userSelectedProviderId: options.providerId,
        userSelectedModelId: options.modelId
      });

      assignment = {
        providerId: options.providerId,
        modelId: options.modelId
      };
    }

    if (!assignment.providerId) {
      throw new Error('未配置图片生成服务提供商');
    }

    const provider = this.providerManager.getProvider(assignment.providerId);
    if (!provider) {
      throw new Error(`Provider ${assignment.providerId} not found`);
    }

    // Create request
    const requestedCount = Math.min((options as any)?.imageCount ?? config.defaultCount, config.maxCount);
    const request: ImageGenRequest = {
      model: assignment.modelId,
      prompt: prompt,
      n: requestedCount,
      size: (options as any)?.imageSize ?? config.defaultSize,
      quality: (options as any)?.imageQuality ?? config.defaultQuality
    };

    try {
      eventBus.emit('mode-execution-started', { mode: DialogModeEnum.IMAGE_GEN, request });

      if (typeof provider.generateImages !== 'function') {
        throw new Error('当前提供商不支持图片生成');
      }

      const images = await provider.generateImages(request);

      await this.insertImages(editor, images, config, prompt);

      eventBus.emit('mode-execution-completed', { mode: DialogModeEnum.IMAGE_GEN });
    } catch (error) {
      eventBus.emit('mode-execution-error', { mode: DialogModeEnum.IMAGE_GEN, error: error as Error });
      throw error;
    }
  }

  private async insertImages(editor: Editor, images: Blob[], config: ImageGenConfig, prompt: string): Promise<void> {
    let insertPosition = this.getImageInsertPosition(editor, config.insertPosition);

    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      if (!image) continue;

      // Save image to vault
      const fileName = this.generateFileName(config.fileNamePattern, i);
      const filePath = `${config.savePath}/${fileName}`;

      const savedPath = await this.saveImageToVault(filePath, image);

      // Insert markdown
      const markdown = this.buildImageMarkdown(savedPath, prompt, config.addCaption, config.insertStyle);
      editor.replaceRange(markdown, insertPosition);

      // Update position for next image
      insertPosition = editor.getCursor();
    }
  }

  private generateFileName(pattern: string, index: number): string {
    return pattern
      .replace('{timestamp}', Date.now().toString())
      .replace('{index}', index.toString());
  }

  private async saveImageToVault(filePath: string, image: Blob): Promise<string> {
    const normalizedPath = filePath.replace(/\\/g, '/');
    const parts = normalizedPath.split('/');
    const fileName = parts.pop() || `flowai-image-${Date.now()}.png`;
    const folderPath = parts.join('/');

    if (folderPath) {
      const exists = await this.app.vault.adapter.exists(folderPath);
      if (!exists) {
        await this.app.vault.createFolder(folderPath);
      }
    }

    let targetPath = folderPath ? `${folderPath}/${fileName}` : fileName;
    let counter = 1;
    while (await this.app.vault.adapter.exists(targetPath)) {
      const dotIndex = fileName.lastIndexOf('.');
      const base = dotIndex >= 0 ? fileName.slice(0, dotIndex) : fileName;
      const ext = dotIndex >= 0 ? fileName.slice(dotIndex) : '';
      targetPath = folderPath ? `${folderPath}/${base}-${counter}${ext}` : `${base}-${counter}${ext}`;
      counter++;
    }

    const arrayBuffer = await image.arrayBuffer();
    await this.app.vault.createBinary(targetPath, new Uint8Array(arrayBuffer));
    return targetPath;
  }

  private buildImageMarkdown(filePath: string, alt: string, addCaption: boolean, style: ImageGenConfig['insertStyle']): string {
    const base = `![${alt}](${filePath})`;
    if (style === 'inline') {
      return `${base} `;
    }
    if (addCaption) {
      return `${base}\n*${alt}*\n\n`;
    }
    return `${base}\n\n`;
  }

  private getImageInsertPosition(editor: Editor, position: ImageGenConfig['insertPosition']): EditorPosition {
    const cursor = editor.getCursor();
    switch (position) {
      case 'cursor':
        return cursor;
      case 'end':
        return { line: editor.lastLine(), ch: editor.getLine(editor.lastLine()).length };
      case 'next-line':
      default:
        return { line: cursor.line + 1, ch: 0 };
    }
  }
}

class VisionMode implements ModeHandler {
  constructor(
    private settings: FlowAIPluginSettings,
    private providerManager: ProviderManager
  ) {}

  async execute(editor: Editor, options: ModeExecutionOptions): Promise<void> {
    logger.info('Executing vision mode', options);

    const config = this.settings.modes.vision;
    const images = options.images ?? [];

    if (!images.length) {
      throw new Error('请至少上传一张图片');
    }

    let assignment = this.settings.modelAssignment.vision;

    if (options.providerId && options.modelId) {
      assignment = {
        providerId: options.providerId,
        modelId: options.modelId
      };
    }

    if (!assignment.providerId) {
      const fallback = this.settings.providers.find(p => p.enabled);
      if (fallback) {
        assignment = {
          providerId: fallback.id,
          modelId: fallback.models[0]?.id || ''
        };
      }
    }

    const provider = assignment.providerId ? this.providerManager.getProvider(assignment.providerId) : undefined;
    if (!provider) {
      throw new Error('未找到可用的图像识别提供商');
    }

    const prompt = options.prompt || config.defaultPrompt;
    const maxImages = Math.max(1, config.maxImages);
    const samples = images.slice(0, maxImages);
    const results: string[] = [];

    for (const image of samples) {
      const analysis = await provider.analyzeImage(image, prompt, assignment.modelId);
      results.push(analysis);
    }

    const insertPosition = this.getInsertPosition(editor, config.insertPosition);
    const output = results
      .map((text, idx) => `**图片${idx + 1}分析：**\n${text}\n`)
      .join('\n');

    editor.replaceRange(`${output}\n`, insertPosition);
  }

  private getInsertPosition(editor: Editor, position: VisionConfig['insertPosition']): EditorPosition {
    const cursor = editor.getCursor();
    switch (position) {
      case 'cursor':
        return cursor;
      case 'end':
        return { line: editor.lastLine(), ch: editor.getLine(editor.lastLine()).length };
      case 'next-line':
      default:
        return { line: cursor.line + 1, ch: 0 };
    }
  }
}

// Free Chat Mode Implementation
class FreeChatMode implements ModeHandler {
  constructor(
    private settings: FlowAIPluginSettings,
    private providerManager: ProviderManager,
    private contextManager: ContextManager
  ) {}

  private conversationHistory: { role: 'user' | 'assistant'; content: string }[] = [];

  async execute(editor: Editor, options: ModeExecutionOptions): Promise<void> {
    logger.info('Executing free chat mode', options);

    const config = this.settings.modes.freeChat;
    const prompt = options.prompt?.trim();

    if (!prompt) {
      throw new Error('请输入对话内容');
    }

    // Build context
    let fullContext = '';

    if (config.preserveHistory && this.conversationHistory.length > 0) {
      const historyText = this.conversationHistory
        .map(entry => `${entry.role === 'user' ? '用户' : 'FlowAI'}: ${entry.content}`)
        .join('\n');
      fullContext += `## 历史对话\n${historyText}\n`;
    } else if (!config.preserveHistory) {
      this.conversationHistory = [];
    }

    if (options.noteContext && config.enableNoteContext) {
      const noteContext = await this.contextManager.getNoteContext(options.noteContext);
      fullContext += noteContext;
    }

    if (options.folderContext && config.enableFolderContext) {
      const folderContext = await this.contextManager.getFolderContext(options.folderContext);
      fullContext += folderContext;
    }

    // CRITICAL FIX: 动态模型分配 - 优先使用用户选择的提供商和模型
    let assignment = this.settings.modelAssignment.text;

    // CRITICAL FIX: 如果用户通过对话框选择了特定的提供商和模型，优先使用用户的选择
    if (options.providerId && options.modelId) {
      logger.info('Using user-selected provider and model from dialog - FreeChatMode', {
        userSelectedProviderId: options.providerId,
        userSelectedModelId: options.modelId
      });

      assignment = {
        providerId: options.providerId,
        modelId: options.modelId
      };
    }

    const provider = this.providerManager.getProvider(assignment.providerId);
    if (!provider) {
      throw new Error(`Provider ${assignment.providerId} not found`);
    }

    // Create request
    const request: TextGenRequest = {
      model: assignment.modelId,
      prompt: prompt,
      context: fullContext,
      maxTokens: 2000,
      stream: true
    };

    try {
      eventBus.emit('mode-execution-started', { mode: DialogModeEnum.FREE_CHAT, request });

      let responseText = '';

      if (config.preserveHistory) {
        this.appendHistory('user', prompt, config.maxHistoryLength);
      }

      if (config.outputToEditor) {
        const insertPosition = this.getInsertPosition(editor, config.outputPosition);

        responseText = await this.streamOutput(editor, insertPosition, request, provider, options);

        if (config.preserveHistory && responseText) {
          this.appendHistory('assistant', responseText, config.maxHistoryLength);
        }
      }

      if (responseText) {
        eventBus.emit('free-chat-response', { prompt, response: responseText });
      }

      eventBus.emit('mode-execution-completed', { mode: DialogModeEnum.FREE_CHAT });
    } catch (error) {
      eventBus.emit('mode-execution-error', { mode: DialogModeEnum.FREE_CHAT, error: error as Error });
      throw error;
    }
  }

  private getInsertPosition(editor: Editor, position: string): EditorPosition {
    switch (position) {
      case 'cursor':
        return editor.getCursor();
      case 'end':
        return { line: editor.lastLine(), ch: 0 };
      case 'selection':
        return editor.getCursor('to');
      default:
        return editor.getCursor();
    }
  }

  private async streamOutput(editor: Editor, position: EditorPosition, request: TextGenRequest, provider: any, options: ModeExecutionOptions = {}): Promise<string> {
    const stream = await provider.streamText(request);
    const reader = stream.getReader();

    let currentPosition = position;
    let totalOutput = '';

    try {
      while (true) {
        // CRITICAL FIX: Check for abort signal before each read
        if (options.signal?.aborted) {
          logger.info('Stream output aborted by signal');
          break;
        }

        const { done, value } = await reader.read();
        if (done) break;

        // CRITICAL FIX: Check for abort signal after read as well
        if (options.signal?.aborted) {
          logger.info('Stream output aborted after read');
          break;
        }

        editor.replaceRange(value, currentPosition);
        currentPosition = {
          line: currentPosition.line,
          ch: currentPosition.ch + value.length
        };
        totalOutput += value;
      }
    } finally {
      reader.releaseLock();
    }

    return totalOutput;
  }

  // private async completeOutput(editor: Editor, position: EditorPosition, request: TextGenRequest, _provider: any): Promise<void> {
  //   const response = await _provider.generateText(request);
  //   editor.replaceRange(response, position);
  // }
}

// Mode System - Main Controller
export class ModeSystem {
  private modes: Map<DialogMode, ModeHandler>;
  private currentOperation: { mode: DialogMode; abortController: AbortController } | undefined;

  constructor(
    private app: App,
    private settings: FlowAIPluginSettings,
    private providerManager: ProviderManager,
    private contextManager: ContextManager
  ) {
    this.modes = new Map();
    this.initializeModes();
  }

  private initializeModes(): void {
    this.modes.set(DialogModeEnum.CONTINUE, new ContinueMode(this.settings, this.providerManager, this.contextManager));
    this.modes.set(DialogModeEnum.REWRITE, new RewriteMode(this.app, this.settings, this.providerManager));
    this.modes.set(DialogModeEnum.IMAGE_GEN, new ImageGenMode(this.app, this.settings, this.providerManager));
    this.modes.set(DialogModeEnum.VISION, new VisionMode(this.settings, this.providerManager));
    this.modes.set(DialogModeEnum.FREE_CHAT, new FreeChatMode(this.settings, this.providerManager, this.contextManager));
  }

  detectMode(editor: Editor): DialogMode {
    const selectedText = editor.getSelection();
    return selectedText ? DialogModeEnum.REWRITE : DialogModeEnum.CONTINUE;
  }

  async execute(mode: DialogMode, data: DialogSubmitData): Promise<void> {
    logger.info('Executing mode', { mode, data });

    const handler = this.modes.get(mode);
    if (!handler) {
      throw new Error(`Unknown mode: ${mode}`);
    }

    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);

    if (!activeView) {
      throw new Error('No active markdown editor');
    }

    const editor = activeView.editor;

    // Create abort controller for this operation
    const abortController = new AbortController();

    // CRITICAL FIX: 从data.options中提取用户选择的提供商和模型
    const dialogImages = Array.isArray(data.options?.images) ? data.options?.images : undefined;

    const options: ModeExecutionOptions = {
      prompt: data.prompt || undefined,
      noteContext: data.noteContext || undefined,
      folderContext: data.folderContext || undefined,
      position: data.position || undefined,
      signal: abortController.signal, // 传递中断信号
      // CRITICAL FIX: 传递用户选择的提供商和模型
      providerId: data.options?.providerId,
      modelId: data.options?.modelId,
      images: dialogImages
    };

    logger.info('Mode execution options - 严格调试模式', {
      options: options,
      hasProviderId: !!options.providerId,
      hasModelId: !!options.modelId,
      providerId: options.providerId,
      modelId: options.modelId
    });

    this.currentOperation = { mode, abortController };

    try {
      await handler.execute(editor, options);
    } finally {
      this.currentOperation = undefined;
    }
  }

  async quickContinue(editor: Editor): Promise<void> {
    const continueHandler = this.modes.get(DialogModeEnum.CONTINUE);
    if (!continueHandler) {
      throw new Error('Continue mode not available');
    }

    await continueHandler.execute(editor, {});
  }

  async quickRewrite(editor: Editor, _selectedText: string): Promise<void> {
    const rewriteHandler = this.modes.get(DialogModeEnum.REWRITE);
    if (!rewriteHandler) {
      throw new Error('Rewrite mode not available');
    }

    await rewriteHandler.execute(editor, {});
  }

  abortCurrentOperation(): void {
    if (this.currentOperation) {
      this.currentOperation.abortController.abort();
      this.currentOperation = undefined;
      logger.info('Current operation aborted');
    }
  }

  isOperationActive(): boolean {
    return this.currentOperation !== undefined;
  }

  getAvailableModes(): DialogMode[] {
    return Array.from(this.modes.keys());
  }

  getModeHandler(mode: DialogMode): ModeHandler | undefined {
    return this.modes.get(mode);
  }

  private appendHistory(role: 'user' | 'assistant', content: string, maxHistory: number): void {
    this.conversationHistory.push({ role, content });
    const maxEntries = Math.max(1, maxHistory) * 2;
    if (this.conversationHistory.length > maxEntries) {
      this.conversationHistory.splice(0, this.conversationHistory.length - maxEntries);
    }
  }
}

// Factory function
export function createModeSystem(
  app: App,
  settings: FlowAIPluginSettings,
  providerManager: ProviderManager,
  contextManager: ContextManager
): ModeSystem {
  return new ModeSystem(app, settings, providerManager, contextManager);
}

// Export for use in other modules
export type { ModeHandler, ModeExecutionOptions };
