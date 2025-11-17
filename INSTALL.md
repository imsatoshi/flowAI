# FlowAI 插件安装指南

## 🚀 快速安装

插件已经构建完成！按照以下步骤安装：

### 1. 准备文件
构建生成了以下文件：
- `main.js` - 插件主文件 (79KB)
- `manifest.json` - 插件配置
- `styles.css` - 样式文件

### 2. 安装到Obsidian

#### 方法1：手动安装
1. 找到你的Obsidian仓库文件夹
2. 进入 `.obsidian/plugins/` 目录
3. 创建 `flowai-plugin` 文件夹
4. 复制三个文件到该文件夹：
   ```bash
   cp main.js manifest.json styles.css /path/to/your/vault/.obsidian/plugins/flowai-plugin/
   ```

#### 方法2：使用命令行（Windows）
```cmd
# 替换为你的实际路径
set VAULT_PATH=C:\Users\你的用户名\Documents\Obsidian\你的仓库名
mkdir "%VAULT_PATH%\.obsidian\plugins\flowai-plugin"
copy main.js "%VAULT_PATH%\.obsidian\plugins\flowai-plugin\"
copy manifest.json "%VAULT_PATH%\.obsidian\plugins\flowai-plugin\"
copy styles.css "%VAULT_PATH%\.obsidian\plugins\flowai-plugin\"
```

#### 方法3：使用命令行（Mac/Linux）
```bash
# 替换为你的实际路径
VAULT_PATH="$HOME/Documents/Obsidian/你的仓库名"
mkdir -p "$VAULT_PATH/.obsidian/plugins/flowai-plugin"
cp main.js manifest.json styles.css "$VAULT_PATH/.obsidian/plugins/flowai-plugin/"
```

### 3. 启用插件

1. 打开Obsidian
2. 进入 `设置` → `社区插件`
3. 确保社区插件已启用
4. 在已安装插件列表中找到 `FlowAI`
5. 点击启用

### 4. 配置插件

1. 进入 `设置` → `FlowAI`
2. 添加AI提供商：
   - **OpenAI**: 输入你的API密钥
   - **豆包**: 输入火山引擎的API密钥
   - **Kimi**: 输入Moonshot的API密钥
3. 测试连接确保配置正确
4. 分配模型用途（文本生成、图像生成、图像识别）

## 🎯 使用方法

### 基本功能

#### 文本续写
```
输入 @ 然后输入提示词
例如：今天天气真@，继续描述天气
```

#### 文本改写
```
1. 选中要改写的文本
2. 输入 #
3. 输入改写指令："翻译成英文"、"润色这段文字"、"简化表达"
```

#### 图像生成
```
@生成图片：一只可爱的猫咪在樱花树下睡觉
```

#### 图像识别
```
1. 粘贴图片到笔记
2. 输入 @分析这张图片
```

### 高级功能

#### 上下文增强
```
@[[相关笔记名]] 总结这些笔记的内容
```

#### 文件夹上下文
在对话框中点击 📁 按钮选择整个文件夹作为知识库

## 🔧 故障排除

### 插件无法加载
- 确认文件已正确复制到插件目录
- 检查Obsidian版本是否 ≥ 0.15.0
- 查看控制台错误信息（Ctrl+Shift+I）

### API连接失败
- 验证API密钥是否正确
- 检查网络连接
- 在设置中点击"测试连接"按钮

### 符号检测不工作
- 确认在设置中启用了符号检测
- 检查是否有其他插件冲突
- 尝试重启Obsidian

## 📁 文件结构

构建生成的文件：
```
flowai-obsidian/
├── main.js          # 插件主程序 (79KB)
├── manifest.json    # 插件配置信息
├── styles.css       # UI样式文件
├── package.json     # 项目信息
├── README.md        # 项目文档
└── INSTALL.md       # 安装指南
```

## 🎉 开始使用

安装完成后，你就可以：
- 使用 `@` 进行智能文本续写
- 使用 `#` 进行文本改写和优化
- 生成和识别图像
- 利用笔记上下文增强AI理解

享受AI增强的笔记体验吧！✨

## 🆘 需要帮助？

- 查看 [README.md](README.md) 获取详细文档
- 查看 [CONTRIBUTING.md](CONTRIBUTING.md) 了解如何贡献
- 提交Issue到GitHub仓库
- 加入Obsidian社区讨论

---

**FlowAI** - 让AI成为你最强大的笔记助手！🚀