---
created: 2025-11-18 14:50:16
Status:
  - 永久
tags:
  - AI工具
---
## 一、项目概述

### 1.1 项目背景

FlowAI 是一款专为 Obsidian 设计的 AI 增强型笔记插件，通过统一的符号驱动即时 AI 交互，实现笔记内容的智能续写、改写、图片生成与自由对话，打造沉浸式智能写作环境。

### 1.2 版本演进说明

FlowAI 2.0在 V1.1版本基础上进行了重大架构调整：

- **统一触发机制**：所有功能通过单一@符号或自定义快捷键触发，简化交互流程

- **智能模式切换**：根据编辑器状态（是否选中文本）自动切换续写/改写模式

- **四大核心模式**：续写、改写、生成图片、自由对话四种模式统一管理

- **灵活上下文配置**：支持笔记文件和文件夹级别的上下文引用

- **增强的可配置性**：提示词模板、输出长度、模型选择等全面可配置

### 1.3 设计目标

- **无缝集成**：AI 功能深度融入编辑器，不破坏现有写作流

- **即时响应**：毫秒级符号识别与对话框弹出，流式内容输出

- **智能适配**：根据上下文自动选择最佳工作模式

- **多模态支持**：文本生成、图像生成、图像识别等多种内容形式的 AI 处理

- **高度可扩展**：支持自定义 AI 提供商、提示词库和功能模块

- **跨平台兼容**：完整支持 macOS 和 Windows 平台

### 1.4 核心交互哲学

摒弃传统侧边栏 AI 交互模式，采用"在情境中" (in-context) 的统一符号驱动设计。通过单一入口触发，智能识别用户意图，让 AI 能力像"大脑中的想法"一样自然流动。

## 二、核心功能架构

### 2.1 统一触发系统

#### 2.1.1 触发方式设计

```typescript
interface TriggerConfig {
  // 默认触发符号
  defaultSymbol: '@';
  
  // 自定义快捷键
  customHotkey: string; // 例如: 'Ctrl+Shift+A' 或 'Cmd+Shift+A'
  
  // 右键菜单集成
  contextMenuEnabled: boolean;
  contextMenuLabel: string; // 默认: "FlowAI"
  
  // 触发防抖时间（毫秒）
  debounceTime: 300;
}
```

**触发方式：**

1. **@符号触发**：在编辑器中输入 `@` 符号，立即弹出 FlowAI 对话框

2. **快捷键触发**：使用自定义快捷键（默认 Ctrl/Cmd+Shift+A）启动对话框

3. **右键菜单触发**：在编辑器右键菜单中选择"FlowAI"选项

#### 2.1.2 智能模式识别

```typescript
interface ModeDetection {
  // 根据编辑器状态自动识别模式
  detectMode(editor: Editor): DialogMode;
}

enum DialogMode {
  CONTINUE = 'continue',    // 续写模式
  REWRITE = 'rewrite',      // 改写模式
  IMAGE_GEN = 'image',      // 生成图片模式
  FREE_CHAT = 'free'        // 自由对话模式
}

class ModeDetector {
  detectMode(editor: Editor): DialogMode {
    const selection = editor.getSelection();
    
    // 有选中文本 → 改写模式
    if (selection && selection.length > 0) {
      return DialogMode.REWRITE;
    }
    
    // 无选中文本 → 续写模式（默认）
    return DialogMode.CONTINUE;
  }
}
```

**模式识别规则：**

- **有选中文本** → 自动进入改写模式

- **无选中文本** → 自动进入续写模式（默认）

- **用户手动切换** → 可在对话框中点击模式按钮切换到生成图片或自由对话模式

### 2.2 四大核心模式

#### 2.2.1 续写模式 (Continue Mode)

**触发条件：**

- 触发对话框时未选中任何文字

- 对话框默认进入续写模式

**配置接口：**

```typescript
interface ContinueConfig {
  // 上下文配置
  contextLength: number; // 默认500字符
  contextExtractionMode: 'characters' | 'words' | 'paragraphs';
  
  // 提示词模板
  defaultPromptTemplate: string;
  
  // 输出配置
  maxOutputLength: number; // 默认500字符
  outputMode: 'stream' | 'complete'; // 流式输出或完整输出
  
  // 格式化
  autoFormat: boolean;
  completeParagraph: boolean; // 确保输出完整段落
}

const DEFAULT_CONTINUE_CONFIG: ContinueConfig = {
  contextLength: 500,
  contextExtractionMode: 'characters',
  defaultPromptTemplate: '基于上下文，继续写作，保持风格连贯，内容逻辑清晰。',
  maxOutputLength: 500,
  outputMode: 'stream',
  autoFormat: true,
  completeParagraph: true
};
```

**工作流程：**

1. 用户触发对话框（无选中文本）

2. 系统自动提取光标前最多500字符作为上下文

3. 对话框显示续写模式，输入框为空或显示占位符

4. 用户可选择：

   - 直接回车：使用默认提示词模板进行续写

   - 输入自定义提示词：根据自定义提示词和上下文续写

1. AI 生成内容直接在光标后流式输出

2. 输出长度为完整段落，默认不超过500字

**技术实现要点：**

```typescript
class ContinueMode {
  async execute(editor: Editor, userPrompt?: string): Promise<void> {
    // 1. 提取上下文
    const cursorPos = editor.getCursor();
    const context = this.extractContext(editor, cursorPos);
    
    // 2. 构建提示词
    const prompt = userPrompt || this.config.defaultPromptTemplate;
    
    // 3. 构建AI请求
    const request: AIRequest = {
      prompt: prompt,
      context: context,
      model: this.getAssignedModel('text'),
      maxTokens: this.calculateMaxTokens(this.config.maxOutputLength),
      temperature: 0.7
    };
    
    // 4. 流式输出
    const stream = await this.providerManager.createStream(request);
    await this.streamToEditor(stream, editor, cursorPos);
  }
  
  private extractContext(editor: Editor, cursor: EditorPosition): string {
    const doc = editor.getValue();
    const offset = editor.posToOffset(cursor);
    
    // 向前提取指定长度的文本
    const start = Math.max(0, offset - this.config.contextLength);
    return doc.substring(start, offset);
  }
  
  private async streamToEditor(
    stream: ReadableStream,
    editor: Editor,
    position: EditorPosition
  ): Promise<void> {
    const reader = stream.getReader();
    let currentPos = position;
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      // 逐字符插入
      editor.replaceRange(value, currentPos);
      currentPos = {
        line: currentPos.line,
        ch: currentPos.ch + value.length
      };
    }
  }
}
</void></void>
```

#### 2.2.2 改写模式 (Rewrite Mode)

**触发条件：**

- 触发对话框时已选中一段文字

- 对话框自动进入改写模式

**配置接口：**

```typescript
interface RewriteConfig {
  // 提示词模板
  defaultPromptTemplate: string;
  
  // 输出配置
  maxOutputLength: number; // 默认500字符
  
  // 预览配置
  originalTextColor: string; // 原文颜色：红色
  newTextColor: string;      // 新文本颜色：绿色
  strikethroughOriginal: boolean; // 原文删除线：true
  
  // 按钮文本
  acceptButtonText: string; // 默认: "✓ 接受"
  rejectButtonText: string; // 默认: "✗ 拒绝"
}

const DEFAULT_REWRITE_CONFIG: RewriteConfig = {
  defaultPromptTemplate: '改写以下内容，使其更加清晰、准确、流畅。',
  maxOutputLength: 500,
  originalTextColor: '#ff0000',
  newTextColor: '#00ff00',
  strikethroughOriginal: true,
  acceptButtonText: '✓ 接受',
  rejectButtonText: '✗ 拒绝'
};
```

**工作流程：**

1. 用户选中文本后触发对话框

2. 系统将选中文本作为上下文

3. 对话框显示改写模式标识

4. 用户可选择：

   - 直接回车：使用默认提示词进行改写

   - 输入自定义提示词：根据自定义要求改写

1. AI 生成改写内容

2. 改写内容输出到原文后方，并显示对比效果：

   - 原文：红色 + 删除线

   - 新文本：绿色

   - 显示"✓接受"和"✗拒绝"按钮

7. 用户操作：

   - 点击"✓接受"：删除原文，保留新文本，恢复默认颜色

   - 点击"✗拒绝"：删除新文本，恢复原文

**视觉效果实现：**

```typescript
class RewriteMode {
  async execute(editor: Editor, selectedText: string, userPrompt?: string): Promise<void> {
    // 1. 构建请求
    const prompt = userPrompt || this.config.defaultPromptTemplate;
    const request: AIRequest = {
      prompt: `${prompt}

原文：${selectedText}`,
      model: this.getAssignedModel('text'),
      maxTokens: this.calculateMaxTokens(this.config.maxOutputLength),
      temperature: 0.7
    };
    
    // 2. 获取AI响应
    const newText = await this.providerManager.generateText(request);
    
    // 3. 渲染对比效果
    await this.renderComparison(editor, selectedText, newText);
  }
  
  private async renderComparison(
    editor: Editor,
    originalText: string,
    newText: string
  ): Promise<void> {
    const selection = editor.getSelection();
    const cursor = editor.getCursor('to');
    
    // 构建对比文本
    Const comparisonText = this.BuildComparisonText (originalText, newText);
    
    // 替换选中文本
    Editor.ReplaceSelection (comparisonText);
    
    // 应用样式（通过内联 HTML 或 Markdown 扩展）
    This.ApplyComparisonStyles (editor, cursor);
    
    // 插入操作按钮
    This.InsertActionButtons (editor, cursor, originalText, newText);
  }
  
  Private buildComparisonText (original: string, newText: string): string {
    // 使用特殊标记包裹文本
    return `<span class="flowai-original">${original}</span><span class="flowai-new">${newText}</span>`;
  }
  
  Private insertActionButtons (
    Editor: Editor,
    Position: EditorPosition,
    OriginalText: string,
    NewText: string
  ): void {
    // 创建按钮元素
    Const buttonContainer = this.CreateButtonContainer (
      () => this.AcceptChanges (editor, position, originalText, newText),
      () => this.RejectChanges (editor, position, originalText)
    );
    
    // 插入到编辑器
    This.InsertWidget (editor, position, buttonContainer);
  }
  
  Private acceptChanges (
    Editor: Editor,
    Position: EditorPosition,
    OriginalText: string,
    NewText: string
  ): void {
    // 删除原文，保留新文本，移除样式和按钮
    Const range = this.GetComparisonRange (position, originalText, newText);
    Editor.ReplaceRange (newText, range. From, range. To);
  }
  
  Private rejectChanges (
    Editor: Editor,
    Position: EditorPosition,
    OriginalText: string
  ): void {
    // 删除新文本和按钮，恢复原文
    Const range = this.GetComparisonRange (position, originalText, '');
    Editor.ReplaceRange (originalText, range. From, range. To);
  }
}
</void></void>
```

**CSS 样式定义：**

```css
.flowai-original {
  color: var (--flowai-original-color, #ff0000 );
  Text-decoration: line-through;
}

.flowai-new {
  color: var (--flowai-new-color, #00ff00 );
}

.flowai-action-buttons {
  Display: inline-flex;
  Gap: 8px;
  Margin-left: 8px;
  Vertical-align: middle;
}

.flowai-accept-btn,
.flowai-reject-btn {
  Padding: 2px 8px;
  Border-radius: 4px;
  Cursor: pointer;
  Font-size: 12px;
  Transition: background-color 0.2s;
}

.flowai-accept-btn {
  Background-color: var (--interactive-success);
  Color: white;
}

.flowai-accept-btn: hover {
  Background-color: var (--interactive-success-hover);
}

.flowai-reject-btn {
  Background-color: var (--interactive-normal);
  Color: var (--text-normal);
}

.flowai-reject-btn: hover {
  Background-color: var (--interactive-hover);
}
```

#### 2.2.3 生成图片模式 (Image Generation Mode)

**触发条件：**

- 用户在对话框中点击"生成图片"按钮

**配置接口：**

```typescript
Interface ImageGenConfig {
  // 默认生成数量
  DefaultCount: number; // 默认1张
  MaxCount: number;     // 最大4张
  
  // 图片配置
  DefaultSize: '256x256' | '512x512' | '1024x1024' | '1792x1024';
  DefaultQuality: 'standard' | 'hd';
  
  // 保存配置
  SavePath: string; // 图片保存路径
  FileNamePattern: string; // 文件名模式
  
  // 插入配置
  InsertPosition: 'next-line' | 'cursor' | 'end';
  InsertStyle: 'block' | 'inline';
  AddCaption: boolean; // 添加图片说明
}

Const DEFAULT_IMAGE_CONFIG: ImageGenConfig = {
  DefaultCount: 1,
  MaxCount: 4,
  DefaultSize: '1024x1024',
  DefaultQuality: 'standard',
  SavePath: 'assets/flowai-images',
  FileNamePattern: 'flowai-{timestamp}-{index}. Png',
  InsertPosition: 'next-line',
  InsertStyle: 'block',
  AddCaption: true
};
```

**工作流程：**

1. 用户在对话框中点击"生成图片"模式按钮

2. 输入图片描述提示词

3. 可配置生成数量（1-4张）

4. 点击提交开始生成

5. 显示生成进度

6. 生成完成后，图片按顺序插入到光标下一行

7. 如果生成多张，按顺序依次插入

**技术实现：**

```typescript
Class ImageGenMode {
  Async execute (
    Editor: Editor,
    Prompt: string,
    Count: number = 1
  ): Promise<void> {
    Const cursorPos = editor.GetCursor ();
    Const insertLine = cursorPos. Line + 1;
    
    // 显示进度提示
    This.ShowProgress (`正在生成 ${count} 张图片...`);
    
    Try {
      // 批量生成图片
      Const images = await this.GenerateImages (prompt, count);
      
      // 保存并插入图片
      For (let i = 0; i < images. Length; i++) {
        Const savedPath = await this.SaveImage (images[i], i);
        Const markdown = this.BuildImageMarkdown (savedPath, prompt);
        
        // 插入到编辑器
        Const insertPos = { line: insertLine + i, ch: 0 };
        Editor.ReplaceRange (`
${markdown}
`, insertPos);
        
        This.UpdateProgress (`已生成 ${i + 1}/${count} 张图片`);
      }
      
      This.HideProgress ();
      This.ShowSuccess (`成功生成 ${count} 张图片`);
    } catch (error) {
      This.HideProgress ();
      This.ShowError (`图片生成失败: ${error. Message}`);
    }
  }
  
  private async generateImages (prompt: string, count: number): Promise<blob[]> {
    Const request: ImageGenRequest = {
      Prompt: prompt,
      N: count,
      Size: this. Config. DefaultSize,
      Quality: this. Config. DefaultQuality,
      Model: this.GetAssignedModel ('image')
    };
    
    Return await this.ProviderManager.GenerateImages (request);
  }
  
  private async saveImage (blob: Blob, index: number): Promise<string> {
    Const fileName = this.GenerateFileName (index);
    Const filePath = `${this. Config. SavePath}/${fileName}`;
    
    // 确保目录存在
    Await this.EnsureDirectory (this. Config. SavePath);
    
    // 保存文件
    Const buffer = await blob.ArrayBuffer ();
    Await this.Vault.CreateBinary (filePath, buffer);
    
    Return filePath;
  }
  
  Private buildImageMarkdown (path: string, alt: string): string {
    If (this. Config. AddCaption) {
      return ` ![${alt}](${path})
*${alt}*`;
    }
    return ` ![${alt}](${path}) `;
  }
  
  Private generateFileName (index: number): string {
    Return this. Config. FileNamePattern
      .replace ('{timestamp}', Date.Now (). ToString ())
      .replace ('{index}', index.ToString ());
  }
}
</string></blob[]></void>
```

#### 2.2.4 自由对话模式 (Free Chat Mode)

**触发条件：**

- 用户在对话框中取消选择续写、改写、生成图片三个模式按钮

**功能特点：**

```typescript
Interface FreeChatConfig {
  // 输出配置
  OutputToEditor: boolean; // 是否输出到编辑器
  OutputPosition: 'cursor' | 'end' | 'selection';
  
  // 上下文配置
  EnableNoteContext: boolean;   // 启用笔记上下文
  EnableFolderContext: boolean; // 启用文件夹上下文
  
  // 对话配置
  PreserveHistory: boolean; // 保留对话历史
  MaxHistoryLength: number; // 最大历史轮数
}
```

**工作流程：**

1. 用户切换到自由对话模式

2. 可选择添加上下文：

   - 点击"📄 选择笔记"按钮，选择单个或多个笔记

   - 点击"📁 选择文件夹"按钮，选择文件夹作为知识库

3. 输入提示词

4. AI 根据提示词和选择的上下文生成回答

5. 回答输出到编辑器指定位置

**技术实现：**

```typescript
Class FreeChatMode {
  Private contextManager: ContextManager;
  
  Async execute (
    Editor: Editor,
    Prompt: string,
    NoteContext?: TFile[],
    FolderContext?: TFolder
  ): Promise<void> {
    // 1. 构建完整上下文
    Let fullContext = '';
    
    If (noteContext && noteContext. Length > 0) {
      FullContext += await this.ContextManager.GetNoteContext (noteContext);
    }
    
    If (folderContext) {
      FullContext += await this.ContextManager.GetFolderContext (folderContext);
    }
    
    // 2. 构建 AI 请求
    Const request: AIRequest = {
      Prompt: prompt,
      Context: fullContext,
      Model: this.GetAssignedModel ('text'),
      Temperature: 0.7
    };
    
    // 3. 获取响应
    Const response = await this.ProviderManager.GenerateText (request);
    
    // 4. 输出到编辑器
    If (this. Config. OutputToEditor) {
      This.InsertToEditor (editor, response);
    }
    
    Return response;
  }
  
  Private insertToEditor (editor: Editor, text: string): void {
    Const position = this.GetInsertPosition (editor);
    Editor.ReplaceRange (`
${text}
`, position);
  }
  
  Private getInsertPosition (editor: Editor): EditorPosition {
    Switch (this. Config. OutputPosition) {
      Case 'cursor':
        Return editor.GetCursor ();
      Case 'end':
        Return { line: editor.LastLine (), ch: 0 };
      Case 'selection':
        Return editor.GetCursor ('to');
      Default:
        Return editor.GetCursor ();
    }
  }
}
</void>
```

### 2.3 上下文增强系统

#### 2.3.1 笔记文件选择器

```typescript
Interface NotePickerConfig {
  TriggerSymbol: '@';           // 在输入框中输入@触发
  SearchScope: 'all' | 'current-folder' | 'tags';
  MultiSelect: boolean;         // 支持多选
  MaxSelections: number;        // 最大选择数量
  ShowPreview: boolean;         // 悬停预览
  FuzzySearch: boolean;         // 模糊搜索
}

Class NotePicker {
  async show (): Promise<tfile[]> {
    Return new Promise ((resolve) => {
      Const modal = new NoteSelectionModal (
        This. App,
        This. Config,
        (files) => resolve (files)
      );
      Modal.Open ();
    });
  }
  
  async getContextFromNotes (files: TFile[]): Promise<string> {
    Let context = '';
    
    For (const file of files) {
      Const content = await this.Vault.Read (file);
      Context += `

# ${file. Basename}
${content}`;
    }
    
    Return context;
  }
}
</string></tfile[]>
```

**交互流程：**

1. 在对话框输入区输入`@`符号

2. 弹出笔记选择器面板

3. 支持模糊搜索笔记名称、路径、标签

4. 可多选笔记文件

5. 选中的笔记显示为标签在输入框上方

6. 点击标签上的×可删除该笔记

**界面效果：**

```plaintext
┌─ 选择笔记 ─────────────────────────┐
│ 搜索: [项目文档_______________]    │
│                                    │
│ ☑ 📄 项目需求文档. Md               │
│ ☐ 📄 技术方案设计. Md               │
│ ☑ 📄 开发进度记录. Md               │
│ ☐ 📄 测试用例. Md                   │
│                                    │
│           [取消] [确定]            │
└────────────────────────────────────┘

已选择上下文：
[📄 项目需求文档 ✕] [📄 开发进度记录 ✕]
```

#### 2.3.2 文件夹上下文选择器

```typescript
Interface FolderPickerConfig {
  Enabled: boolean;
  MaxDepth: number;              // 递归深度
  ExcludePatterns: string[];     // 排除模式
  MaxTotalSize: number;          // 最大字符数
  AutoSummarize: boolean;        // 超出限制时自动总结
}

Class FolderPicker {
  async show (): Promise<tfolder |="" null=""> {
    Return new Promise ((resolve) => {
      Const modal = new FolderSelectionModal (
        This. App,
        (folder) => resolve (folder)
      );
      Modal.Open ();
    });
  }
  
  Async getContextFromFolder (
    Folder: TFolder,
    Depth: number = 2
  ): Promise<string> {
    Const files = await this.GetAllMarkdownFiles (folder, depth);
    
    Let context = `# 文件夹: ${folder. Path}

`;
    Let totalSize = 0;
    
    For (const file of files) {
      Const content = await this.Vault.Read (file);
      
      // 检查大小限制
      If (totalSize + content. Length > this. Config. MaxTotalSize) {
        If (this. Config. AutoSummarize) {
          Context += await this.SummarizeRemaining (files.Slice (files.IndexOf (file)));
        }
        Break;
      }
      
      Context += `## ${file. Path}
${content}

`;
      TotalSize += content. Length;
    }
    
    Return context;
  }
  
  Private async getAllMarkdownFiles (
    Folder: TFolder,
    MaxDepth: number,
    CurrentDepth: number = 0
  ): Promise<tfile[]> {
    If (currentDepth >= maxDepth) return [];
    
    Let files: TFile[] = [];
    
    For (const child of folder. Children) {
      If (child instanceof TFile && child. Extension === 'md') {
        // 检查排除模式
        If (! This.IsExcluded (child. Path)) {
          Files.Push (child);
        }
      } else if (child instanceof TFolder) {
        Files = files.Concat (
          Await this.GetAllMarkdownFiles (child, maxDepth, currentDepth + 1)
        );
      }
    }
    
    Return files;
  }
  
  Private isExcluded (path: string): boolean {
    Return this.Config.ExcludePatterns.Some (pattern => {
      Const regex = new RegExp (pattern);
      Return regex.Test (path);
    });
  }
}
</tfile[]></string></tfolder>
```

## 三、UI/UX 详细设计

### 3.1 FlowAI 对话框组件

#### 3.1.1 对话框布局结构

```plaintext
┌─────────────────────────────────────────────┐
│ FlowAI                                  ✕   │  ← 标题栏（可拖动）
├─────────────────────────────────────────────┤
│ [续写] [改写] [生成图片] [自由对话]         │  ← 模式切换按钮
├─────────────────────────────────────────────┤
│ 📎 上传图片  📄 选择笔记  📁 选择文件夹      │  ← 工具栏
├─────────────────────────────────────────────┤
│ 已选择: [📄 笔记 A ✕] [📁 项目文档 ✕]        │  ← 上下文标签区
├─────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────┐ │
│ │ 输入提示词...                           │ │  ← 输入区（多行文本框）
│ │                                         │ │
│ │                                         │ │
│ └─────────────────────────────────────────┘ │
├─────────────────────────────────────────────┤
│ 提供商: [豆包 ▼]  模型: [doubao-pro-32k ▼] │  ← 模型选择
├─────────────────────────────────────────────┤
│               [取消]  [提交]                │  ← 操作按钮
└─────────────────────────────────────────────┘
```

#### 3.1.2 模式指示器设计

```typescript
Interface ModeIndicator {
  Mode: DialogMode;
  Icon: string;
  Label: string;
  Color: string;
  Active: boolean;
}

const MODE_INDICATORS: Record<dialogmode, modeindicator=""> = {
  [DialogMode. CONTINUE]: {
    Mode: DialogMode. CONTINUE,
    Icon: '✍️',
    Label: '续写',
    color: ' #3b82f6 ',
    Active: true
  },
  [DialogMode. REWRITE]: {
    Mode: DialogMode. REWRITE,
    Icon: '✏️',
    Label: '改写',
    color: ' #10b981 ',
    Active: false
  },
  [DialogMode. IMAGE_GEN]: {
    Mode: DialogMode. IMAGE_GEN,
    Icon: '🎨',
    Label: '生成图片',
    color: ' #f59e0b ',
    Active: false
  },
  [DialogMode. FREE_CHAT]: {
    Mode: DialogMode. FREE_CHAT,
    Icon: '💬',
    Label: '自由对话',
    color: ' #8b5cf6 ',
    Active: false
  }
};
</dialogmode,>
```

**CSS 样式：**

```css
.flowai-mode-buttons {
  Display: flex;
  Gap: 8px;
  Padding: 8px;
  Border-bottom: 1px solid var (--background-modifier-border);
}

.flowai-mode-btn {
  Flex: 1;
  Padding: 8px 12px;
  Border-radius: 6px;
  Border: 1px solid var (--background-modifier-border);
  Background: var (--background-primary);
  Color: var (--text-muted);
  Cursor: pointer;
  Transition: all 0.2s;
  Display: flex;
  Align-items: center;
  Justify-content: center;
  Gap: 4px;
}

.flowai-mode-btn: hover {
  Background: var (--background-primary-alt);
  Border-color: var (--interactive-accent);
}

.flowai-mode-btn. Active {
  Background: var (--interactive-accent);
  Color: white;
  Border-color: var (--interactive-accent);
  Font-weight: 500;
}

.flowai-mode-icon {
  Font-size: 16px;
}

.flowai-mode-label {
  Font-size: 13px;
}
```

#### 3.1.3 输入区域实现

```typescript
Class FlowAIDialog extends Modal {
  Private mode: DialogMode;
  Private inputTextarea: HTMLTextAreaElement;
  private modeButtons: Map<dialogmode, htmlelement="">;
  
  OnOpen () {
    Const { contentEl } = this;
    ContentEl.AddClass ('flowai-dialog');
    
    // 1. 模式切换按钮区
    This.RenderModeButtons (contentEl);
    
    // 2. 工具栏
    This.RenderToolbar (contentEl);
    
    // 3. 上下文标签区
    This.RenderContextTags (contentEl);
    
    // 4. 输入区域
    This.RenderInputArea (contentEl);
    
    // 5. 模型选择区
    This.RenderModelSelector (contentEl);
    
    // 6. 操作按钮
    This.RenderActionButtons (contentEl);
  }
  
  Private renderModeButtons (container: HTMLElement): void {
    Const buttonContainer = container.CreateDiv ('flowai-mode-buttons');
    
    Object.Values (MODE_INDICATORS). ForEach (indicator => {
      Const btn = buttonContainer.CreateEl ('button', {
        Cls: 'flowai-mode-btn' + (indicator. Active ? ' active' : '')
      });
      
      Btn.CreateSpan ({ cls: 'flowai-mode-icon', text: indicator. Icon });
      Btn.CreateSpan ({ cls: 'flowai-mode-label', text: indicator. Label });
      
      Btn.AddEventListener ('click', () => this.SwitchMode (indicator. Mode));
      
      This.ModeButtons.Set (indicator. Mode, btn);
    });
  }
  
  Private renderInputArea (container: HTMLElement): void {
    Const inputContainer = container.CreateDiv ('flowai-input-container');
    
    This. InputTextarea = inputContainer.CreateEl ('textarea', {
      Cls: 'flowai-textarea',
      Attr: {
        Placeholder: this.GetPlaceholder (),
        Rows: '4',
        Spellcheck: 'false'
      }
    });
    
    // 自动高度调整
    This.InputTextarea.AddEventListener ('input', () => {
      This.AutoResizeTextarea ();
    });
    
    // 快捷键处理
    This.InputTextarea.AddEventListener ('keydown', (evt) => {
      This.HandleKeydown (evt);
    });
    
    // 自动聚焦
    SetTimeout (() => {
      This.InputTextarea.Focus ();
    }, 50);
  }
  
  Private switchMode (mode: DialogMode): void {
    // 更新当前模式
    This. Mode = mode;
    
    // 更新按钮状态
    This.ModeButtons.ForEach ((btn, btnMode) => {
      If (btnMode === mode) {
        Btn.AddClass ('active');
      } else {
        Btn.RemoveClass ('active');
      }
    });
    
    // 更新输入框占位符
    This. InputTextarea. Placeholder = this.GetPlaceholder ();
    
    // 更新工具栏可见性
    This.UpdateToolbarVisibility ();
  }
  
  Private getPlaceholder (): string {
    Switch (this. Mode) {
      Case DialogMode. CONTINUE:
        Return '输入续写指令（可选，直接回车使用默认提示词）...';
      Case DialogMode. REWRITE:
        Return '输入改写要求（可选，直接回车使用默认提示词）...';
      Case DialogMode. IMAGE_GEN:
        Return '描述你想要生成的图片...';
      Case DialogMode. FREE_CHAT:
        Return '输入问题或指令...';
      Default:
        Return '输入提示词...';
    }
  }
  
  Private autoResizeTextarea (): void {
    This. InputTextarea. Style. Height = 'auto';
    Const newHeight = Math.Min (
      This. InputTextarea. ScrollHeight,
      300 // 最大高度
    );
    This. InputTextarea. Style. Height = newHeight + 'px';
  }
  
  Private handleKeydown (evt: KeyboardEvent): void {
    // Cmd/Ctrl + Enter 提交
    If ((evt. MetaKey || evt. CtrlKey) && evt. Key === 'Enter') {
      Evt.PreventDefault ();
      This.Submit ();
    }
    
    // Escape 关闭
    If (evt. Key === 'Escape') {
      This.Close ();
    }
    
    // @ 符号触发笔记选择器（仅在自由对话模式）
    If (evt. Key === '@' && this. Mode === DialogMode. FREE_CHAT) {
      Evt.PreventDefault ();
      This.ShowNotePicker ();
    }
  }
  
  private async submit (): Promise<void> {
    Const prompt = this.InputTextarea.Value.Trim ();
    
    // 验证输入
    If (! Prompt && this. Mode !== DialogMode. CONTINUE && this. Mode !== DialogMode. REWRITE) {
      This.ShowError ('请输入提示词');
      Return;
    }
    
    // 关闭对话框
    This.Close ();
    
    // 执行对应模式的操作
    Try {
      Switch (this. Mode) {
        Case DialogMode. CONTINUE:
          Await this.ExecuteContinue (prompt);
          Break;
        Case DialogMode. REWRITE:
          Await this.ExecuteRewrite (prompt);
          Break;
        Case DialogMode. IMAGE_GEN:
          Await this.ExecuteImageGen (prompt);
          Break;
        Case DialogMode. FREE_CHAT:
          Await this.ExecuteFreeChat (prompt);
          Break;
      }
    } catch (error) {
      This.ShowError (`操作失败: ${error. Message}`);
    }
  }
}
</void></dialogmode,>
```

### 3.2 模型选择组件

```typescript
Interface ModelSelectorConfig {
  ShowProviderSelector: boolean;
  ShowModelSelector: boolean;
  AllowQuickSwitch: boolean; // 允许在对话框中快速切换
}

Class ModelSelector {
  RenderInDialog (container: HTMLElement): void {
    Const selectorContainer = container.CreateDiv ('flowai-model-selector');
    
    // 提供商下拉框
    Const providerGroup = selectorContainer.CreateDiv ('flowai-selector-group');
    ProviderGroup.CreateSpan ({ text: '提供商: ', cls: 'flowai-selector-label' });
    
    Const providerSelect = providerGroup.CreateEl ('select', {
      Cls: 'flowai-select'
    });
    
    This.PopulateProviders (providerSelect);
    ProviderSelect.AddEventListener ('change', () => {
      This.OnProviderChange (providerSelect. Value);
    });
    
    // 模型下拉框
    Const modelGroup = selectorContainer.CreateDiv ('flowai-selector-group');
    ModelGroup.CreateSpan ({ text: '模型: ', cls: 'flowai-selector-label' });
    
    Const modelSelect = modelGroup.CreateEl ('select', {
      Cls: 'flowai-select'
    });
    
    This.PopulateModels (modelSelect);
  }
  
  Private populateProviders (select: HTMLSelectElement): void {
    Const providers = this.GetEnabledProviders ();
    
    Providers.ForEach (provider => {
      Const option = select.CreateEl ('option', {
        Value: provider. Id,
        Text: provider. Name
      });
      
      If (provider. Id === this.GetCurrentProvider ()) {
        Option. Selected = true;
      }
    });
  }
  
  Private populateModels (select: HTMLSelectElement): void {
    Const currentProvider = this.GetCurrentProvider ();
    Const models = this.GetModelsForProvider (currentProvider);
    
    Models.ForEach (model => {
      Const option = select.CreateEl ('option', {
        Value: model. Id,
        Text: model. Name
      });
      
      If (model. Id === this.GetCurrentModel ()) {
        Option. Selected = true;
      }
    });
  }
}
```

### 3.3 右键菜单集成

```typescript
Class FlowAIPlugin extends Plugin {
  Onload () {
    // 注册编辑器右键菜单
    This.RegisterEvent (
      This.App.Workspace.On ('editor-menu', (menu, editor, view) => {
        This.AddContextMenuItem (menu, editor, view);
      })
    );
  }
  
  Private addContextMenuItem (
    Menu: Menu,
    Editor: Editor,
    View: MarkdownView
  ): void {
    Menu.AddItem ((item) => {
      Item
        .setTitle ('FlowAI')
        .setIcon ('bot')
        .onClick (() => {
          This.OpenFlowAIDialog (editor);
        });
    });
    
    // 如果有选中文本，添加快速改写选项
    Const selection = editor.GetSelection ();
    If (selection) {
      Menu.AddItem ((item) => {
        Item
          .setTitle ('FlowAI: 快速改写')
          .setIcon ('edit')
          .onClick (() => {
            This.QuickRewrite (editor, selection);
          });
      });
    }
  }
}
```

## 四、技术实现架构

### 4.1 插件整体架构

```plaintext
┌─────────────────────────────────────────────┐
│           Obsidian Editor API               │
└──────────────┬──────────────────────────────┘
               │
┌──────────────▼──────────────────────────────┐
│         FlowAI Core Controller              │
│  • 事件监听与路由                           │
│  • 模式管理                                 │
│  • 状态管理                                 │
└──────┬────────┬────────┬────────────────────┘
       │        │        │
       ▼        ▼        ▼
┌──────────┐ ┌──────┐ ┌──────────┐
│ Dialog   │ │ Mode │ │ Context  │
│ Manager  │ │System│ │ Manager  │
└────┬─────┘ └──┬───┘ └────┬─────┘
     │          │          │
     └──────────┴──────────┘
                │
     ┌──────────▼──────────┐
     │  Provider Manager   │
     │  • OpenAI           │
     │  • Gemini           │
     │  • 豆包             │
     │  • Kimi             │
     │  • 千问             │
     │  • Custom API       │
     └─────────────────────┘
```

### 4.2 核心类设计

#### 4.2.1 FlowAI 主控制器

```typescript
Class FlowAIPlugin extends Plugin {
  Settings: FlowAIPluginSettings;
  DialogManager: DialogManager;
  ModeSystem: ModeSystem;
  ContextManager: ContextManager;
  ProviderManager: ProviderManager;
  EventManager: EventManager;
  
  Async onload () {
    // 加载配置
    Await this.LoadSettings ();
    
    // 初始化管理器
    This. DialogManager = new DialogManager (this);
    This. ModeSystem = new ModeSystem (this);
    This. ContextManager = new ContextManager (this);
    This. ProviderManager = new ProviderManager (this);
    This. EventManager = new EventManager (this);
    
    // 注册命令
    This.RegisterCommands ();
    
    // 注册事件监听
    This.RegisterEventListeners ();
    
    // 注册设置页
    This.AddSettingTab (new FlowAISettingTab (this. App, this));
  }
  
  RegisterCommands () {
    // 主触发命令
    This.AddCommand ({
      Id: 'trigger-flowai',
      Name: '启动 FlowAI',
      Hotkeys: [{ modifiers: ['Mod', 'Shift'], key: 'a' }],
      EditorCallback: (editor) => {
        This.DialogManager.Open (editor);
      }
    });
    
    // 快速续写
    This.AddCommand ({
      Id: 'quick-continue',
      Name: '快速续写',
      EditorCallback: (editor) => {
        This.ModeSystem.QuickContinue (editor);
      }
    });
    
    // 快速改写
    This.AddCommand ({
      Id: 'quick-rewrite',
      Name: '快速改写',
      EditorCheckCallback: (checking, editor) => {
        Const selection = editor.GetSelection ();
        If (checking) return !! Selection;
        
        This.ModeSystem.QuickRewrite (editor, selection);
      }
    });
  }
  
  RegisterEventListeners () {
    // @ 符号触发
    This.RegisterDomEvent (document, 'keyup', (evt: KeyboardEvent) => {
      If (this.ShouldTrigger (evt)) {
        Const editor = this.GetActiveEditor ();
        If (editor) {
          This.DialogManager.Open (editor);
        }
      }
    });
    
    // 编辑器右键菜单
    This.RegisterEvent (
      This.App.Workspace.On ('editor-menu', (menu, editor, view) => {
        This.AddContextMenuItems (menu, editor, view);
      })
    );
  }
  
  Private shouldTrigger (evt: KeyboardEvent): boolean {
    // 检查是否按下@键
    If (evt. Key !== '@' && evt. Key !== '2') return false;
    
    // 检查是否在编辑器中
    Const activeView = this.App.Workspace.GetActiveViewOfType (MarkdownView);
    If (! ActiveView) return false;
    
    // 避免在代码块等特殊区域触发
    Const editor = activeView. Editor;
    Const cursor = editor.GetCursor ();
    Const token = editor.GetTokenAt (cursor);
    
    If (token.Type?.Contains ('code') || token.Type?.Contains ('comment')) {
      Return false;
    }
    
    Return true;
  }
}
```

#### 4.2.2 模式系统

```typescript
Class ModeSystem {
  Private plugin: FlowAIPlugin;
  private modes: Map<dialogmode, modehandler="">;
  
  Constructor (plugin: FlowAIPlugin) {
    This. Plugin = plugin;
    This.InitializeModes ();
  }
  
  Private initializeModes () {
    This. Modes = new Map ([
      [DialogMode. CONTINUE, new ContinueMode (this. Plugin)],
      [DialogMode. REWRITE, new RewriteMode (this. Plugin)],
      [DialogMode. IMAGE_GEN, new ImageGenMode (this. Plugin)],
      [DialogMode. FREE_CHAT, new FreeChatMode (this. Plugin)]
    ]);
  }
  
  Async execute (
    Mode: DialogMode,
    Editor: Editor,
    Options: ModeExecutionOptions
  ): Promise<void> {
    Const handler = this.Modes.Get (mode);
    If (! Handler) {
      Throw new Error (`Unknown mode: ${mode}`);
    }
    
    Await handler.Execute (editor, options);
  }
  
  DetectMode (editor: Editor): DialogMode {
    Const selection = editor.GetSelection ();
    Return selection ? DialogMode. REWRITE : DialogMode. CONTINUE;
  }
  
  async quickContinue (editor: Editor): Promise<void> {
    Const continueMode = this.Modes.Get (DialogMode. CONTINUE) as ContinueMode;
    Await continueMode.Execute (editor);
  }
  
  async quickRewrite (editor: Editor, selectedText: string): Promise<void> {
    Const rewriteMode = this.Modes.Get (DialogMode. REWRITE) as RewriteMode;
    Await rewriteMode.Execute (editor, selectedText);
  }
}

Interface ModeHandler {
  execute (editor: Editor, options?: any): Promise<void>;
}

Interface ModeExecutionOptions {
  Prompt?: string;
  Context?: string;
  NoteContext?: TFile[];
  FolderContext?: TFolder;
  [key: string]: any;
}
</void></void></void></void></dialogmode,>
```

#### 4.2.3 对话框管理器

```typescript
Class DialogManager {
  Private plugin: FlowAIPlugin;
  Private activeDialog: FlowAIDialog | null = null;
  
  Constructor (plugin: FlowAIPlugin) {
    This. Plugin = plugin;
  }
  
  Open (editor: Editor): void {
    // 关闭已有对话框
    If (this. ActiveDialog) {
      This.ActiveDialog.Close ();
    }
    
    // 检测默认模式
    Const defaultMode = this.Plugin.ModeSystem.DetectMode (editor);
    
    // 创建新对话框
    This. ActiveDialog = new FlowAIDialog (
      This. Plugin,
      Editor,
      DefaultMode
    );
    
    // 监听事件
    This.ActiveDialog.On ('submit', async (data) => {
      Await this.HandleSubmit (editor, data);
    });
    
    This.ActiveDialog.On ('close', () => {
      This. ActiveDialog = null;
    });
    
    // 打开对话框
    This.ActiveDialog.Open ();
  }
  
  Private async handleSubmit (
    Editor: Editor,
    Data: DialogSubmitData
  ): Promise<void> {
    Try {
      Await this.Plugin.ModeSystem.Execute (
        Data. Mode,
        Editor,
        {
          Prompt: data. Prompt,
          NoteContext: data. NoteContext,
          FolderContext: data. FolderContext,
          ... Data. Options
        }
      );
    } catch (error) {
      New Notice (`FlowAI 错误: ${error. Message}`);
      Console.Error ('FlowAI execution error: ', error);
    }
  }
}

Interface DialogSubmitData {
  Mode: DialogMode;
  Prompt: string;
  NoteContext?: TFile[];
  FolderContext?: TFolder;
  options?: Record<string, any="">;
}
</string,></void>
```

### 4.3 AI 提供商管理

#### 4.3.1 统一提供商接口

```typescript
Interface AIProvider {
  Id: string;
  Name: string;
  Type: ProviderType;
  
  // 文本生成
  generateText (request: TextGenRequest): Promise<string>;
  streamText (request: TextGenRequest): Promise<readablestream<string>>;
  
  // 图片生成
  generateImages (request: ImageGenRequest): Promise<blob[]>;
  
  // 图片识别
  analyzeImage (image: File, prompt?: string): Promise<string>;
  
  // 模型管理
  getAvailableModels (type?: ModelType): Promise<modelinfo[]>;
  validateConnection (): Promise<boolean>;
}

Type ProviderType = 'openai' | 'gemini' | 'claude' | 'doubao' | 'kimi' | 'qwen' | 'custom';
Type ModelType = 'text' | 'image' | 'vision' | 'multimodal';

Interface TextGenRequest {
  Model: string;
  Prompt: string;
  Context?: string;
  SystemPrompt?: string;
  Temperature?: number;
  MaxTokens?: number;
  Stream?: boolean;
}

Interface ImageGenRequest {
  Model: string;
  Prompt: string;
  N?: number;
  Size?: string;
  Quality?: string;
}
</boolean></modelinfo[]></string></blob[]></readablestream<string></string>
```

#### 4.3.2 提供商适配器实现

```typescript
// 豆包适配器
Class DoubaoProvider implements AIProvider {
  Id = 'doubao';
  Name = '豆包';
  Type: ProviderType = 'doubao';
  
  Private apiKey: string;
  Private baseUrl: string;
  
  Constructor (config: ProviderConfig) {
    This. ApiKey = config. ApiKey;
    This. BaseUrl = config. BaseUrl;
  }
  
  async generateText (request: TextGenRequest): Promise<string> {
    Const response = await fetch (`${this. BaseUrl}/chat/completions`, {
      Method: 'POST',
      Headers: {
        'Authorization': `Bearer ${this. ApiKey}`,
        'Content-Type': 'application/json'
      },
      Body: JSON.Stringify ({
        Model: request. Model,
        Messages: this.BuildMessages (request),
        Temperature: request. Temperature,
        Max_tokens: request. MaxTokens
      })
    });
    
    If (! Response. Ok) {
      Throw new Error (`API request failed: ${response. StatusText}`);
    }
    
    Const data = await response.Json ();
    Return data. Choices[0]. Message. Content;
  }
  
  async streamText (request: TextGenRequest): Promise<readablestream<string>> {
    Const response = await fetch (`${this. BaseUrl}/chat/completions`, {
      Method: 'POST',
      Headers: {
        'Authorization': `Bearer ${this. ApiKey}`,
        'Content-Type': 'application/json'
      },
      Body: JSON.Stringify ({
        Model: request. Model,
        Messages: this.BuildMessages (request),
        Temperature: request. Temperature,
        Max_tokens: request. MaxTokens,
        Stream: true
      })
    });
    
    If (! Response. Ok) {
      Throw new Error (`API request failed: ${response. StatusText}`);
    }
    
    Return this.ParseSSEStream (response. Body);
  }
  
  Private buildMessages (request: TextGenRequest): any[] {
    Const messages = [];
    
    If (request. SystemPrompt) {
      Messages.Push ({
        Role: 'system',
        Content: request. SystemPrompt
      });
    }
    
    If (request. Context) {
      Messages.Push ({
        Role: 'system',
        Content: `参考上下文：
${request. Context}`
      });
    }
    
    Messages.Push ({
      Role: 'user',
      Content: request. Prompt
    });
    
    Return messages;
  }
  
  private parseSSEStream (body: ReadableStream): ReadableStream<string> {
    Return new ReadableStream ({
      Async start (controller) {
        Const reader = body.GetReader ();
        Const decoder = new TextDecoder ();
        Let buffer = '';
        
        While (true) {
          Const { done, value } = await reader.Read ();
          If (done) break;
          
          Buffer += decoder.Decode (value, { stream: true });
          Const lines = buffer.Split ('
');
          Buffer = lines.Pop () || '';
          
          For (const line of lines) {
            If (line.StartsWith ('data: ')) {
              Const data = line.Slice (6);
              If (data === '[DONE]') continue;
              
              Try {
                Const json = JSON.Parse (data);
                Const content = json. Choices[0]?. Delta?. Content;
                If (content) {
                  Controller.Enqueue (content);
                }
              } catch (e) {
                Console.Error ('Failed to parse SSE data: ', e);
              }
            }
          }
        }
        
        Controller.Close ();
      }
    });
  }
  
  async generateImages (request: ImageGenRequest): Promise<blob[]> {
    // 豆包图片生成 API 实现
    Throw new Error ('Image generation not supported by Doubao');
  }
  
  async analyzeImage (image: File, prompt?: string): Promise<string> {
    // 实现图片分析
    Const base64 = await this.FileToBase64 (image);
    
    Const response = await fetch (`${this. BaseUrl}/chat/completions`, {
      Method: 'POST',
      Headers: {
        'Authorization': `Bearer ${this. ApiKey}`,
        'Content-Type': 'application/json'
      },
      Body: JSON.Stringify ({
        Model: 'doubao-vision',
        Messages: [
          {
            Role: 'user',
            Content: [
              { type: 'text', text: prompt || '请描述这张图片' },
              { type: 'image_url', image_url: { url: `data: image/jpeg; base64,${base64}` } }
            ]
          }
        ]
      })
    });
    
    Const data = await response.Json ();
    Return data. Choices[0]. Message. Content;
  }
  
  private async fileToBase64 (file: File): Promise<string> {
    Return new Promise ((resolve, reject) => {
      Const reader = new FileReader ();
      Reader. Onload = () => {
        Const base64 = (reader. Result as string). Split (',')[1];
        Resolve (base64);
      };
      Reader. Onerror = reject;
      Reader.ReadAsDataURL (file);
    });
  }
  
  async getAvailableModels (type?: ModelType): Promise<modelinfo[]> {
    // 返回豆包支持的模型列表
    Return [
      {
        Id: 'doubao-pro-32k',
        Name: 'Doubao Pro 32K',
        Type: 'text',
        ContextLength: 32000,
        MaxTokens: 4000
      },
      {
        Id: 'doubao-vision',
        Name: 'Doubao Vision',
        Type: 'vision',
        ContextLength: 8000,
        MaxTokens: 2000
      }
    ];
  }
  
  async validateConnection (): Promise<boolean> {
    Try {
      Const response = await fetch (`${this. BaseUrl}/models`, {
        Headers: {
          'Authorization': `Bearer ${this. ApiKey}`
        }
      });
      Return response. Ok;
    } catch {
      Return false;
    }
  }
}

// Kimi 适配器
Class KimiProvider implements AIProvider {
  Id = 'kimi';
  Name = 'Kimi';
  Type: ProviderType = 'kimi';
  
  Private apiKey: string;
  private baseUrl = 'https://api.moonshot.cn/v1';
  
  Constructor (config: ProviderConfig) {
    This. ApiKey = config. ApiKey;
    If (config. BaseUrl) {
      This. BaseUrl = config. BaseUrl;
    }
  }
  
  async generateText (request: TextGenRequest): Promise<string> {
    Const response = await fetch (`${this. BaseUrl}/chat/completions`, {
      Method: 'POST',
      Headers: {
        'Authorization': `Bearer ${this. ApiKey}`,
        'Content-Type': 'application/json'
      },
      Body: JSON.Stringify ({
        Model: request. Model,
        Messages: this.BuildMessages (request),
        Temperature: request. Temperature,
        Max_tokens: request. MaxTokens
      })
    });
    
    Const data = await response.Json ();
    Return data. Choices[0]. Message. Content;
  }
  
  async streamText (request: TextGenRequest): Promise<readablestream<string>> {
    // 类似豆包的流式实现
    // ...
  }
  
  // 其他方法实现...
}

// OpenAI 适配器
Class OpenAIProvider implements AIProvider {
  Id = 'openai';
  Name = 'OpenAI';
  Type: ProviderType = 'openai';
  
  Private apiKey: string;
  Private baseUrl: string;
  
  Constructor (config: ProviderConfig) {
    This. ApiKey = config. ApiKey;
    this. BaseUrl = config. BaseUrl || 'https://api.openai.com/v1';
  }
  
  // 实现所有接口方法...
}
</readablestream<string></string></boolean></modelinfo[]></string></string></blob[]></string></readablestream<string></string>
```

#### 4.3.3 提供商管理器

```typescript
Class ProviderManager {
  Private plugin: FlowAIPlugin;
  private providers: Map<string, aiprovider="">;
  
  Constructor (plugin: FlowAIPlugin) {
    This. Plugin = plugin;
    This. Providers = new Map ();
    This.InitializeProviders ();
  }
  
  Private initializeProviders () {
    Const configs = this. Plugin. Settings. Providers;
    
    For (const config of configs) {
      If (! Config. Enabled) continue;
      
      Const provider = this.CreateProvider (config);
      This.Providers.Set (config. Id, provider);
    }
  }
  
  Private createProvider (config: ProviderConfig): AIProvider {
    Switch (config. Type) {
      Case 'openai':
        Return new OpenAIProvider (config);
      Case 'gemini':
        Return new GeminiProvider (config);
      Case 'claude':
        Return new ClaudeProvider (config);
      Case 'doubao':
        Return new DoubaoProvider (config);
      Case 'kimi':
        Return new KimiProvider (config);
      Case 'qwen':
        Return new QwenProvider (config);
      Case 'custom':
        Return new CustomProvider (config);
      Default:
        Throw new Error (`Unknown provider type: ${config. Type}`);
    }
  }
  
  GetProvider (providerId: string): AIProvider {
    Const provider = this.Providers.Get (providerId);
    If (! Provider) {
      Throw new Error (`Provider not found: ${providerId}`);
    }
    Return provider;
  }
  
  GetAssignedProvider (taskType: 'text' | 'image' | 'vision'): AIProvider {
    Const assignment = this. Plugin. Settings. ModelAssignment[taskType];
    Return this.GetProvider (assignment. ProviderId);
  }
  
  async validateAllProviders (): Promise<map<string, boolean="">> {
    const results = new Map<string, boolean="">();
    
    For (const [id, provider] of this. Providers) {
      Try {
        Const isValid = await provider.ValidateConnection ();
        Results.Set (id, isValid);
      } catch (error) {
        Results.Set (id, false);
      }
    }
    
    Return results;
  }
}
</string,></map<string,></string,>
```

## 五、配置管理系统

### 5.1 数据模型定义

```typescript
Interface FlowAIPluginSettings {
  Version: string;
  
  // 触发配置
  Trigger: TriggerConfig;
  
  // 提供商配置
  Providers: ProviderConfig[];
  
  // 模型分配
  ModelAssignment: ModelAssignment;
  
  // 模式配置
  Modes: {
    Continue: ContinueConfig;
    Rewrite: RewriteConfig;
    ImageGen: ImageGenConfig;
    FreeChat: FreeChatConfig;
  };
  
  // 上下文配置
  Context: {
    NotePicker: NotePickerConfig;
    FolderPicker: FolderPickerConfig;
  };
  
  // 界面配置
  Ui: {
    DialogWidth: number;
    DialogMaxHeight: number;
    DialogPosition: 'cursor' | 'center';
    ShowModeIcons: boolean;
  };
}

Const DEFAULT_SETTINGS: FlowAIPluginSettings = {
  Version: '2.0.0',
  
  Trigger: {
    DefaultSymbol: '@',
    CustomHotkey: 'Mod+Shift+A',
    ContextMenuEnabled: true,
    ContextMenuLabel: 'FlowAI',
    DebounceTime: 300
  },
  
  Providers: [
    {
      Id: 'doubao',
      Name: '豆包',
      Type: 'doubao',
      ApiKey: '',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      Models: [
        {
          Id: 'doubao-pro-32k',
          Name: 'Doubao Pro 32K',
          Type: 'text',
          ContextLength: 32000,
          SupportsImages: false,
          SupportsStreaming: true,
          MaxTokens: 4000
        }
      ],
      Enabled: false,
      IsCustom: false
    }
  ],
  
  ModelAssignment: {
    Text: {
      ProviderId: 'doubao',
      ModelId: 'doubao-pro-32k'
    },
    Image: {
      ProviderId: 'openai',
      ModelId: 'dall-e-3'
    },
    Vision: {
      ProviderId: 'doubao',
      ModelId: 'doubao-vision'
    }
  },
  
  Modes: {
    Continue: {
      ContextLength: 500,
      ContextExtractionMode: 'characters',
      DefaultPromptTemplate: '基于上下文，继续写作，保持风格连贯，内容逻辑清晰。',
      MaxOutputLength: 500,
      OutputMode: 'stream',
      AutoFormat: true,
      CompleteParagraph: true
    },
    Rewrite: {
      DefaultPromptTemplate: '改写以下内容，使其更加清晰、准确、流畅。',
      MaxOutputLength: 500,
      originalTextColor: ' #ff0000 ',
      newTextColor: ' #00ff00 ',
      StrikethroughOriginal: true,
      AcceptButtonText: '✓ 接受',
      RejectButtonText: '✗ 拒绝'
    },
    ImageGen: {
      DefaultCount: 1,
      MaxCount: 4,
      DefaultSize: '1024x1024',
      DefaultQuality: 'standard',
      SavePath: 'assets/flowai-images',
      FileNamePattern: 'flowai-{timestamp}-{index}. Png',
      InsertPosition: 'next-line',
      InsertStyle: 'block',
      AddCaption: true
    },
    FreeChat: {
      OutputToEditor: true,
      OutputPosition: 'cursor',
      EnableNoteContext: true,
      EnableFolderContext: true,
      PreserveHistory: false,
      MaxHistoryLength: 10
    }
  },
  
  Context: {
    NotePicker: {
      TriggerSymbol: '@',
      SearchScope: 'all',
      MultiSelect: true,
      MaxSelections: 10,
      ShowPreview: true,
      FuzzySearch: true
    },
    FolderPicker: {
      Enabled: true,
      MaxDepth: 3,
      ExcludePatterns: ['*. Excalidraw', '*. Canvas'],
      MaxTotalSize: 50000,
      AutoSummarize: true
    }
  },
  
  Ui: {
    DialogWidth: 500,
    DialogMaxHeight: 400,
    DialogPosition: 'cursor',
    ShowModeIcons: true
  }
};
```

### 5.2 设置界面实现

```typescript
Class FlowAISettingTab extends PluginSettingTab {
  Plugin: FlowAIPlugin;
  
  Constructor (app: App, plugin: FlowAIPlugin) {
    Super (app, plugin);
    This. Plugin = plugin;
  }
  
  Display (): void {
    Const { containerEl } = this;
    ContainerEl.Empty ();
    
    // 创建标签页
    Const tabContainer = containerEl.CreateDiv ('flowai-settings-tabs');
    Const contentContainer = containerEl.CreateDiv ('flowai-settings-content');
    
    Const tabs = [
      { id: 'providers', label: 'AI 服务商', icon: '🤖' },
      { id: 'models', label: '模型分配', icon: '⚙️' },
      { id: 'modes', label: '模式配置', icon: '🎯' },
      { id: 'trigger', label: '触发设置', icon: '⌨️' },
      { id: 'advanced', label: '高级选项', icon: '🔧' }
    ];
    
    Let activeTab = 'providers';
    
    // 渲染标签页
    Tabs.ForEach (tab => {
      Const tabBtn = tabContainer.CreateEl ('button', {
        Cls: 'flowai-tab-button' + (tab. Id === activeTab ? ' active' : ''),
        Text: `${tab. Icon} ${tab. Label}`
      });
      
      TabBtn.AddEventListener ('click', () => {
        // 更新活动标签
        TabContainer.QuerySelectorAll ('. Flowai-tab-button'). ForEach (btn => {
          Btn.RemoveClass ('active');
        });
        TabBtn.AddClass ('active');
        
        // 渲染内容
        ContentContainer.Empty ();
        This.RenderTabContent (contentContainer, tab. Id);
      });
    });
    
    // 渲染默认标签内容
    This.RenderTabContent (contentContainer, activeTab);
  }
  
  Private renderTabContent (container: HTMLElement, tabId: string): void {
    Switch (tabId) {
      Case 'providers':
        This.RenderProvidersTab (container);
        Break;
      Case 'models':
        This.RenderModelsTab (container);
        Break;
      Case 'modes':
        This.RenderModesTab (container);
        Break;
      Case 'trigger':
        This.RenderTriggerTab (container);
        Break;
      Case 'advanced':
        This.RenderAdvancedTab (container);
        Break;
    }
  }
  
  Private renderProvidersTab (container: HTMLElement): void {
    Container.CreateEl ('h2', { text: 'AI 服务商配置' });
    
    // 添加服务商按钮
    Const addBtn = container.CreateEl ('button', {
      Cls: 'mod-cta',
      Text: '+ 添加自定义服务商'
    });
    
    AddBtn.AddEventListener ('click', () => {
      This.ShowAddProviderModal ();
    });
    
    // 列出现有服务商
    Const providersList = container.CreateDiv ('flowai-providers-list');
    
    This.Plugin.Settings.Providers.ForEach (provider => {
      This.RenderProviderCard (providersList, provider);
    });
  }
  
  Private renderProviderCard (container: HTMLElement, provider: ProviderConfig): void {
    Const card = container.CreateDiv ('flowai-provider-card');
    
    // 标题行
    Const header = card.CreateDiv ('flowai-provider-header');
    
    Const toggle = new Setting (header)
      .setName (provider. Name)
      .setDesc (`类型: ${provider. Type}`)
      .addToggle (toggle => toggle
        .setValue (provider. Enabled)
        .onChange (async (value) => {
          Provider. Enabled = value;
          Await this.Plugin.SaveSettings ();
          This.Plugin.ProviderManager.InitializeProviders ();
        }));
    
    // API 密钥设置
    New Setting (card)
      .setName ('API 密钥')
      .addText (text => text
        .setPlaceholder ('输入 API 密钥')
        .setValue (provider. ApiKey)
        .onChange (async (value) => {
          Provider. ApiKey = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    // 测试连接按钮
    Const testBtn = card.CreateEl ('button', {
      Text: '测试连接',
      Cls: 'mod-warning'
    });
    
    TestBtn.AddEventListener ('click', async () => {
      TestBtn. TextContent = '测试中...';
      TestBtn. Disabled = true;
      
      Try {
        Const providerInstance = this.Plugin.ProviderManager.GetProvider (provider. Id);
        Const isValid = await providerInstance.ValidateConnection ();
        
        If (isValid) {
          New Notice ('连接成功！');
          TestBtn. TextContent = '✓ 连接成功';
          TestBtn.AddClass ('mod-success');
        } else {
          New Notice ('连接失败，请检查配置');
          TestBtn. TextContent = '✗ 连接失败';
        }
      } catch (error) {
        New Notice (`测试失败: ${error. Message}`);
        TestBtn. TextContent = '✗ 测试失败';
      } finally {
        TestBtn. Disabled = false;
        SetTimeout (() => {
          TestBtn. TextContent = '测试连接';
          TestBtn.RemoveClass ('mod-success');
        }, 2000);
      }
    });
    
    // 模型列表
    Const modelsSection = card.CreateDiv ('flowai-provider-models');
    ModelsSection.CreateEl ('h4', { text: '模型列表' });
    
    Provider.Models.ForEach (model => {
      Const modelItem = modelsSection.CreateDiv ('flowai-model-item');
      ModelItem.CreateSpan ({ text: `${model. Name} (${model. Type})` });
    });
    
    // 删除按钮（仅自定义服务商）
    If (provider. IsCustom) {
      Const deleteBtn = card.CreateEl ('button', {
        Text: '删除服务商',
        Cls: 'mod-warning'
      });
      
      DeleteBtn.AddEventListener ('click', async () => {
        If (confirm (`确定要删除服务商"${provider. Name}"吗？`)) {
          Const index = this.Plugin.Settings.Providers.IndexOf (provider);
          This.Plugin.Settings.Providers.Splice (index, 1);
          Await this.Plugin.SaveSettings ();
          This.Display (); // 刷新界面
        }
      });
    }
  }
  
  Private renderModesTab (container: HTMLElement): void {
    Container.CreateEl ('h2', { text: '模式配置' });
    
    // 续写模式配置
    Container.CreateEl ('h3', { text: '续写模式' });
    
    New Setting (container)
      .setName ('上下文长度')
      .setDesc ('提取光标前多少字符作为上下文')
      .addSlider (slider => slider
        .setLimits (100, 2000, 100)
        .setValue (this. Plugin. Settings. Modes. Continue. ContextLength)
        .setDynamicTooltip ()
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. Continue. ContextLength = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    New Setting (container)
      .setName ('最大输出长度')
      .setDesc ('续写内容的最大字符数')
      .addSlider (slider => slider
        .setLimits (100, 2000, 100)
        .setValue (this. Plugin. Settings. Modes. Continue. MaxOutputLength)
        .setDynamicTooltip ()
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. Continue. MaxOutputLength = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    New Setting (container)
      .setName ('默认提示词模板')
      .setDesc ('直接回车时使用的提示词')
      .addTextArea (text => text
        .setPlaceholder ('输入提示词模板')
        .setValue (this. Plugin. Settings. Modes. Continue. DefaultPromptTemplate)
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. Continue. DefaultPromptTemplate = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    // 改写模式配置
    Container.CreateEl ('h3', { text: '改写模式' });
    
    New Setting (container)
      .setName ('默认提示词模板')
      .addTextArea (text => text
        .setValue (this. Plugin. Settings. Modes. Rewrite. DefaultPromptTemplate)
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. Rewrite. DefaultPromptTemplate = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    New Setting (container)
      .setName ('最大输出长度')
      .addSlider (slider => slider
        .setLimits (100, 2000, 100)
        .setValue (this. Plugin. Settings. Modes. Rewrite. MaxOutputLength)
        .setDynamicTooltip ()
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. Rewrite. MaxOutputLength = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    // 生成图片模式配置
    Container.CreateEl ('h3', { text: '生成图片模式' });
    
    New Setting (container)
      .setName ('默认生成数量')
      .addSlider (slider => slider
        .setLimits (1, 4, 1)
        .setValue (this. Plugin. Settings. Modes. ImageGen. DefaultCount)
        .setDynamicTooltip ()
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. ImageGen. DefaultCount = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    New Setting (container)
      .setName ('图片保存路径')
      .addText (text => text
        .setPlaceholder ('assets/flowai-images')
        .setValue (this. Plugin. Settings. Modes. ImageGen. SavePath)
        .onChange (async (value) => {
          This. Plugin. Settings. Modes. ImageGen. SavePath = value;
          Await this.Plugin.SaveSettings ();
        }));
  }
  
  Private renderTriggerTab (container: HTMLElement): void {
    Container.CreateEl ('h2', { text: '触发设置' });
    
    New Setting (container)
      .setName ('自定义快捷键')
      .setDesc ('设置启动 FlowAI 的快捷键')
      .addText (text => text
        .setPlaceholder ('Mod+Shift+A')
        .setValue (this. Plugin. Settings. Trigger. CustomHotkey)
        .onChange (async (value) => {
          This. Plugin. Settings. Trigger. CustomHotkey = value;
          Await this.Plugin.SaveSettings ();
        }));
    
    New Setting (container)
      .setName ('启用右键菜单')
      .setDesc ('在编辑器右键菜单中显示 FlowAI 选项')
      .addToggle (toggle => toggle
        .setValue (this. Plugin. Settings. Trigger. ContextMenuEnabled)
        .onChange (async (value) => {
          This. Plugin. Settings. Trigger. ContextMenuEnabled = value;
          Await this.Plugin.SaveSettings ();
        }));
  }
  
  Private showAddProviderModal (): void {
    Const modal = new AddProviderModal (this. App, async (provider) => {
      This.Plugin.Settings.Providers.Push (provider);
      Await this.Plugin.SaveSettings ();
      This.Display (); // 刷新界面
    });
    Modal.Open ();
  }
}
```

## 六、跨平台兼容性

### 6.1 操作系统适配

```typescript
Class PlatformAdapter {
  Static getPlatform (): 'mac' | 'windows' | 'linux' {
    Const platform = window.Navigator.Platform.ToLowerCase ();
    
    If (platform.Includes ('mac')) return 'mac';
    If (platform.Includes ('win')) return 'windows';
    Return 'linux';
  }
  
  Static getModifierKey (): 'Cmd' | 'Ctrl' {
    Return this.GetPlatform () === 'mac' ? 'Cmd' : 'Ctrl';
  }
  
  Static formatHotkey (hotkey: string): string {
    Const modifier = this.GetModifierKey ();
    Return hotkey.Replace ('Mod', modifier);
  }
  
  Static normalizeShortcut (event: KeyboardEvent): string {
    Const parts: string[] = [];
    
    If (event. CtrlKey || event. MetaKey) {
      Parts.Push (this.GetModifierKey ());
    }
    If (event. ShiftKey) parts.Push ('Shift');
    If (event. AltKey) parts.Push ('Alt');
    Parts.Push (event. Key);
    
    Return parts.Join ('+');
  }
}
```

### 6.2 文件系统适配

```typescript
Class FileSystemAdapter {
  Private vault: Vault;
  
  Constructor (vault: Vault) {
    This. Vault = vault;
  }
  
  NormalizePath (path: string): string {
    // 统一路径分隔符
    Return path.Replace (/\\/g, '/');
  }
  
  async ensureDirectory (path: string): Promise<void> {
    Const normalizedPath = this.NormalizePath (path);
    
    Try {
      Await this.Vault.Adapter.Exists (normalizedPath);
    } catch {
      // 目录不存在，创建它
      Await this.Vault.CreateFolder (normalizedPath);
    }
  }
  
  async saveFile (path: string, data: ArrayBuffer): Promise<void> {
    Const normalizedPath = this.NormalizePath (path);
    Const dir = normalizedPath.Substring (0, normalizedPath.LastIndexOf ('/'));
    
    // 确保目录存在
    Await this.EnsureDirectory (dir);
    
    // 保存文件
    Await this.Vault.Adapter.WriteBinary (normalizedPath, data);
  }
}
</void></void>
```

## 七、错误处理与日志

### 7.1 错误处理系统

```typescript
Class ErrorHandler {
  Static handle (error: Error, context?: string): void {
    Console.Error (`FlowAI Error${context ? ` [${context}]` : ''}:`, error);
    
    // 用户友好的错误消息
    Const userMessage = this.GetUserMessage (error);
    New Notice (`FlowAI: ${userMessage}`, 5000);
  }
  
  Private static getUserMessage (error: Error): string {
    If (error.Message.Includes ('API key')) {
      Return '请检查 API 密钥配置';
    }
    
    If (error.Message.Includes ('network') || error.Message.Includes ('fetch')) {
      Return '网络连接失败，请检查网络设置';
    }
    
    If (error.Message.Includes ('rate limit')) {
      Return 'API 调用频率超限，请稍后重试';
    }
    
    If (error.Message.Includes ('timeout')) {
      Return '请求超时，请重试';
    }
    
    Return error. Message || '操作失败';
  }
}

Class Logger {
  Private static level: 'debug' | 'info' | 'warn' | 'error' = 'info';
  
  Static debug (message: string, ... Args: any[]): void {
    If (this. Level === 'debug') {
      Console.Debug (`[FlowAI Debug]`, message, ... Args);
    }
  }
  
  Static info (message: string, ... Args: any[]): void {
    If (['debug', 'info']. Includes (this. Level)) {
      Console.Info (`[FlowAI]`, message, ... Args);
    }
  }
  
  Static warn (message: string, ... Args: any[]): void {
    Console.Warn (`[FlowAI Warning]`, message, ... Args);
  }
  
  Static error (message: string, error?: Error): void {
    Console.Error (`[FlowAI Error]`, message, error);
  }
}
```

## 八、性能优化

### 8.1 缓存策略

```typescript
Class CacheManager {
  private cache: Map<string, cacheentry="">;
  Private maxSize: number = 100;
  Private ttl: number = 3600000; // 1小时
  
  Constructor () {
    This. Cache = new Map ();
  }
  
  Set (key: string, value: any, ttl?: number): void {
    // 清理过期缓存
    This.Cleanup ();
    
    // 如果缓存已满，删除最旧的条目
    If (this. Cache. Size >= this. MaxSize) {
      Const firstKey = this.Cache.Keys (). Next (). Value;
      This.Cache.Delete (firstKey);
    }
    
    This.Cache.Set (key, {
      Value,
      Timestamp: Date.Now (),
      Ttl: ttl || this. Ttl
    });
  }
  
  get<t>(key: string): T | null {
    Const entry = this.Cache.Get (key);
    
    If (! Entry) return null;
    
    // 检查是否过期
    If (Date.Now () - entry. Timestamp > entry. Ttl) {
      This.Cache.Delete (key);
      Return null;
    }
    
    Return entry. Value as T;
  }
  
  Private cleanup (): void {
    Const now = Date.Now ();
    
    For (const [key, entry] of this.Cache.Entries ()) {
      If (now - entry. Timestamp > entry. Ttl) {
        This.Cache.Delete (key);
      }
    }
  }
  
  Clear (): void {
    This.Cache.Clear ();
  }
}

Interface CacheEntry {
  Value: any;
  Timestamp: number;
  Ttl: number;
}
</t></string,>
```

### 8.2 防抖与节流

```typescript
function debounce<t extends="" (...args:="" any[])=""> any>(
  Func: T,
  Wait: number
): (... Args: Parameters<t>) => void {
  Let timeout: NodeJS. Timeout | null = null;
  
  return function (... Args: Parameters<t>) {
    If (timeout) clearTimeout (timeout);
    
    Timeout = setTimeout (() => {
      Func (... Args);
    }, wait);
  };
}

function throttle<t extends="" (...args:="" any[])=""> any>(
  Func: T,
  Limit: number
): (... Args: Parameters<t>) => void {
  Let inThrottle: boolean = false;
  
  return function (... Args: Parameters<t>) {
    If (! InThrottle) {
      Func (... Args);
      InThrottle = true;
      
      SetTimeout (() => {
        InThrottle = false;
      }, limit);
    }
  };
}
</t></t></t></t></t></t>
```

## 九、测试与质量保证

### 9.1 单元测试示例

```typescript
Describe ('ModeDetector', () => {
  Let detector: ModeDetector;
  Let mockEditor: Editor;
  
  BeforeEach (() => {
    Detector = new ModeDetector ();
    MockEditor = createMockEditor ();
  });
  
  Test ('should detect continue mode when no text selected', () => {
    MockEditor. GetSelection = () => '';
    
    Const mode = detector.DetectMode (mockEditor);
    
    Expect (mode). ToBe (DialogMode. CONTINUE);
  });
  
  Test ('should detect rewrite mode when text selected', () => {
    MockEditor. GetSelection = () => 'selected text';
    
    Const mode = detector.DetectMode (mockEditor);
    
    Expect (mode). ToBe (DialogMode. REWRITE);
  });
});

Describe ('ContextManager', () => {
  Test ('should extract note context correctly', async () => {
    Const manager = new ContextManager (mockPlugin);
    Const files = [mockFile1, mockFile2];
    
    Const context = await manager.GetNoteContext (files);
    
    Expect (context). ToContain (mockFile1. Basename);
    Expect (context). ToContain (mockFile2. Basename);
  });
});
```

## 十、部署与发布

### 10.1 构建配置

```json
{
  "name": "flowai",
  "version": "2.0.0",
  "description": "AI-powered writing assistant for Obsidian",
  "main": "main. Js",
  "scripts": {
    "dev": "node esbuild. Config. Mjs",
    "build": "tsc -noEmit -skipLibCheck && node esbuild. Config. Mjs production",
    "test": "jest",
    "lint": "eslint src",
    "version": "node version-bump. Mjs && git add manifest. Json versions. Json"
  },
  "keywords": [
    "obsidian",
    "ai",
    "writing",
    "assistant"
  ],
  "author": "Your Name",
  "license": "MIT"
}
```

### 10.2 版本管理

- 遵循语义化版本规范（Semantic Versioning）

- 主版本号：不兼容的 API 变更

- 次版本号：向后兼容的功能增加

- 修订号：向后兼容的问题修复

## 十一、未来扩展计划

### 11.1 V2.1计划功能

- 支持更多 AI 提供商（Claude、通义千问等）

- 多语言界面支持

- 提示词库市场

- 协作功能（团队共享配置）

- 高级统计分析

### 11.2 V3.0愿景

- 本地 AI 模型支持

- 语音输入集成

- 实时协作写作

- 智能推荐系统

- 插件生态系统

## 附录

### A. 快捷键参考

| 功能 | macOS | Windows/Linux |
| --- | --- | --- |
| 启动 FlowAI | Cmd+Shift+A | Ctrl+Shift+A |
| 提交对话框 | Cmd+Enter | Ctrl+Enter |
| 关闭对话框 | Escape | Escape |
| 快速续写 | 自定义 | 自定义 |
| 快速改写 | 自定义 | 自定义 |

### B. API 端点参考

详见各 AI 提供商官方文档：

- OpenAI: <https://platform.openai.com/docs>

- Gemini: <https://ai.google.dev/docs>

- 豆包: <https://www.volcengine.com/docs/82379>

- Kimi: <https://platform.moonshot.cn/docs>

- 千问: <https://help.aliyun.com/zh/dashscope>

### C. 常见问题

**Q: 如何配置自定义 AI 服务商？**\
A: 在设置页面的"AI 服务商"标签中，点击"添加自定义服务商"按钮，填写相关信息即可。

**Q: 为什么 AI 生成速度很慢？**\
A: 可能是网络问题或 API 服务商响应慢，建议切换到其他服务商或检查网络连接。

**Q: 如何备份我的配置？**\
A: 配置文件位于`. Obsidian/plugins/flowai/data. Json`，复制该文件即可备份。

**Q: 支持离线使用吗？**\
A: 当前版本需要网络连接调用 AI 服务，V3.0计划支持本地 AI 模型。