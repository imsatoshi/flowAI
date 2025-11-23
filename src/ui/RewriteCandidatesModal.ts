import { App, Modal } from 'obsidian';

interface RewriteCandidatesModalOptions {
  originalText: string;
  candidates: string[];
  onAccept: (text: string) => void;
  onPreview: (text: string) => void;
}

export class RewriteCandidatesModal extends Modal {
  private originalText: string;
  private candidates: string[];
  private onAccept: (text: string) => void;
  private onPreview: (text: string) => void;

  constructor(app: App, options: RewriteCandidatesModalOptions) {
    super(app);
    this.originalText = options.originalText;
    this.candidates = options.candidates;
    this.onAccept = options.onAccept;
    this.onPreview = options.onPreview;
  }

  override onOpen(): void {
    this.titleEl.setText('选择改写结果');
    this.modalEl.addClass('flowai-rewrite-candidates');

    const description = this.contentEl.createDiv('flowai-rewrite-candidates__original');
    description.createEl('h3', { text: '原文' });
    description.createDiv({ text: this.originalText, cls: 'flowai-rewrite-candidates__original-text' });

    const list = this.contentEl.createDiv('flowai-rewrite-candidates__list');
    if (this.candidates.length === 0) {
      list.createSpan({ text: '没有生成可用的改写结果。' });
      return;
    }

    this.candidates.forEach((text, index) => {
      const card = list.createDiv('flowai-rewrite-candidates__card');
      card.createEl('h4', { text: `候选 ${index + 1}` });
      card.createDiv({ text, cls: 'flowai-rewrite-candidates__card-text' });

      const actions = card.createDiv('flowai-rewrite-candidates__actions');
      const previewBtn = actions.createEl('button', { text: '预览' });
      previewBtn.addEventListener('click', () => {
        this.onPreview(text);
      });

      const applyBtn = actions.createEl('button', { text: '应用', cls: 'mod-cta' });
      applyBtn.addEventListener('click', () => {
        this.onAccept(text);
        this.close();
      });
    });
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}

export const createRewriteCandidatesModal = (
  app: App,
  options: RewriteCandidatesModalOptions
): RewriteCandidatesModal => new RewriteCandidatesModal(app, options);
