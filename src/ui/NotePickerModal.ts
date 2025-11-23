import { App, Modal, Notice } from 'obsidian';
import type { NotePickerConfig, TFile } from '@/types';

interface NotePickerModalOptions {
  config: NotePickerConfig;
  initialSelection?: TFile[];
  activeFolder?: string;
  onConfirm: (files: TFile[]) => void;
}

export class NotePickerModal extends Modal {
  private config: NotePickerConfig;
  private onConfirm: (files: TFile[]) => void;
  private allNotes: TFile[] = [];
  private scopedNotes: TFile[] = [];
  private filteredNotes: TFile[] = [];
  private selected = new Map<string, TFile>();
  private listEl!: HTMLElement;
  private previewEl?: HTMLElement;
  private infoEl?: HTMLElement;
  private searchInput?: HTMLInputElement;
  private highlightedIndex = -1;
  private listItems: HTMLElement[] = [];
  private activeFolder?: string;
  private metadataCache = this.app.metadataCache;
  private noteTags = new Map<string, string[]>();

  constructor(app: App, options: NotePickerModalOptions) {
    super(app);
    this.config = options.config;
    this.onConfirm = options.onConfirm;
    this.activeFolder = options.activeFolder;

    if (options.initialSelection) {
      options.initialSelection.forEach(file => {
        this.selected.set(file.path, file);
      });
    }
  }

  override async onOpen(): Promise<void> {
    this.titleEl.setText('选择笔记');
    this.modalEl.addClass('flowai-note-picker');

    this.allNotes = this.app.vault.getMarkdownFiles();
    this.noteTags = this.buildTagIndex(this.allNotes);
    this.scopedNotes = this.applyScopeFilter(this.allNotes);
    this.filteredNotes = [...this.scopedNotes];

    const searchContainer = this.contentEl.createDiv('flowai-note-picker__search');
    this.searchInput = searchContainer.createEl('input', {
      type: 'text',
      placeholder: '搜索笔记…'
    });
    this.searchInput.addEventListener('input', () => {
      this.filterNotes(this.searchInput!.value);
    });
    this.searchInput.addEventListener('keydown', (event) => this.handleKeyNavigation(event));

    const body = this.contentEl.createDiv('flowai-note-picker__body');
    this.listEl = body.createDiv('flowai-note-picker__list');
    if (this.config.showPreview) {
      this.previewEl = body.createDiv('flowai-note-picker__preview');
      this.previewEl.setText('选择笔记查看预览');
    }

    const footer = this.contentEl.createDiv('flowai-note-picker__footer');
    this.infoEl = footer.createDiv('flowai-note-picker__info');
    this.updateInfoText();

    const btnConfirm = footer.createEl('button', { text: '确认', cls: 'mod-cta' });
    btnConfirm.addEventListener('click', () => {
      this.onConfirm(Array.from(this.selected.values()));
      this.close();
    });

    const btnCancel = footer.createEl('button', { text: '取消' });
    btnCancel.addEventListener('click', () => this.close());

    this.renderList();
  }

  private buildTagIndex(files: TFile[]): Map<string, string[]> {
    const tagMap = new Map<string, string[]>();
    for (const file of files) {
      const cache = this.metadataCache.getFileCache(file);
      const tags = new Set<string>();
      cache?.tags?.forEach(tag => {
        if (tag.tag) tags.add(tag.tag.replace(/^#/, ''));
      });
      const frontmatterTags = cache?.frontmatter?.tags;
      if (typeof frontmatterTags === 'string') {
        tags.add(frontmatterTags.replace(/^#/, ''));
      } else if (Array.isArray(frontmatterTags)) {
        frontmatterTags.forEach((tag: string) => tags.add(tag.replace(/^#/, '')));
      }
      tagMap.set(file.path, Array.from(tags));
    }
    return tagMap;
  }

  private applyScopeFilter(files: TFile[]): TFile[] {
    switch (this.config.searchScope) {
      case 'current-folder': {
        const folder = this.activeFolder;
        if (!folder) return files;
        const normalized = folder.endsWith('/') ? folder : `${folder}/`;
        return files.filter(file => file.path === folder || file.path.startsWith(normalized));
      }
      case 'tags':
        return files.filter(file => (this.noteTags.get(file.path) || []).length > 0);
      case 'all':
      default:
        return files;
    }
  }

  private filterNotes(query: string): void {
    if (!query) {
      this.filteredNotes = [...this.scopedNotes];
      this.highlightedIndex = -1;
      this.renderList();
      return;
    }

    const normalized = query.toLowerCase();
    const ranked = this.scopedNotes
      .map(file => ({ file, score: this.getMatchScore(file, normalized) }))
      .filter(entry => entry.score < Number.POSITIVE_INFINITY)
      .sort((a, b) => a.score - b.score || a.file.basename.localeCompare(b.file.basename));
    this.filteredNotes = ranked.map(entry => entry.file);
    this.highlightedIndex = this.filteredNotes.length ? 0 : -1;
    this.renderList();
  }

  private getMatchScore(file: TFile, query: string): number {
    const name = file.basename.toLowerCase();
    const directIndex = name.indexOf(query);
    if (directIndex >= 0) {
      return directIndex;
    }

    if (!this.config.fuzzySearch) {
      return Number.POSITIVE_INFINITY;
    }

    let runningIndex = 0;
    let score = 0;
    for (const ch of query) {
      const nextIndex = name.indexOf(ch, runningIndex);
      if (nextIndex === -1) {
        return Number.POSITIVE_INFINITY;
      }
      score += nextIndex - runningIndex;
      runningIndex = nextIndex + 1;
    }
    return score;
  }

  private renderList(): void {
    if (!this.listEl) return;
    this.listEl.empty();
    this.listItems = [];

    if (this.filteredNotes.length === 0) {
      this.listEl.createDiv({ text: '没有匹配的笔记。' });
      return;
    }

    this.filteredNotes.slice(0, 200).forEach((file, index) => {
      const row = this.listEl.createDiv('flowai-note-picker__item');
      if (index === this.highlightedIndex) {
        row.addClass('is-highlighted');
      }
      this.listItems.push(row);
      const checkbox = row.createEl('input', { type: this.config.multiSelect ? 'checkbox' : 'radio' });
      checkbox.name = 'flowai-note-picker';
      checkbox.checked = this.selected.has(file.path);

      const label = row.createDiv('flowai-note-picker__label');
      label.createSpan({ text: file.basename, cls: 'flowai-note-picker__name' });
      label.createSpan({ text: file.path, cls: 'flowai-note-picker__path' });

      const tags = this.noteTags.get(file.path);
      if (tags && tags.length > 0) {
        const tagContainer = label.createDiv('flowai-note-picker__tags');
        tags.slice(0, 3).forEach(tag => {
          tagContainer.createSpan({ text: `#${tag}`, cls: 'flowai-note-picker__tag' });
        });
      }

      const toggleSelection = () => {
        if (this.config.multiSelect) {
          if (this.selected.has(file.path)) {
            this.selected.delete(file.path);
            checkbox.checked = false;
          } else {
            if (this.selected.size >= this.config.maxSelections) {
              new Notice(`最多选择 ${this.config.maxSelections} 篇笔记`);
              checkbox.checked = false;
              return;
            }
            this.selected.set(file.path, file);
            checkbox.checked = true;
          }
        } else {
          this.selected.clear();
          this.selected.set(file.path, file);
          this.listEl.querySelectorAll('input[type="radio"]').forEach(input => {
            (input as HTMLInputElement).checked = input === checkbox;
          });
        }

        this.updateInfoText();

        if (this.config.showPreview) {
          void this.showPreview(file);
        }
      };

      checkbox.addEventListener('change', toggleSelection);
      row.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).tagName !== 'INPUT') {
          toggleSelection();
          this.highlightedIndex = index;
          this.renderList();
        }
      });
    });
  }

  private handleKeyNavigation(event: KeyboardEvent): void {
    if (!this.filteredNotes.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.highlightedIndex = (this.highlightedIndex + 1) % this.filteredNotes.length;
      this.scrollHighlightedIntoView();
      this.renderList();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.highlightedIndex = (this.highlightedIndex - 1 + this.filteredNotes.length) % this.filteredNotes.length;
      this.scrollHighlightedIntoView();
      this.renderList();
    } else if (event.key === 'Enter' && this.highlightedIndex >= 0) {
      event.preventDefault();
      const file = this.filteredNotes[this.highlightedIndex];
      this.toggleSelectionForFile(file);
    }
  }

  private scrollHighlightedIntoView(): void {
    if (this.highlightedIndex < 0 || !this.listItems[this.highlightedIndex]) return;
    this.listItems[this.highlightedIndex].scrollIntoView({ block: 'nearest' });
  }

  private toggleSelectionForFile(file: TFile): void {
    if (this.config.multiSelect) {
      if (this.selected.has(file.path)) {
        this.selected.delete(file.path);
      } else {
        if (this.selected.size >= this.config.maxSelections) {
          new Notice(`最多选择 ${this.config.maxSelections} 篇笔记`);
          return;
        }
        this.selected.set(file.path, file);
      }
    } else {
      this.selected.clear();
      this.selected.set(file.path, file);
    }

    this.updateInfoText();
    if (this.config.showPreview) {
      void this.showPreview(file);
    }
    this.renderList();
  }

  private updateInfoText(): void {
    if (!this.infoEl) return;
    const scopeMap: Record<NotePickerConfig['searchScope'], string> = {
      all: '全部笔记',
      'current-folder': '当前文件夹',
      tags: '按标签'
    };
    const scope = scopeMap[this.config.searchScope ?? 'all'];
    this.infoEl.setText(`范围：${scope} · 已选择 ${this.selected.size}/${this.config.maxSelections}`);
  }

  private async showPreview(file: TFile): Promise<void> {
    if (!this.previewEl) return;
    this.previewEl.setText('加载预览中…');
    try {
      const content = await this.app.vault.read(file);
      const preview = content.split('\n').slice(0, 10).join('\n');
      this.previewEl.setText(preview || '（空内容）');
    } catch (error) {
      console.error(error);
      this.previewEl.setText('无法读取文件内容');
    }
  }
}

export const createNotePickerModal = (
  app: App,
  options: NotePickerModalOptions
): NotePickerModal => new NotePickerModal(app, options);
