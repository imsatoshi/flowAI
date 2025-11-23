import { buildContextualPrompt, CONTEXT_PLACEHOLDER } from '@/utils/PromptBuilder';

describe('buildContextualPrompt', () => {
  const context = '这是上下文A。';

  it('injects context into template when placeholder exists', () => {
    const template = `请续写：${CONTEXT_PLACEHOLDER}`;
    const result = buildContextualPrompt(template, context);
    expect(result).toContain(context);
    expect(result).toBe(`请续写：${context}`);
  });

  it('wraps context when template lacks placeholder', () => {
    const template = '保持风格一致，写出下一段。';
    const result = buildContextualPrompt(template, context);
    expect(result).toContain('---上下文开始---');
    expect(result).toContain(context);
    expect(result.endsWith(template)).toBe(true);
  });

  it('falls back to template when context is empty', () => {
    const template = '直接回答用户问题。';
    expect(buildContextualPrompt(template, '')).toBe(template);
  });

  it('falls back to default line when both template and context are empty', () => {
    expect(buildContextualPrompt('', '')).toBe('请延续当前文本，保持语气一致。');
  });
});
