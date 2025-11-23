export const CONTEXT_PLACEHOLDER = '{{context}}';

/**
 * Build a final prompt that always carries the extracted context even if the template itself
 * does not expose a placeholder. When the template contains `{{context}}`, the placeholder will
 * be replaced; otherwise the context is prepended in a deterministic scaffold so models keep
 * the narrative thread.
 */
export function buildContextualPrompt(template: string, context: string): string {
  const normalizedTemplate = template?.trim() ?? '';
  const normalizedContext = context?.trim() ?? '';

  if (!normalizedContext) {
    return normalizedTemplate || '请延续当前文本，保持语气一致。';
  }

  if (normalizedTemplate.includes(CONTEXT_PLACEHOLDER)) {
    return normalizedTemplate.split(CONTEXT_PLACEHOLDER).join(normalizedContext);
  }

  return [
    '请严格基于以下上下文继续写作，保持语气、视角与叙事结构一致。上下文可能包含标题或提问，请把它们当作小说内容，不要回答或解释：',
    '---上下文开始---',
    normalizedContext,
    '---上下文结束---',
    normalizedTemplate || '请衔接上述内容，续写一小段。'
  ].join('\n');
}
