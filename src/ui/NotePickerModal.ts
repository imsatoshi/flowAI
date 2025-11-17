import { App, Modal, Setting, Notice, TFile } from 'obsidian';
import type FlowAIPlugin from '@/main';

export class NotePickerModal extends Modal {
  private plugin: FlowAIPlugin;
  private selectedNotes: string[] = [];
  private onSelect: (notes: string[]) => void;
  private allNotes: TFile[];

  constructor(app: App, plugin: FlowAIPlugin, onSelect: (notes: string[]) => void) {
    super(app);
    this.plugin = plugin;
    this.onSelect = onSelect;
    this.allNotes = this.app.vault.getMarkdownFiles();
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('flowai-note-picker-modal');

    this.titleEl.setText('选择笔记');

    // Search input
    let searchTerm = '';
    const searchSetting = new Setting(contentEl)
      .setName('搜索笔记')
      .setDesc('输入笔记名称进行搜索')
      .addText(text => text
        .setPlaceholder('输入笔记名称...')
        .onChange(value => {
          searchTerm = value.toLowerCase();
          this.updateNotesList(contentEl, searchTerm);
        }));

    // Notes list container
    const notesContainer = contentEl.createDiv('flowai-notes-container');
    notesContainer.style.maxHeight = '400px';
    notesContainer.style.overflowY = 'auto';
    notesContainer.style.marginTop = '16px';

    // Initial render
    this.updateNotesList(contentEl, searchTerm);

    // Buttons
    const buttonContainer = contentEl.createDiv('flowai-modal-buttons');
    buttonContainer.style.marginTop = '24px';
    buttonContainer.style.display = 'flex';
    buttonContainer.style.gap = '12px';
    buttonContainer.style.justifyContent = 'flex-end';

    // Cancel button
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('取消')
        .onClick(() => {
          this.close();
        }));

    // Confirm button
    new Setting(buttonContainer)
      .addButton(button => button
        .setButtonText('确认选择')
        .setCta()
        .onClick(() => {
          this.onSelect(this.selectedNotes);
          this.close();
        }));
  }

  private updateNotesList(containerEl: HTMLElement, searchTerm: string): void {
    const notesContainer = containerEl.querySelector('.flowai-notes-container') as HTMLElement;
    if (!notesContainer) return;

    notesContainer.empty();

    const filteredNotes = this.allNotes.filter(file =>
      file.basename.toLowerCase().includes(searchTerm) ||
      file.path.toLowerCase().includes(searchTerm)
    );

    if (filteredNotes.length === 0) {
      notesContainer.createEl('p', {
        text: '未找到匹配的笔记',
        cls: 'flowai-empty-message'
      });
      return;
    }

    filteredNotes.forEach(file => {
      const noteItem = notesContainer.createDiv('flowai-note-item');
      noteItem.style.padding = '8px';
      noteItem.style.marginBottom = '4px';
      noteItem.style.border = '1px solid var(--background-modifier-border)';
      noteItem.style.borderRadius = '4px';
      noteItem.style.cursor = 'pointer';
      noteItem.style.display = 'flex';
      noteItem.style.alignItems = 'center';
      noteItem.style.gap = '8px';

      const checkbox = noteItem.createEl('input', {
        type: 'checkbox',
        cls: 'flowai-note-checkbox'
      });
      checkbox.checked = this.selectedNotes.includes(file.path);

      const noteInfo = noteItem.createDiv('flowai-note-info');
      noteInfo.style.flex = '1';

      noteInfo.createEl('div', {
        text: file.basename,
        cls: 'flowai-note-title'
      });

      noteInfo.createEl('div', {
        text: file.path,
        cls: 'flowai-note-path'
      });

      // Click handler
      noteItem.addEventListener('click', (e) => {
        if (e.target !== checkbox) {
          checkbox.checked = !checkbox.checked;
        }
        this.toggleNoteSelection(file.path, checkbox.checked);
      });

      checkbox.addEventListener('change', (e) => {
        this.toggleNoteSelection(file.path, (e.target as HTMLInputElement).checked);
      });
    });
  }

  private toggleNoteSelection(notePath: string, selected: boolean): void {
    if (selected) {
      if (!this.selectedNotes.includes(notePath)) {
        this.selectedNotes.push(notePath);
      }
    } else {
      this.selectedNotes = this.selectedNotes.filter(path => path !== notePath);
    }
  }

  onClose(): void {
    const { contentEl } = this;
    contentEl.empty();
  }
}

export const createNotePickerModal = (app: App, plugin: FlowAIPlugin, onSelect: (notes: string[]) => void): NotePickerModal => {
  return new NotePickerModal(app, plugin, onSelect);
};