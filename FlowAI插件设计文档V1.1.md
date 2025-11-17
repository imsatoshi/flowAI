---
created: 2025-11-16 20:45:11
Status:
  - 永久
tags:
  - AI工具
  - obsidian使用技巧
---
## 一、项目概述

### 1.1 项目背景

FlowAI 是一款专为 Obsidian 设计的 AI 增强型笔记插件，旨在复现并扩展 Flowtext 插件的革命性交互体验。通过符号驱动的即时 AI 交互, 实现笔记内容的智能续写、改写、生成与增强，打造沉浸式智能写作环境。

### 1.2 设计目标

- **无缝集成**：AI 功能深度融入编辑器，不破坏现有写作流

- **即时响应**：毫秒级符号识别与对话框弹出，流式内容输出

- **多模态支持**：文本、图像等多种内容形式的 AI 处理

- **高度可扩展**：支持自定义 AI 提供商、提示词库和功能模块

- **国产 AI 友好**：深度支持豆包、Kimi 等国产 AI 模型

### 1.3 核心交互哲学

摒弃传统侧边栏 AI 交互模式，采用"在情境中" (in-context) 的符号驱动设计，让 AI 能力像"大脑中的想法"一样自然流动，而非外部工具。

## 二、功能架构设计

### 2.1 核心功能模块

#### 2.1.1 智能续写引擎 (@符号触发)

```typescript
// 核心交互流程
// 用户输入: "@" → 弹出浮动对话框 → 输入指令 → 流式输出到光标位置

interface ContinuationConfig {
  triggerSymbol: '@';
  dialogPlacement: 'cursor' | 'block';
  streamingBehavior: 'typewriter' | 'chunk';
  contextWindow: number; // 上下文字符数
  autoFormat: boolean;   // 自动格式化输出
  noteContext: string[]; // 选择的笔记文件路径
  folderContext: string; // 选择的文件夹路径
}
```

**功能特性：**

- **行间续写**：在行内任意位置触发，支持句子级补全

- **段落续写**：在段落末尾触发，支持逻辑连贯的扩展

- **多轮对话**：续写后可通过对话框继续优化

- **上下文感知**：自动分析前 N 个字符/段落作为提示

- **笔记引用**：在对话框中输入 `@` 选择笔记文件，添加为上下文

- **文件夹上下文**：选择文件夹，将文件夹内所有笔记作为知识库

**技术实现要点：**

- 实时监听编辑器 `keyup` 事件，检测 `@` 符号输入

- 维护光标位置状态栈，确保输出位置精确

- 实现 SSE (Server-Sent Events) 流式接收 AI 响应

- 打字机效果：逐字插入内容，支持可调节速度 (30-100ms/字符)

#### 2.1.2 智能改写系统 ( #符号触发 )

```typescript
interface RewriteConfig {
  triggerSymbol: '#';
  selectionRequired: boolean;
  promptLibrary: PromptItem[];
  multiTurn: boolean;
  previewMode: 'inline' | 'dialog';
  defaultPromptTemplate: string; // "@改写：[输入提示词]"
}

interface PromptItem {
  id: string;
  name: string;
  prompt: string;
  category: 'polish' | 'translate' | 'summarize' | 'custom';
  hotkey?: string;
}

interface RewriteState {
  originalText: string;
  newText: string;
  status: 'pending' | 'accepted' | 'rejected';
  position: EditorPosition;
}
```

**功能特性：**

- **预设提示词库**：内置润色、翻译、总结、简化等常用操作

- **自定义提示词**：用户可添加个人提示词模板

- **选中内容改写**：先选中文本再触发，支持批量处理

- **行内预览确认**：改写结果直接显示在原文后，原文变为划线待删除状态

- **一键接受/拒绝**：接受则删除原文保留新文本，拒绝则删除新文本恢复原文

**交互流程：**

1. 用户选中需要改写的文本

2. 按下 `#` 符号 → 弹出对话框

3. 对话框输入区默认显示："@改写：[输入提示词]"

4. 用户输入改写要求（如"翻译成英文"）

5. AI 处理后，新文本插入到原文后方

6. 原文添加删除线样式并显示为红色，显示"接受更改"/"拒绝更改"按钮

7. 用户点击按钮确认操作

**视觉效果：**

```plaintext
原始文本: 这是一段需要改写的内容。
改写后显示:
~~这是一段需要改写的内容。~~【接受】【拒绝】
This is a paragraph that needs to be rewritten.
```

#### 2.1.3 文生图引擎

```typescript
interface ImageGenerationConfig {
  providers: {
    doubao: { // 豆包
      enabled: boolean;
      apiKey: string;
      models: string[];
    };
    gemini: {
      enabled: boolean;
      apiKey: string;
      models: string[];
    };
    dalle: {
      enabled: boolean;
      apiKey: string;
      models: string[];
    };
  };
  defaultProvider: 'doubao' | 'gemini' | 'dalle';
  defaultModel: string;
  imageStyle: 'block' | 'inline';
  sizeOptions: ['256x256', '512x512', '1024x1024'];
  quality: 'standard' | 'high';
}
```

**功能特性：**

- **块级图片**：独占一行，支持标题和描述

- **行内图片**：文字环绕，适合小型图标/表情

- **多提供商支持**：豆包、Gemini、DALL-E 等主流图像服务

- **图片缓存**：生成的图片自动保存到库内指定文件夹

**交互设计：**

- 触发方式：`@生成图片: [描述]` 或专用快捷键

- 实时进度：显示生成进度条和步骤详情

- 失败重试：自动回退到其他提供商或显示错误详情

#### 2.1.4 图片解析模块

```typescript
interface ImageRecognitionConfig {
  provider: 'doubao-vision' | 'gemini-vision' | 'gpt-4-vision' | 'kimi-vision';
  defaultModel: string;
  autoExtractText: boolean;
  supportedFormats: ['jpg', 'png', 'webp', 'gif'];
  maxFileSize: number; // MB
}
```

**功能特性：**

- **图片上传**：对话框内置上传按钮，支持拖拽和点击上传

- **多格式支持**：JPG、PNG、WEBP、GIF 等常见格式

- **智能解析**：自动识别图片内容并提取文字、描述场景

- **公式识别**：自动识别图片中的数学公式并转换为 LaTeX（作为通用功能的一部分）

- **图表分析**：识别图表数据并生成文字描述

**工作流程：**

1. 用户在对话框中点击"📎 上传图片"按钮

2. 选择图片文件或拖拽到对话框

3. 图片显示预览缩略图

4. 用户输入分析要求（如"提取文字"、"描述这张图"、"识别公式"）

5. AI 分析图像并返回文本结果

6. 结果直接插入到笔记中

### 2.2 上下文增强功能

#### 2.2.1 笔记文件选择器

```typescript
interface NotePickerConfig {
  triggerSymbol: '@';
  searchScope: 'all' | 'current-folder' | 'tags';
  multiSelect: boolean;
  maxSelections: number;
  showPreview: boolean;
}

class NotePicker {
  async selectNotes(query: string): Promise<tfile[]> {
    // 模糊搜索笔记
    const files = this.vault.getMarkdownFiles();
    const matches = fuzzySearch(files, query);
    return this.showSuggestion(matches);
  }
  
  async getContextFromNotes(files: TFile[]): Promise<string> {
    let context = '';
    for (const file of files) {
      const content = await this.vault.read(file);
      context += `

# ${file.basename}
${content}`;
    }
    return context;
  }
}
</string></tfile[]>
```

**功能特性：**

- **对话框内触发**：在输入框中输入 `@` 弹出笔记选择器

- **模糊搜索**：支持笔记名称、路径、标签搜索

- **多选支持**：可选择多个笔记作为上下文

- **实时预览**：悬停显示笔记内容预览

- **上下文标记**：选中的笔记在对话框中显示为标签

**交互示例：**

```plaintext
对话框输入区：
 @[[笔记A]] @[[笔记B]]：总结笔记内容
               ↑ 点击显示笔记选择器

已选择上下文：
[📄 笔记A ✕] [📄 笔记B ✕]
```

#### 2.2.2 文件夹上下文选择器

```typescript
interface FolderPickerConfig {
  enabled: boolean;
  maxDepth: number; // 最大递归深度
  excludePatterns: string[]; // 排除模式，如 "*.excalidraw"
  maxTotalSize: number; // 最大总字符数
}

class FolderPicker {
  async selectFolder(): Promise<tfolder> {
    return this.showFolderModal();
  }
  
  async getContextFromFolder(folder: TFolder, depth: number = 2): Promise<string> {
    const files = await this.getAllMarkdownFiles(folder, depth);
    let context = `# 文件夹: ${folder.path}

`;
    
    for (const file of files) {
      const content = await this.vault.read(file);
      context += `## ${file.path}
${content}

`;
    }
    
    return context;
  }
}
</string></tfolder>
```

**功能特性：**

- **对话框按钮触发**：工具栏新增"📁 选择文件夹"按钮

- **树形选择器**：显示库的文件夹结构

- **递归读取**：自动读取文件夹内所有笔记（可配置深度）

- **智能截断**：超出字符限制时智能选择最相关的笔记

- **排除规则**：可配置排除特定类型文件

**交互流程：**

1. 点击对话框中的"📁"按钮

2. 弹出文件夹选择模态框

3. 选择目标文件夹

4. 系统自动读取文件夹内所有. Md 文件

5. 显示文件夹路径和包含的文件数量

6. 提交时将所有内容作为上下文发送给 AI

### 2.3 代码辅助

- **代码续写**：在代码块内触发，支持多语言

- **代码解释**：选中代码后要求 AI 添加注释

- **Bug 修复**：分析代码并提供修复建议

## 三、UI/UX 详细设计

### 3.1 对话框系统

#### 3.1.1 浮动对话框组件

```typescript
interface FlowAIDialogConfig {
  width: 450;
  maxHeight: 300;
  position: 'cursor' | 'caret' | 'screen-center';
  animation: 'fade' | 'slide' | 'none';
  zIndex: 1000;
  backdrop: false;
}
```

**视觉设计：**

- **半透明毛玻璃效果**：`backdrop-filter: blur(10px)`

- **圆角设计**：`border-radius: 12px`

- **阴影层次**：`box-shadow: 0 4px 24px rgba(0,0,0,0.15)`

- **边框**：1px solid var (--background-modifier-border)

- **字体**：继承 Obsidian 主题字体

**布局结构：**

```plaintext
┌─────────────────────────────────────┐
│ [◉] FlowAI Dialog              ✕   │  ← 标题栏（可拖动）
├─────────────────────────────────────┤
│ 📎 上传图片  📄 选择笔记  📁 选择文件夹│  ← 上下文工具栏
├─────────────────────────────────────┤
│ 已选择: [📄 笔记A ✕] [📁 项目文档 ✕] │  ← 上下文标签区
├─────────────────────────────────────┤
│ ┌─────────────────────────────────┐ │
│ │ 输入提示词...                   │ │  ← 多行文本输入区(textarea)
│ │                                 │ │     可自动扩展高度
│ │                                 │ │     支持换行和粘贴
│ └─────────────────────────────────┘ │
├─────────────────────────────────────┤
│ 提供商 [豆包▼] 模型 [doubao-pro▼]   │  ← 模型选择
│ ⚙ 设置  📋 历史  ⏱ 计时              │
├─────────────────────────────────────┤
│            [取消] [提交]             │  ← 操作按钮
└─────────────────────────────────────┘
```

#### 3.1.2 输入区域实现细节

**技术实现：**

```typescript
class FlowAIDialog extends Modal {
  private inputTextarea: HTMLTextAreaElement;
  
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass('flowai-dialog');
    
    // 创建输入区域容器
    const inputContainer = contentEl.createDiv('flowai-input-container');
    
    // 创建多行文本输入框
    this.inputTextarea = inputContainer.createEl('textarea', {
      cls: 'flowai-textarea',
      attr: {
        placeholder: this.getPlaceholderText(),
        rows: '3',
        spellcheck: 'false'
      }
    });
    
    // 自动调整高度
    this.inputTextarea.addEventListener('input', this.autoResize.bind(this));
    
    // 监听快捷键
    this.inputTextarea.addEventListener('keydown', this.handleKeydown.bind(this));
    
    // 自动聚焦
    setTimeout(() => {
      this.inputTextarea.focus();
    }, 50);
  }
  
  private autoResize() {
    this.inputTextarea.style.height = 'auto';
    this.inputTextarea.style.height = this.inputTextarea.scrollHeight + 'px';
  }
  
  private handleKeydown(evt: KeyboardEvent) {
    // Ctrl/Cmd + Enter 提交
    if ((evt.ctrlKey || evt.metaKey) && evt.key === 'Enter') {
      evt.preventDefault();
      this.submit();
    }
    // ESC 取消
    if (evt.key === 'Escape') {
      this.close();
    }
  }
  
  private getPlaceholderText(): string {
    switch (this.mode) {
      case 'rewrite':
        return '@改写：[输入提示词]';
      case 'continue':
        return '输入续写指令...';
      default:
        return '输入提示词...';
    }
  }
}
```

**样式设计：**

```css
.flowai-textarea {
  width: 100%;
  min-height: 60px;
  max-height: 200px;
  padding: 8px 12px;
  border: 1px solid var(--background-modifier-border);
  border-radius: 6px;
  background: var(--background-primary);
  color: var(--text-normal);
  font-family: var(--font-text);
  font-size: 14px;
  line-height: 1.5;
  resize: vertical;
  overflow-y: auto;
  transition: border-color 0.2s;
}

.flowai-textarea:focus {
  outline: none;
  border-color: var(--interactive-accent);
  box-shadow: 0 0 0 2px var(--interactive-accent-hover);
}

.flowai-textarea::placeholder {
  color: var(--text-muted);
  opacity: 0.7;
}
```

**关键特性：**

1. **可输入性保证**：

   - 使用原生 `<textarea>` 元素，确保键盘输入正常

   - 延迟50ms 自动聚焦，避免对话框动画干扰

   - 禁用拼写检查，提升性能

2. **自动高度调整**：

   - 根据内容动态调整高度

   - 最小60px，最大200px

   - 超出最大高度时显示滚动条

3. **快捷键支持**：

   - `Ctrl/Cmd + Enter`：快速提交

   - `Escape`：取消并关闭对话框

   - `Tab`：保留默认行为（缩进）

4. **粘贴支持**：

   - 支持多行文本粘贴

   - 支持富文本粘贴（自动转纯文本）

   - 支持图片粘贴（触发图片上传流程）

## 四、技术实现架构

### 4.1 插件整体架构

```plaintext
┌─────────────────────────────────────────┐
│           Obsidian Editor API           │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│         FlowAI Core Controller          │
│  (事件监听、路由分发、状态管理)          │
└──────┬──────────┬──────────┬───────────┘
       │          │          │
       ▼          ▼          ▼
┌──────────┐ ┌─────────┐ ┌──────────┐
│ Dialog   │ │ Stream  │ │ Provider │
│ Manager  │ │ Manager │ │ Manager  │
└────┬─────┘ └────┬────┘ └────┬─────┘
     │            │           │
     ▼            ▼           ▼
┌──────────┐ ┌─────────┐ ┌──────────┐
│ UI       │ │ Content │ │ AI APIs  │
│Components││ Processor││ (OpenAI, │
└──────────┘ └─────────┘ │  Gemini, │
                         │  豆包,   │
                         │  Kimi)   │
                         └──────────┘
```

### 4.2 核心模块设计

#### 4.2.1 事件管理器

```typescript
class FlowAIEventManager {
  private editor: Editor;
  private vault: Vault;
  
  constructor(plugin: FlowAIPlugin) {
    this.setupEditorListeners();
    this.setupVaultListeners();
  }
  
  private setupEditorListeners() {
    // 符号检测
    this.plugin.registerDomEvent(document, 'keyup', this.handleSymbolInput);
    // 光标移动
    this.plugin.registerEditorSuggestion(this.handleCursorMove);
  }
  
  private handleSymbolInput = (evt: KeyboardEvent) => {
    if (this.isSymbolTrigger(evt)) {
      const context = this.getEditorContext();
      this.openDialog(context);
    }
  };
  
  // 防抖处理：避免符号重复触发
  private debounceSymbol = debounce(300);
}
```

#### 4.2.2 对话框管理器

```typescript
class DialogManager {
  private activeDialog: FlowAIDialog | null = null;
  
  openDialog(context: EditorContext): FlowAIDialog {
    // 关闭已有对话框
    if (this.activeDialog) {
      this.activeDialog.close();
    }
    
    const dialog = new FlowAIDialog(this.plugin, context);
    
    dialog.on('submit', (data) => this.handleSubmit(dialog, data));
    dialog.on('cancel', () => this.cleanupDialog());
    
    this.activeDialog = dialog;
    return dialog;
  }
  
  private async handleSubmit(dialog: FlowAIDialog, data: AIOptions) {
    // 关闭对话框
    dialog.close();
    
    // 显示生成状态
    this.stateManager.onGenerationStart();
    
    try {
      // 创建流式响应
      const stream = await this.providerManager.createStream(data);
      
      // 直接在编辑器中渲染
      await this.streamRenderer.renderStream(stream, data.insertPosition);
      
      this.stateManager.onGenerationComplete();
    } catch (error) {
      this.stateManager.onGenerationError(error.message);
    }
  }
  
  private cleanupDialog() {
    if (this.activeDialog) {
      this.activeDialog = null;
    }
  }
}
```

### 4.3 流式处理引擎

#### 4.3.1 统一流接口

```typescript
interface AIStreamProvider {
  createStream(request: AIRequest): Promise<readablestream>;
  cancelStream(streamId: string): Promise<void>;
  getModels(): Promise<modelinfo[]>;
}

interface AIRequest {
  prompt: string;
  context: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
  images?: File[];
  noteContext?: TFile[]; // 笔记文件上下文
  folderContext?: TFolder; // 文件夹上下文
}
</modelinfo[]></void></readablestream>
```

#### 4.3.2 提供商适配器模式

```typescript
class ProviderAdapterFactory {
  static createProvider(config: ProviderConfig): AIStreamProvider {
    switch (config.type) {
      case 'openai':
        return new OpenAIAdapter(config);
      case 'gemini':
        return new GeminiAdapter(config);
      case 'doubao':
        return new DoubaoAdapter(config);
      case 'kimi':
        return new KimiAdapter(config);
      case 'custom':
        return new CustomAPIAdapter(config);
      default:
        throw new Error(`Unsupported provider: ${config.type}`);
    }
  }
}

// 豆包适配器示例
class DoubaoAdapter implements AIStreamProvider {
  async createStream(request: AIRequest): Promise<readablestream> {
    const response = await fetch(`${this.baseUrl}/api/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: request.model,
        messages: this.buildMessages(request),
        stream: true,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
      }),
    });
    
    return this.parseSSEStream(response.body);
  }
  
  private buildMessages(request: AIRequest): any[] {
    const messages = [];
    
    // 添加系统提示
    messages.push({
      role: 'system',
      content: '你是一个专业的写作助手，帮助用户改进和扩展笔记内容。'
    });
    
    // 添加笔记上下文
    if (request.noteContext && request.noteContext.length > 0) {
      const contextContent = await this.getNoteContext(request.noteContext);
      messages.push({
        role: 'system',
        content: `参考上下文：
${contextContent}`
      });
    }
    
    // 添加文件夹上下文
    if (request.folderContext) {
      const folderContent = await this.getFolderContext(request.folderContext);
      messages.push({
        role: 'system',
        content: `知识库内容：
${folderContent}`
      });
    }
    
    // 添加用户消息
    messages.push({
      role: 'user',
      content: request.prompt
    });
    
    return messages;
  }
}

// Kimi适配器示例
class KimiAdapter implements AIStreamProvider {
  private baseUrl: string = 'https://api.moonshot.cn/v1';
  
  async createStream(request: AIRequest): Promise<readablestream> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: request.model,
        messages: this.buildMessages(request),
        stream: true,
        temperature: request.temperature,
      }),
    });
    
    return this.parseSSEStream(response.body);
  }
}
</readablestream></readablestream>
```

## 五、数据模型与存储

### 5.1 配置数据结构

#### 5.1.1 插件主配置

```typescript
interface FlowAIPluginSettings {
  version: string;
  providers: ProviderConfig[];
  modelAssignment: ModelAssignment;
  prompts: PromptLibrary;
  shortcuts: ShortcutConfig;
  behavior: BehaviorConfig;
}

interface ProviderConfig {
  id: string; // 唯一标识
  name: string; // 显示名称，可自定义
  type: 'openai' | 'gemini' | 'doubao' | 'kimi' | 'custom';
  apiKey: string; // API密钥
  baseUrl: string; // API基础URL，可自定义
  models: ModelConfig[]; // 该提供商的模型列表
  enabled: boolean; // 是否启用
  isCustom: boolean; // 是否为用户自定义
  createdAt?: number; // 创建时间
  updatedAt?: number; // 更新时间
}

interface ModelConfig {
  id: string; // 模型ID，用于API调用
  name: string; // 显示名称，可自定义
  type: 'text' | 'image' | 'vision' | 'multimodal';
  contextLength: number; // 上下文长度
  supportsImages: boolean; // 是否支持图片输入
  supportsStreaming: boolean; // 是否支持流式输出
  maxTokens: number; // 最大输出token数
  temperature?: number; // 默认温度
  description?: string; // 模型描述
}

interface ModelAssignment {
  text: {
    providerId: string; // 提供商ID
    modelId: string;    // 模型ID
  };
  image: {
    providerId: string;
    modelId: string;
  };
  vision: {
    providerId: string;
    modelId: string;
  };
}
```

#### 5.1.2 预设提供商配置

```typescript
const DEFAULT_PROVIDERS: ProviderConfig[] = [
  {
    id: 'doubao',
    name: '豆包',
    type: 'doubao',
    apiKey: '',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    enabled: false,
    isCustom: false,
    models: [
      {
        id: 'doubao-pro-32k',
        name: 'Doubao Pro 32K',
        type: 'text',
        contextLength: 32000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000,
        description: '豆包专业版，支持32K上下文'
      },
      {
        id: 'doubao-vision',
        name: 'Doubao Vision',
        type: 'vision',
        contextLength: 8000,
        supportsImages: true,
        supportsStreaming: true,
        maxTokens: 2000,
        description: '豆包视觉模型，支持图片识别'
      }
    ]
  },
  {
    id: 'kimi',
    name: 'Kimi',
    type: 'kimi',
    apiKey: '',
    baseUrl: 'https://api.moonshot.cn/v1',
    enabled: false,
    isCustom: false,
    models: [
      {
        id: 'moonshot-v1-8k',
        name: 'Moonshot V1 8K',
        type: 'text',
        contextLength: 8000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 2000
      },
      {
        id: 'moonshot-v1-32k',
        name: 'Moonshot V1 32K',
        type: 'text',
        contextLength: 32000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4000
      }
    ]
  },
  {
    id: 'openai',
    name: 'OpenAI',
    type: 'openai',
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    enabled: false,
    isCustom: false,
    models: [
      {
        id: 'gpt-4-turbo',
        name: 'GPT-4 Turbo',
        type: 'text',
        contextLength: 128000,
        supportsImages: false,
        supportsStreaming: true,
        maxTokens: 4096
      },
      {
        id: 'gpt-4-vision-preview',
        name: 'GPT-4 Vision',
        type: 'vision',
        contextLength: 128000,
        supportsImages: true,
        supportsStreaming: true,
        maxTokens: 4096
      },
      {
        id: 'dall-e-3',
        name: 'DALL-E 3',
        type: 'image',
        contextLength: 0,
        supportsImages: false,
        supportsStreaming: false,
        maxTokens: 0
      }
    ]
  }
];

const DEFAULT_MODEL_ASSIGNMENT: ModelAssignment = {
  text: {
    providerId: 'doubao',
    modelId: 'doubao-pro-32k'
  },
  image: {
    providerId: 'openai',
    modelId: 'dall-e-3'
  },
  vision: {
    providerId: 'doubao',
    modelId: 'doubao-vision'
  }
};
```

## 六、API 设计规范

### 6.1 内部 API 接口

#### 6.1.1 插件主 API

```typescript
class FlowAIPluginAPI {
  // 续写文本
  async continueText(context: string, options?: ContinueOptions): Promise<string>;
  
  // 改写文本
  async rewriteText(text: string, prompt: string, options?: RewriteOptions): Promise<string>;
  
  // 生成图片
  async generateImage(prompt: string, options?: ImageOptions): Promise<file>;
  
  // 识别图片
  async recognizeImage(image: File, prompt?: string): Promise<string>;
  
  // 获取可用模型
  async getAvailableModels(type?: 'text' | 'image' | 'vision'): Promise<modelinfo[]>;
  
  // 获取笔记上下文
  async getNoteContext(files: TFile[]): Promise<string>;
  
  // 获取文件夹上下文
  async getFolderContext(folder: TFolder, maxDepth?: number): Promise<string>;
  
  // 执行自定义AI请求
  async executeRequest(request: CustomAIRequest): Promise<readablestream>;
}
</readablestream></string></string></modelinfo[]></string></file></string></string>
```

## 七、配置管理系统

### 7.1 设置界面设计

#### 7.1.1 标签页结构

```plaintext
┌─ FlowAI 设置 ───────────────────────────┐
│  AI服务商  │  模型分配  │  提示词  │  快捷键  │  高级  │
└─────────────────────────────────────────┘
```

#### 7.1.2 AI 服务商配置界面

```plaintext
┌─ AI服务商配置 ───────────────────────────┐
│                                          │
│ [+ 添加自定义服务商]                     │
│                                          │
│ ┌─ 豆包 ──────────────────────────────┐ │
│ │ ☑ 启用                               │ │
│ │ 名称: 豆包                  [编辑]   │ │
│ │ URL: https://ark.cn-beijing...      │ │
│ │ API密钥: ••••••••••• [设置] [测试]  │ │
│ │                                      │ │
│ │ 模型列表:                 [+ 添加模型]│ │
│ │ • doubao-pro-32k (文本)    [编辑] [×]│ │
│ │ • doubao-vision (图片识别) [编辑] [×]│ │
│ │                                      │ │
│ │             [删除服务商]             │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ ┌─ Kimi ──────────────────────────────┐ │
│ │ ☑ 启用                               │ │
│ │ 名称: Kimi                  [编辑]   │ │
│ │ URL: https://api.moonshot.cn/v1     │ │
│ │ API密钥: ••••••••••• [设置] [测试]  │ │
│ │                                      │ │
│ │ 模型列表:                 [+ 添加模型]│ │
│ │ • moonshot-v1-8k (文本)    [编辑] [×]│ │
│ │ • moonshot-v1-32k (文本)   [编辑] [×]│ │
│ │                                      │ │
│ │             [删除服务商]             │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ ┌─ 我的自定义API (自定义) ────────────┐ │
│ │ ☑ 启用                               │ │
│ │ 名称: 我的自定义API         [编辑]   │ │
│ │ URL: https://my-api.com/v1          │ │
│ │ API密钥: ••••••••••• [设置] [测试]  │ │
│ │                                      │ │
│ │ 模型列表:                 [+ 添加模型]│ │
│ │ • my-model-v1 (文本)       [编辑] [×]│ │
│ │                                      │ │
│ │             [删除服务商]             │ │
│ └──────────────────────────────────────┘ │
└──────────────────────────────────────────┘
```

#### 7.1.3 添加/编辑服务商对话框

```plaintext
┌─ 添加AI服务商 ───────────────────────────┐
│                                          │
│ 服务商名称:                              │
│ ┌──────────────────────────────────────┐ │
│ │ 我的OpenAI兼容API                    │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ 服务商类型:                              │
│ ┌──────────────────────────────────────┐ │
│ │ [自定义 ▼]                           │ │
│ └──────────────────────────────────────┘ │
│ (选项: OpenAI, Gemini, 豆包, Kimi, 自定义)│
│                                          │
│ API基础URL:                              │
│ ┌──────────────────────────────────────┐ │
│ │ https://api.example.com/v1           │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ API密钥:                                 │
│ ┌──────────────────────────────────────┐ │
│ │ sk-xxxxxxxxxxxxxxxxxxxxxx            │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ ☑ 启用此服务商                           │
│                                          │
│            [取消]  [测试连接]  [保存]     │
└──────────────────────────────────────────┘
```

#### 7.1.4 添加/编辑模型对话框

```plaintext
┌─ 添加模型 ───────────────────────────────┐
│                                          │
│ 模型ID (用于API调用):                    │
│ ┌──────────────────────────────────────┐ │
│ │ gpt-4-turbo-2024-04-09               │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ 显示名称:                                │
│ ┌──────────────────────────────────────┐ │
│ │ GPT-4 Turbo (最新版)                 │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ 模型类型:                                │
│ ┌──────────────────────────────────────┐ │
│ │ [文本生成 ▼]                         │ │
│ └──────────────────────────────────────┘ │
│ (选项: 文本生成, 图片生成, 图片识别)     │
│                                          │
│ 上下文长度:                              │
│ ┌──────────────────────────────────────┐ │
│ │ 128000                               │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ 最大输出Token:                           │
│ ┌──────────────────────────────────────┐ │
│ │ 4096                                 │ │
│ └──────────────────────────────────────┘ │
│                                          │
│ ☑ 支持流式输出                           │
│ ☐ 支持图片输入                           │
│                                          │
│ 模型描述 (可选):                         │
│ ┌──────────────────────────────────────┐ │
│ │ OpenAI最强文本生成模型               │ │
│ └──────────────────────────────────────┘ │
│                                          │
│              [取消]  [保存]              │
└──────────────────────────────────────────┘
```

#### 7.1.5 模型分配配置界面

```plaintext
┌─ 模型分配 ───────────────────────────────┐
│                                          │
│ 为不同使用场景分配默认模型               │
│                                          │
│ 文本生成（续写、改写等）:                │
│ ┌──────────────────────────────────────┐ │
│ │ 服务商: [豆包 ▼]                     │ │
│ │ 模型:   [doubao-pro-32k ▼]          │ │
│ └──────────────────────────────────────┘ │
│ 上下文长度: 32000 tokens                 │
│ 最大输出: 4000 tokens                    │
│                                          │
│ 文生图（图片生成）:                      │
│ ┌──────────────────────────────────────┐ │
│ │ 服务商: [OpenAI ▼]                   │ │
│ │ 模型:   [dall-e-3 ▼]                │ │
│ └──────────────────────────────────────┘ │
│ 分辨率: 1024x1024                        │
│ 质量: 标准                               │
│                                          │
│ 图片识别（OCR、公式识别等）:             │
│ ┌──────────────────────────────────────┐ │
│ │ 服务商: [豆包 ▼]                     │ │
│ │ 模型:   [doubao-vision ▼]           │ │
│ └──────────────────────────────────────┘ │
│ 上下文长度: 8000 tokens                  │
│ 最大输出: 2000 tokens                    │
│                                          │
│ 💡 提示: 在对话框中可以临时切换模型      │
│                                          │
│                  [保存配置]              │
└──────────────────────────────────────────┘
```

### 7.2 配置管理实现

#### 7.2.1 服务商管理类

```typescript
class ProviderManager {
  private settings: FlowAIPluginSettings;
  
  // 添加自定义服务商
  async addProvider(config: Partial<providerconfig>): Promise<providerconfig> {
    const newProvider: ProviderConfig = {
      id: this.generateId(),
      name: config.name || '新服务商',
      type: config.type || 'custom',
      apiKey: config.apiKey || '',
      baseUrl: config.baseUrl || '',
      models: config.models || [],
      enabled: config.enabled ?? true,
      isCustom: true,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    
    this.settings.providers.push(newProvider);
    await this.saveSettings();
    
    return newProvider;
  }
  
  // 编辑服务商
  async updateProvider(
    providerId: string, 
    updates: Partial<providerconfig>
  ): Promise<void> {
    const provider = this.getProviderById(providerId);
    if (!provider) {
      throw new Error('服务商不存在');
    }
    
    Object.assign(provider, updates, { updatedAt: Date.now() });
    await this.saveSettings();
  }
  
  // 删除服务商
  async deleteProvider(providerId: string): Promise<void> {
    const index = this.settings.providers.findIndex(p => p.id === providerId);
    if (index === -1) {
      throw new Error('服务商不存在');
    }
    
    // 检查是否有模型分配使用此服务商
    if (this.isProviderInUse(providerId)) {
      throw new Error('此服务商正在被使用，请先更改模型分配');
    }
    
    this.settings.providers.splice(index, 1);
    await this.saveSettings();
  }
  
  // 测试服务商连接
  async testProvider(providerId: string): Promise<{
    success: boolean;
    message: string;
  }> {
    const provider = this.getProviderById(providerId);
    if (!provider) {
      return { success: false, message: '服务商不存在' };
    }
    
    try {
      const adapter = this.createAdapter(provider);
      const models = await adapter.getModels();
      return {
        success: true,
        message: `连接成功，发现 ${models.length} 个可用模型`
      };
    } catch (error) {
      return {
        success: false,
        message: `连接失败: ${error.message}`
      };
    }
  }
  
  // 添加模型到服务商
  async addModel(
    providerId: string, 
    modelConfig: ModelConfig
  ): Promise<void> {
    const provider = this.getProviderById(providerId);
    if (!provider) {
      throw new Error('服务商不存在');
    }
    
    provider.models.push(modelConfig);
    provider.updatedAt = Date.now();
    await this.saveSettings();
  }
  
  // 更新模型配置
  async updateModel(
    providerId: string,
    modelId: string,
    updates: Partial<modelconfig>
  ): Promise<void> {
    const provider = this.getProviderById(providerId);
    if (!provider) {
      throw new Error('服务商不存在');
    }
    
    const model = provider.models.find(m => m.id === modelId);
    if (!model) {
      throw new Error('模型不存在');
    }
    
    Object.assign(model, updates);
    provider.updatedAt = Date.now();
    await this.saveSettings();
  }
  
  // 删除模型
  async deleteModel(providerId: string, modelId: string): Promise<void> {
    const provider = this.getProviderById(providerId);
    if (!provider) {
      throw new Error('服务商不存在');
    }
    
    // 检查是否正在使用
    if (this.isModelInUse(providerId, modelId)) {
      throw new Error('此模型正在被使用，请先更改模型分配');
    }
    
    const index = provider.models.findIndex(m => m.id === modelId);
    if (index === -1) {
      throw new Error('模型不存在');
    }
    
    provider.models.splice(index, 1);
    provider.updatedAt = Date.now();
    await this.saveSettings();
  }
  
  // 获取指定类型的可用模型
  getAvailableModels(type: 'text' | 'image' | 'vision'): Array<{
    provider: ProviderConfig;
    model: ModelConfig;
  }> {
    const results = [];
    
    for (const provider of this.settings.providers) {
      if (!provider.enabled) continue;
      
      for (const model of provider.models) {
        if (model.type === type) {
          results.push({ provider, model });
        }
      }
    }
    
    return results;
  }
  
  // 检查服务商是否被使用
  private isProviderInUse(providerId: string): boolean {
    const assignment = this.settings.modelAssignment;
    return assignment.text.providerId === providerId ||
           assignment.image.providerId === providerId ||
           assignment.vision.providerId === providerId;
  }
  
  // 检查模型是否被使用
  private isModelInUse(providerId: string, modelId: string): boolean {
    const assignment = this.settings.modelAssignment;
    return (assignment.text.providerId === providerId && 
            assignment.text.modelId === modelId) ||
           (assignment.image.providerId === providerId && 
            assignment.image.modelId === modelId) ||
           (assignment.vision.providerId === providerId && 
            assignment.vision.modelId === modelId);
  }
  
  private generateId(): string {
    return `provider_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  private getProviderById(id: string): ProviderConfig | undefined {
    return this.settings.providers.find(p => p.id === id);
  }
}
</void></void></modelconfig></void></void></void></providerconfig></providerconfig></providerconfig>
```

#### 7.2.2 模型分配管理类

```typescript
class ModelAssignmentManager {
  private settings: FlowAIPluginSettings;
  
  // 设置文本生成模型
  async setTextModel(providerId: string, modelId: string): Promise<void> {
    this.validateModelAssignment(providerId, modelId, 'text');
    
    this.settings.modelAssignment.text = {
      providerId,
      modelId
    };
    
    await this.saveSettings();
  }
  
  // 设置文生图模型
  async setImageModel(providerId: string, modelId: string): Promise<void> {
    this.validateModelAssignment(providerId, modelId, 'image');
    
    this.settings.modelAssignment.image = {
      providerId,
      modelId
    };
    
    await this.saveSettings();
  }
  
  // 设置图片识别模型
  async setVisionModel(providerId: string, modelId: string): Promise<void> {
    this.validateModelAssignment(providerId, modelId, 'vision');
    
    this.settings.modelAssignment.vision = {
      providerId,
      modelId
    };
    
    await this.saveSettings();
  }
  
  // 获取当前分配的模型
  getAssignedModel(type: 'text' | 'image' | 'vision'): {
    provider: ProviderConfig;
    model: ModelConfig;
  } | null {
    const assignment = this.settings.modelAssignment[type];
    const provider = this.settings.providers.find(
      p => p.id === assignment.providerId
    );
    
    if (!provider || !provider.enabled) {
      return null;
    }
    
    const model = provider.models.find(m => m.id === assignment.modelId);
    
    if (!model) {
      return null;
    }
    
    return { provider, model };
  }
  
  // 验证模型分配是否有效
  private validateModelAssignment(
    providerId: string,
    modelId: string,
    expectedType: 'text' | 'image' | 'vision'
  ): void {
    const provider = this.settings.providers.find(p => p.id === providerId);
    
    if (!provider) {
      throw new Error('服务商不存在');
    }
    
    if (!provider.enabled) {
      throw new Error('服务商未启用');
    }
    
    const model = provider.models.find(m => m.id === modelId);
    
    if (!model) {
      throw new Error('模型不存在');
    }
    
    if (model.type !== expectedType) {
      throw new Error(`模型类型不匹配，期望 ${expectedType}，实际 ${model.type}`);
    }
  }
}
</void></void></void>
```

## 八、性能与优化

## 九、安全与隐私设计

### 9.1 数据安全

#### 9.1.1 API 密钥管理

```typescript
class SecureStorage {
  // 使用Electron的safeStorage加密存储
  async storeApiKey(provider: string, key: string): Promise<void> {
    if (Platform.isDesktop) {
      const encrypted = await safeStorage.encryptString(key);
      await this.plugin.saveData({
        ...this.settings,
        providers: this.settings.providers.map(p => 
          p.id === provider ? { ...p, apiKey: encrypted.toString('base64') } : p
        ),
      });
    }
  }
  
  async getApiKey(provider: string): Promise<string |="" null=""> {
    const encrypted = this.getEncryptedKey(provider);
    if (!encrypted) return null;
    
    if (Platform.isDesktop && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
    }
    return encrypted; // 移动端回退到明文
  }
}
</string></void>
```

## 十、测试策略

## 十一、部署与分发

## 十二、后续扩展规划

### 12.1 短期功能 (v1.1-v1.3)

- **语音输入**：集成 Web Speech API

- **PDF 分析**：上传 PDF 并提取内容

- **多语言 UI**：支持10+语言界面

- **主题市场**：用户可分享的提示词模板库

### 12.2 中期功能 (v2.0)

- **协作模式**：多人实时 AI 辅助写作

- **知识库集成**：连接外部知识库 API

- **工作流自动化**：基于 AI 的笔记自动化处理

- **插件 API**：第三方插件可扩展 FlowAI 功能

### 12.3 长期愿景 (v3.0+)

- **边缘 AI 模型**：浏览器内置轻量级模型支持

- **生物识别**：声纹/指纹解锁敏感 AI 功能

- **AR 集成**：增强现实笔记可视化

- **区块链存证**：AI 生成内容的数字签名

---

**文档版本**：v1.1**最后更新**：2025-11-17**状态**：开发指南完善版**主要更新**：

1. 明确对话框输入区域使用 textarea 实现

2. 详细说明自定义 AI 服务商配置功能

3. 完善模型分配设置界面和逻辑

4. 增加开发指南与常见问题解决方案