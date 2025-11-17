import { App, Modal, Setting, Notice, TFolder } from 'obsidian';
import type FlowAIPlugin from '@/main';

export class FolderPickerModal extends Modal {
  private plugin: FlowAIPlugin;
  private selectedFolder: string | null = null;
  private onSelect: (folder: string | null) => void;
  private allFolders: TFolder[];

  constructor(app: App, plugin: FlowAIPlugin, onSelect: (folder: string | null) => void) {
    super(app);
    this.plugin = plugin;
    this.onSelect = onSelect;
    this.allFolders = this.getAllFolders();
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('flowai-folder-picker-modal');

    this.titleEl.setText('选择文件夹');

    // Search input
    let searchTerm = '';
    const searchSetting = new Setting(contentEl)
      .setName('搜索文件夹')
      .setDesc('输入文件夹名称进行搜索')
      .addText(text => text
        .setPlaceholder('输入文件夹名称...')
        .onChange(value => {
          searchTerm = value.toLowerCase();
          this.updateFoldersList(contentEl, searchTerm);
        }));

    // Clear selection button
    new Setting(contentEl)
      .setName('清除选择')
      .setDesc('取消文件夹选择')
      .addButton(button => button
        .setButtonText('不选择任何文件夹')
        .setWarning()
        .onClick(() => {
          this.selectedFolder = null;
          this.onSelect(null);
          this.close();
        }));

    // Folders list container
    const foldersContainer = contentEl.createDiv('flowai-folders-container');
    foldersContainer.style.maxHeight = '400px';
    foldersContainer.style.overflowY = 'auto';
    foldersContainer.style.marginTop = '16px';

    // Initial render
    this.updateFoldersList(contentEl, searchTerm);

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
          this.onSelect(this.selectedFolder);
          this.close();
        }));
  }

  private getAllFolders(): TFolder[] {
    const folders: TFolder[] = [];
    const rootFolder = this.app.vault.getRoot();

    function collectFolders(folder: TFolder) {
      folders.push(folder);
      folder.children.forEach(child => {
        if (child instanceof TFolder) {
          collectFolders(child);
        }
      });
    }

    collectFolders(rootFolder);
    return folders;
  }

  private updateFoldersList(containerEl: HTMLElement, searchTerm: string): void {
    const foldersContainer = containerEl.querySelector('.flowai-folders-container') as HTMLElement;
    if (!foldersContainer) return;

    foldersContainer.empty();

    const filteredFolders = this.allFolders.filter(folder =>
      folder.name.toLowerCase().includes(searchTerm) ||
      folder.path.toLowerCase().includes(searchTerm)
    );

    if (filteredFolders.length === 0) {
      foldersContainer.createEl('p', {
        text: '未找到匹配的文件夹',
        cls: 'flowai-empty-message'
      });
      return;
    }

    // Create folder tree structure
    const rootFolder = this.app.vault.getRoot();
    this.renderFolderTree(foldersContainer, rootFolder, 0, searchTerm);
  }

  private renderFolderTree(container: HTMLElement, folder: TFolder, depth: number, searchTerm: string): void {
    const isVisible = folder.name.toLowerCase().includes(searchTerm) ||
                     folder.path.toLowerCase().includes(searchTerm);

    if (!isVisible && !this.hasVisibleChildren(folder, searchTerm)) {
      return;
    }

    const folderItem = container.createDiv('flowai-folder-item');
    folderItem.style.paddingLeft = `${depth * 20 + 8}px`;
    folderItem.style.paddingTop = '4px';
    folderItem.style.paddingBottom = '4px';
    folderItem.style.cursor = 'pointer';
    folderItem.style.display = 'flex';
    folderItem.style.alignItems = 'center';
    folderItem.style.gap = '8px';
    folderItem.style.borderRadius = '4px';

    if (this.selectedFolder === folder.path) {
      folderItem.style.backgroundColor = 'var(--background-modifier-active)';
    }

    folderItem.addEventListener('click', () => {
      // Clear previous selection
      const allItems = container.querySelectorAll('.flowai-folder-item');
      allItems.forEach(item => {
        (item as HTMLElement).style.backgroundColor = '';
      });

      // Select this folder
      this.selectedFolder = folder.path;
      folderItem.style.backgroundColor = 'var(--background-modifier-active)';
    });

    // Folder icon and name
    const folderIcon = folderItem.createEl('span', {
      text: '📁',
      cls: 'flowai-folder-icon'
    });

    const folderName = folderItem.createEl('span', {
      text: folder.name === '/' ? '根目录' : folder.name,
      cls: 'flowai-folder-name'
    });

    // Folder path
    const folderPath = folderItem.createEl('span', {
      text: folder.path,
      cls: 'flowai-folder-path'
    });
    folderPath.style.marginLeft = 'auto';
    folderPath.style.opacity = '0.6';
    folderPath.style.fontSize = '0.9em';

    // Render children
    const childFolders = folder.children.filter(child => child instanceof TFolder) as TFolder[];
    childFolders.forEach(childFolder => {
      this.renderFolderTree(container, childFolder, depth + 1, searchTerm);
    });
  }

  private hasVisibleChildren(folder: TFolder, searchTerm: string): boolean {
    return folder.children.some(child => {
      if (child instanceof TFolder) {
        return child.name.toLowerCase().includes(searchTerm) ||
               child.path.toLowerCase().includes(searchTerm) ||
               this.hasVisibleChildren(child, searchTerm);
      }
      return false;
    });
  }

  onClose(): void {
    const { contentEl } = this;
    contentEl.empty();
  }
}

export const createFolderPickerModal = (app: App, plugin: FlowAIPlugin, onSelect: (folder: string | null) => void): FolderPickerModal => {
  return new FolderPickerModal(app, plugin, onSelect);
};