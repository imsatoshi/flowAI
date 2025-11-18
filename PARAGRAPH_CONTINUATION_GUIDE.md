# FlowAI 段落续写功能指南

## 🎯 功能概述

FlowAI 现在支持**智能段落续写**功能！当你使用 `@` 符号时，AI 会自动：

1. **识别当前段落** - 自动检测你所在的段落边界
2. **提取段落上下文** - 将当前段落内容作为上下文
3. **在段落末尾续写** - 在当前段落后面自然续写，而不是在 `@` 符号处插入

## ✨ 如何使用

### 基本用法

1. **在段落中输入 `@`**
2. **输入续写提示词**（例如："继续这个故事"、"详细说明这个观点"）
3. **按 Enter 或点击提交**
4. **AI 会在当前段落末尾自然续写**

### 示例

假设你有这样的段落：
```
人工智能正在快速发展，新的突破不断涌现。最近的研究表明，AI 在多个领域都取得了显著进展。@继续这个故事
```

结果将是：
```
人工智能正在快速发展，新的突破不断涌现。最近的研究表明，AI 在多个领域都取得了显著进展。特别是自然语言处理领域，大型语言模型的能力不断提升，能够理解和生成越来越复杂的文本。这些进展不仅推动了技术发展，也为各行各业带来了新的机遇和挑战。
```

## 🔧 技术实现

### 段落检测

系统会自动检测段落边界：
- **段落开始**：遇到空行或文件开头
- **段落结束**：遇到空行或文件结尾
- **当前位置**：光标所在位置

### 上下文提取

提取当前段落的完整内容作为 AI 的上下文，包括：
- 段落的所有文本
- 段落的格式和结构
- 段落的语境和风格

### 智能插入

AI 生成的内容会：
- 在当前段落末尾插入
- 保持格式一致性
- 自然过渡到新内容

## ⚙️ 配置选项

### 启用/禁用功能

在设置中可以配置：
- `enableParagraphContinuation`: 是否启用段落续写（默认：true）
- `paragraphContextWindow`: 段落上下文窗口大小（默认：1000字符）

### 高级配置

```typescript
// 在设置中
behavior: {
  // ...其他配置
  enableParagraphContinuation: true,  // 启用段落续写
  paragraphContextWindow: 1000,       // 段落上下文窗口
}
```

## 🧪 调试和故障排除

### 常见问题

1. **段落检测不准确**
   - 确保段落之间有适当的空行
   - 检查是否有特殊格式干扰

2. **续写位置不正确**
   - 验证光标位置是否在段落内
   - 检查段落格式是否规范

3. **上下文提取失败**
   - 确认段落内容不为空
   - 检查是否有异常字符

### 调试信息

在控制台中可以看到详细的调试信息：
```javascript
// 启用详细日志
localStorage.setItem('flowai-debug', 'true');
```

## 📊 性能考虑

- **段落检测**：高效的边界检测算法
- **上下文提取**：优化的文本处理
- **流式处理**：实时响应，不影响编辑体验

## 🚀 高级用法

### 结合上下文功能

可以同时使用：
- **笔记上下文**：`@[[Note Name]]` 包含特定笔记
- **文件夹上下文**：包含整个文件夹作为知识库
- **段落上下文**：自动包含当前段落

### 不同模式的应用

- **续写模式**（`@`）：最适合段落续写
- **改写模式**（`#`）：适合文本修改和重写

## 🎯 最佳实践

1. **自然过渡**：让续写内容自然承接原文
2. **保持风格**：续写风格与原文一致
3. **适当长度**：根据需要调整提示词
4. **多次尝试**：不满意可以重新生成

## 🔍 技术实现细节

### 核心逻辑

```typescript
// 段落边界检测
const paragraphBounds = this.findCurrentParagraph(editor, cursor);

// 上下文构建
const paragraphContext = this.buildCurrentParagraphContext(editor, cursor, windowSize);

// 智能插入
await this.insertContentAtParagraphEnd(editor, content, paragraphEnd);
```

### 增强的上下文管理

```typescript
const enhancedRequest = await enhancedContextManager.buildEnhancedRequest({
  includeCurrentParagraph: true,
  paragraphContextWindow: 1000,
  // ...其他参数
});
```

## 📚 相关文档

- [MODAL_SYSTEM.md](MODAL_SYSTEM.md) - 模态框系统技术文档
- [DEVELOPMENT.md](DEVELOPMENT.md) - 开发者指南
- [README.md](README.md) - 项目主文档

---

**享受智能段落续写带来的流畅写作体验！** 🚀