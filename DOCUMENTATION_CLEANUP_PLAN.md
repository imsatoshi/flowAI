# FlowAI 文档清理执行计划

## ✅ 执行步骤

### 第一步：保留核心文档（4个）
```bash
# 这些保留在根目录
README.md                    # 项目主文档 ✅
CONTRIBUTING.md              # 贡献指南 ✅  
INSTALL.md                   # 安装说明 ✅
AGENTS.md                    # AI助手参考 ✅
```

### 第二步：创建新的综合文档（3个）
```bash
# 创建新的综合文档
MODAL_SYSTEM.md              # 模态框系统技术文档 ✅
DEVELOPMENT.md               # 开发者指南 ✅  
```

### 第三步：归档历史文档（移动到docs/history/）
```bash
# 过程性文档归档
CLEANUP_SUMMARY.md           → docs/history/CLEANUP.md
FIX_SUMMARY.md               → docs/history/DEVELOPMENT.md
FINAL_SUMMARY.md             → docs/history/FINAL.md
```

### 第四步：删除冗余文档（删除）
```bash
# 删除重复的修复总结文档
DIALOG_FIX_SUMMARY.md        # 删除（内容已合并到MODAL_SYSTEM.md）
MODAL_FIX_COMPLETE.md        # 删除（内容已合并到MODAL_SYSTEM.md）  
FLOWAI_MODAL_FIX_SUMMARY.md  # 删除（内容已合并到MODAL_SYSTEM.md）
FINAL_MODAL_FIX_SUMMARY.md   # 删除（内容已合并到MODAL_SYSTEM.md）
fix_modal_positioning.md     # 删除（内容已合并到MODAL_SYSTEM.md）
TEXT_SCRAMBLING_FIX.md       # 删除（内容已合并到MODAL_SYSTEM.md）
SYMBOL_DETECTION_DEBUG.md    # 删除（内容已合并到DEVELOPMENT.md）
SYMBOL_DETECTION_TROUBLESHOOTING.md # 删除（内容已合并到DEVELOPMENT.md）
```

### 第五步：重命名中文文档
```bash
# 重命名中文设计文档
FlowAI插件设计文档V1.1.md    → DESIGN.md
```

## 📋 具体执行

### 1. 创建归档文档
```bash
# 移动过程文档到历史归档
git mv CLEANUP_SUMMARY.md docs/history/CLEANUP.md
git mv FIX_SUMMARY.md docs/history/DEVELOPMENT.md  
git mv FINAL_SUMMARY.md docs/history/FINAL.md
```

### 2. 删除冗余文档
git rm DIALOG_FIX_SUMMARY.md
```

### 3. 重命名文档
git mv FlowAI插件设计文档V1.1.md DESIGN.md
```

### 4. 更新README.md
# 在README.md中更新文档引用
```

## 🎯 最终文档结构

```
/Users/zhangjiawei/Documents/flowAI/
├── README.md                    # 项目主文档
├── CONTRIBUTING.md              # 贡献指南
├── INSTALL.md                   # 安装说明
├── DESIGN.md                    # 设计文档（重命名后）
├── AGENTS.md                    # AI助手参考
├── MODAL_SYSTEM.md              # 模态框系统技术文档
├── DEVELOPMENT.md               # 开发者指南
├── docs/
│   └── history/
│       ├── CLEANUP.md           # 代码清理历史
│       ├── DEVELOPMENT.md       # 开发过程历史
│       └── FINAL.md             # 最终总结历史
├── src/                         # 源代码
├── package.json                 # 项目配置
└── ...                          # 其他项目文件
```

## ✅ 验证清单

- [ ] 核心文档保留完整
- [ ] 新综合文档创建完成
- [ ] 冗余文档已删除
- [ ] 历史文档已归档
- [ ] 中文文档已重命名
- [ ] README.md已更新文档引用
- [ ] 所有文档内容准确无误

## 🚀 执行后的好处

1. **更清晰的文档结构** - 一目了然知道该看什么文档
2. **更容易维护** - 不会有多份重复文档需要同步更新
3. **更专业的外观** - 符合开源项目的标准文档结构
4. **更好的用户体验** - 用户能快速找到需要的信息

## 📝 注意事项

1. 在删除文档前，确保重要内容已合并到新文档中
2. 更新所有内部文档链接
3. 保持文档内容的技术准确性
4. 确保中文内容在英文文档中有对应说明

准备好了吗？让我们开始执行这个文档清理计划！🎉