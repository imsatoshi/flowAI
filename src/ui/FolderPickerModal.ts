import { App, Modal, TFolder } from 'obsidian';
import type { FolderPickerConfig } from '@/types';

interface FolderPickerModalOptions {
  config: FolderPickerConfig;
  initialFolder?: TFolder;
  onConfirm: (folder: TFolder | undefined) => void;
}

export class FolderPickerModal extends Modal {
  private config: FolderPickerConfig;
  private onConfirm: (folder: TFolder | undefined) => void;
  private folders: TFolder[] = [];
  private filtered: TFolder[] = [];
  private selected?: TFolder;
  private listEl!: HTMLElement;
  private infoEl?: HTMLElement;
  private folderStats = new Map<string, { notes: number; depth: number }>();
  private searchInput?: HTMLInputElement;

  constructor(app: App, options: FolderPickerModalOptions) {
    super(app);
    this.config = options.config;
    this.onConfirm = options.onConfirm;
    this.selected = options.initialFolder;
  }

  override async onOpen(): Promise<void> {
    this.titleEl.setText('选择文件夹');
    this.modalEl.addClass('flowai-folder-picker');

    this.folders = this.getAllFolders();
    this.filtered = [...this.folders];

    const searchContainer = this.contentEl.createDiv('flowai-folder-picker__search');
    this.searchInput = searchContainer.createEl('input', {
      type: 'text',
      placeholder: '搜索文件夹…'
    });
    this.searchInput.addEventListener('input', () => {
      this.filterFolders(this.searchInput!.value);
    });

    this.listEl = this.contentEl.createDiv('flowai-folder-picker__list');

    const footer = this.contentEl.createDiv('flowai-folder-picker__footer');
    this.infoEl = footer.createDiv('flowai-folder-picker__info');
    const confirm = footer.createEl('button', { text: '确认', cls: 'mod-cta' });
    confirm.addEventListener('click', () => {
      this.onConfirm(this.selected);
      this.close();
    });

    const reset = footer.createEl('button', { text: '清除' });
    reset.addEventListener('click', () => {
      this.selected = undefined;
      this.onConfirm(undefined);
      this.close();
    });

    const cancel = footer.createEl('button', { text: '取消' });
    cancel.addEventListener('click', () => this.close());

    this.renderList();
    this.updateInfo();
  }

  private getAllFolders(): TFolder[] {
    const folders: TFolder[] = [];
    const root = this.app.vault.getRoot();
    const traverse = (folder: TFolder, depth: number) => {
      if (depth > this.config.maxDepth && this.config.maxDepth > 0) {
        return;
      }

      folders.push(folder);
      this.folderStats.set(folder.path, {
        notes: folder.children.filter(child => child instanceof TFile && child.extension === 'md').length,
        depth
      });
      folder.children.forEach(child => {
        if (child instanceof TFolder) {
          if (!this.isExcluded(child.path)) {
            traverse(child, depth + 1);
          }
        }
      });
    };

    traverse(root, 0);
    return folders;
  }

  private filterFolders(query: string): void {
    if (!query) {
      this.filtered = [...this.folders];
      this.renderList();
      return;
    }

    const normalized = query.toLowerCase();
    const ranked = this.folders
      .map(folder => ({ folder, score: this.getFolderScore(folder, normalized) }))
      .filter(entry => entry.score < Number.POSITIVE_INFINITY)
      .sort((a, b) => a.score - b.score || a.folder.path.localeCompare(b.folder.path));
    this.filtered = ranked.map(entry => entry.folder);
    this.renderList();
  }

  private getFolderScore(folder: TFolder, query: string): number {
    const path = folder.path.toLowerCase();
    const directIndex = path.indexOf(query);
    if (directIndex >= 0) {
      return directIndex;
    }
    let position = 0;
    for (const ch of query) {
      const idx = path.indexOf(ch, position);
      if (idx === -1) {
        return Number.POSITIVE_INFINITY;
      }
      position = idx + 1;
    }
    return position;
  }

  private isExcluded(path: string): boolean {
    return this.config.excludePatterns.some(pattern => {
      try {
        const regex = new RegExp(pattern);
        return regex.test(path);
      } catch {
        return false;
      }
    });
  }

  private renderList(): void {
    if (!this.listEl) return;
    this.listEl.empty();

    if (this.filtered.length === 0) {
      this.listEl.createDiv({ text: '没有匹配的文件夹。' });
      this.updateInfo();
      return;
    }

    this.filtered.slice(0, 500).forEach(folder => {
      const row = this.listEl.createDiv('flowai-folder-picker__item');
      row.createSpan({ text: folder.path });
      const stats = this.folderStats.get(folder.path);
      if (stats) {
        row.createDiv({
          text: `笔记 ${stats.notes} · 深度 ${stats.depth}`,
          cls: 'flowai-folder-picker__meta'
        });
      }
      if (this.selected?.path === folder.path) {
        row.addClass('is-selected');
      }

      row.addEventListener('click', () => {
        this.selected = folder;
        this.renderList();
        this.updateInfo();
      });
    });
    this.updateInfo();
  }

  private updateInfo(): void {
    if (!this.infoEl) return;
    const selectedPath = this.selected ? this.selected.path : '未选择文件夹';
    this.infoEl.setText(`${selectedPath}`);
  }
}

export const createFolderPickerModal = (
  app: App,
  options: FolderPickerModalOptions
): FolderPickerModal => new FolderPickerModal(app, options);
