# FlowAI Configuration Debug Guide

## 🚨 问题诊断

用户报告："我明明配置了kimi。默认的是doubao，但是我没有配置。"

从日志分析发现：
- 系统只检测到一个启用的提供商（豆包）
- 但用户声称配置了Kimi
- 这表明配置可能未正确保存或加载

## 🔍 实时诊断步骤

### 步骤1：检查当前配置状态

请在 Obsidian 控制台中运行以下代码：

```javascript
// 检查当前加载的提供商配置
const plugin = app.plugins.plugins['flowai-plugin'];
if (plugin) {
    const settings = plugin.settings;
    console.log('=== FlowAI 当前配置 ===');
    console.log('总提供商数量:', settings.providers.length);
    console.log('启用的提供商:', settings.providers.filter(p => p.enabled).length);
    console.log('所有提供商:');
    settings.providers.forEach((p, i) => {
        console.log(`${i + 1}. ID: ${p.id}, 名称: ${p.name}, 类型: ${p.type}, 启用: ${p.enabled}, 自定义: ${p.isCustom}`);
    });
} else {
    console.log('FlowAI 插件未找到');
}
```

### 步骤2：检查保存的数据

```javascript
// 检查 Obsidian 中保存的原始数据
const plugin = app.plugins.plugins['flowai-plugin'];
if (plugin) {
    plugin.loadData().then(data => {
        console.log('=== 保存的原始数据 ===');
        console.log('数据存在:', !!data);
        if (data && data.providers) {
            console.log('保存的提供商数量:', data.providers.length);
            data.providers.forEach((p, i) => {
                console.log(`${i + 1}. ID: ${p.id}, 名称: ${p.name}, 类型: ${p.type}, 启用: ${p.enabled}`);
            });
        }
    }).catch(err => console.error('加载数据失败:', err));
}
```

### 步骤3：测试添加Kimi提供商

如果确实没有Kimi提供商，请通过设置界面添加，然后立即检查：

```javascript
// 添加后检查（在设置界面添加Kimi后立即运行）
setTimeout(() => {
    const plugin = app.plugins.plugins['flowai-plugin'];
    if (plugin) {
        const settings = plugin.settings;
        console.log('=== 添加后的配置 ===');
        console.log('最新提供商数量:', settings.providers.length);
        const latestProvider = settings.providers[settings.providers.length - 1];
        if (latestProvider) {
            console.log('最新提供商:', {
                id: latestProvider.id,
                name: latestProvider.name,
                type: latestProvider.type,
                enabled: latestProvider.enabled
            });
        }
    }
}, 1000);
```

### 步骤4：验证保存过程

```javascript
// 测试保存功能
const plugin = app.plugins.plugins['flowai-plugin'];
if (plugin) {
    const currentSettings = plugin.settings;
    console.log('=== 测试保存 ===');

    // 尝试保存当前设置
    plugin.saveSettings().then(() => {
        console.log('保存成功');
        // 重新加载验证
        return plugin.loadData();
    }).then(data => {
        console.log('重新加载后的提供商数量:', data.providers?.length || 0);
    }).catch(err => {
        console.error('保存或加载失败:', err);
    });
}
```

## 🛠️ 常见问题和解决方案

### 问题1：Kimi提供商显示为禁用

**症状**：提供商存在但 `enabled: false`

**解决方案**：在设置界面启用提供商

### 问题2：提供商保存后消失

**症状**：添加提供商后，重启插件或Obsidian后消失

**可能原因**：
1. 保存过程中出现错误
2. 与其他插件冲突
3. Obsidian数据存储问题

**解决方案**：
1. 检查控制台错误日志
2. 禁用其他插件测试
3. 尝试重新安装FlowAI插件

### 问题3：提供商名称混淆

**症状**：用户看到"豆包"但期望看到"Kimi"

**可能情况**：
1. 用户添加了名为"豆包"的Kimi提供商
2. 用户修改了默认提供商的名称
3. 存在多个相同类型的提供商

**解决方案**：检查提供商的`type`字段，而不仅仅是`name`字段

## 📊 预期 vs 实际对比

### 用户期望
```
提供商列表：
1. Kimi (已启用)
```

### 系统实际显示
```
提供商列表：
1. 豆包 (已启用)  ← 只看到这一个
```

### 可能的真实情况
```
提供商列表：
1. 豆包 (已启用)
2. Kimi (已禁用)  ← 被禁用了
```

或

```
提供商列表：
1. 豆包 (已启用)
# Kimi 提供商不存在或未被保存
```

## 🔧 快速修复建议

### 方案1：检查并启用Kimi提供商

1. 打开 FlowAI 设置
2. 查看所有提供商列表
3. 如果看到Kimi提供商但被禁用，启用它
4. 保存设置

### 方案2：重新添加Kimi提供商

1. 打开 FlowAI 设置
2. 点击"添加提供商"
3. 选择"Kimi (Moonshot)"类型
4. 填写API密钥
5. 确保启用状态为开启
6. 保存

### 方案3：检查提供商类型

即使提供商名称不是"Kimi"，只要类型是"kimi"就应该能正常工作。

## 📝 给开发者的增强建议

1. **更好的日志记录**：记录每次配置变更
2. **配置验证**：保存前验证配置完整性
3. **用户提示**：配置问题时给出明确提示
4. **提供商识别**：同时显示名称和类型
5. **配置备份**：自动备份用户配置

---

**下一步**：请运行上述诊断代码，并将结果提供给我，这样我可以给出更精确的解决方案。