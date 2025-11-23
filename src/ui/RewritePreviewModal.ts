import { App, Modal } from 'obsidian';
import type { RewriteConfig } from '@/types';

interface RewritePreviewOptions {
  originalText: string;
  rewrittenText: string;
  config: RewriteConfig;
  onAccept: () => void;
  onReject: () => void;
}

export class RewritePreviewModal extends Modal {
  private originalText: string;
  private rewrittenText: string;
  private config: RewriteConfig;
  private onAccept: () => void;
  private onReject: () => void;

  constructor(app: App, options: RewritePreviewOptions) {
    super(app);
    this.originalText = options.originalText;
    this.rewrittenText = options.rewrittenText;
    this.config = options.config;
    this.onAccept = options.onAccept;
    this.onReject = options.onReject;
  }

  override onOpen(): void {
    this.titleEl.setText('改写预览');
    this.modalEl.addClass('flowai-rewrite-preview');

    const container = this.contentEl.createDiv('flowai-rewrite-preview__container');

    const originalSection = container.createDiv('flowai-rewrite-preview__section');
    originalSection.createEl('h3', { text: '原文' });
    const originalBox = originalSection.createDiv('flowai-rewrite-preview__text flowai-rewrite-preview__text--original');
    originalBox.setText(this.originalText);

    const newSection = container.createDiv('flowai-rewrite-preview__section');
    newSection.createEl('h3', { text: '改写候选' });
    const newBox = newSection.createDiv('flowai-rewrite-preview__text flowai-rewrite-preview__text--new');
    newBox.setText(this.rewrittenText);

    const footer = this.contentEl.createDiv('flowai-rewrite-preview__footer');
    const rejectBtn = footer.createEl('button', { text: this.config.rejectButtonText || '✗ 拒绝', cls: 'flowai-btn flowai-btn-secondary' });
    rejectBtn.addEventListener('click', () => {
      this.onReject();
      this.close();
    });

    const acceptBtn = footer.createEl('button', { text: this.config.acceptButtonText || '✓ 接受', cls: 'flowai-btn flowai-btn-primary' });
    acceptBtn.addEventListener('click', () => {
      this.onAccept();
      this.close();
    });
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}

export const createRewritePreviewModal = (
  app: App,
  options: RewritePreviewOptions
): RewritePreviewModal => new RewritePreviewModal(app, options);
