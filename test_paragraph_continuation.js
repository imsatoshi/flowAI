// 测试段落续写功能的脚本
// 在Obsidian控制台中运行

console.log('🚀 === 测试段落续写功能 ===');

// 获取插件实例
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI插件未找到');
    process.exit(1);
}

console.log('✅ 插件已找到');

// 测试1：检查段落续写功能是否启用
console.log('\n📋 测试1：检查段落续写设置');
const paragraphContinuationEnabled = plugin.settings.behavior?.enableParagraphContinuation ?? false;
const paragraphContextWindow = plugin.settings.behavior?.paragraphContextWindow ?? 1000;

console.log('段落续写功能启用:', paragraphContinuationEnabled);
console.log('段落上下文窗口:', paragraphContextWindow);

if (!paragraphContinuationEnabled) {
    console.warn('⚠️ 段落续写功能未启用，请在设置中启用');
}

// 测试2：创建测试内容
console.log('\n🧪 测试2：创建测试内容');

// 获取当前编辑器
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (!activeView) {
    console.error('❌ 没有找到活动的Markdown视图');
    process.exit(1);
}

const editor = activeView.editor;

// 创建测试段落
const testContent = `人工智能正在改变我们的世界。这项技术正在各个领域取得突破性的进展。

机器学习算法变得越来越复杂，能够处理以前无法想象的任务。深度学习网络在图像识别、自然语言处理等领域表现出色。

未来，我们可以期待AI在更多领域发挥作用。`;

// 清空当前内容并插入测试内容
editor.setValue(testContent);

// 将光标定位到第三个段落
const lines = testContent.split('\n');
const targetLine = lines.findIndex(line => line.includes("未来，我们可以期待AI在更多领域发挥作用。"));

if (targetLine !== -1) {
    editor.setCursor({ line: targetLine, ch: lines[targetLine].length });
    console.log('✅ 测试内容已创建，光标已定位到目标段落');
} else {
    console.error('❌ 无法找到目标段落');
    process.exit(1);
}

// 测试3：触发段落续写
console.log('\n🎯 测试3：触发段落续写');

// 在当前位置添加 @ 符号
const cursor = editor.getCursor();
editor.replaceRange(' @继续这个故事', cursor);

console.log('✅ 已添加 @ 符号和提示词');

// 测试4：模拟符号检测
console.log('\n🔍 测试4：模拟符号检测');

// 覆盖符号检测方法以添加调试信息
const originalCheckForSymbol = plugin.symbolDetector.checkForSymbol.bind(plugin.symbolDetector);
plugin.symbolDetector.checkForSymbol = function(editor) {
    console.log('🎯 符号检测被触发');
    const cursor = editor.getCursor();
    const line = editor.getLine(cursor.line);
    console.log('当前行内容:', line);
    console.log('光标位置:', cursor);
    
    const result = originalCheckForSymbol(editor);
    console.log('符号检测结果:', result ? '检测到符号' : '未检测到符号');
    
    return result;
};

// 触发符号检测
plugin.symbolDetector.handleKeyup({ key: '@' }, editor);

// 测试5：检查对话框创建
setTimeout(() => {
    console.log('\n📦 测试5：检查对话框创建');
    
    // 检查是否有模态框元素
    const modals = document.querySelectorAll('.flowai-dialog, .modal-container');
    console.log('找到的模态框元素数量:', modals.length);
    
    if (modals.length > 0) {
        console.log('✅ 对话框已成功创建');
        
        // 测试6：检查增强功能
        console.log('\n⚡ 测试6：检查增强功能');
        
        // 检查是否有输入框
        const input = document.querySelector('.flowai-textarea');
        if (input) {
            console.log('✅ 找到输入框');
            console.log('输入框内容:', input.value);
            console.log('输入框占位符:', input.placeholder);
        } else {
            console.log('❌ 未找到输入框');
        }
        
        // 测试7：模拟提交
        console.log('\n🚀 测试7：模拟提交');
        
        if (input && input.value.includes('继续这个故事')) {
            console.log('✅ 输入框内容正确');
            
            // 模拟提交（可选）
            setTimeout(() => {
                console.log('📝 可以手动测试提交功能');
                console.log('💡 在输入框中按 Ctrl+Enter 或点击提交按钮');
                console.log('🔍 观察内容是否在段落末尾正确插入');
            }, 2000);
        }
        
    } else {
        console.log('❌ 对话框未创建');
        console.log('💡 检查控制台是否有错误信息');
    }
    
}, 1000);

// 测试8：检查段落边界检测
setTimeout(() => {
    console.log('\n📏 测试8：检查段落边界检测');
    
    // 检查当前段落的边界
    const paragraphInfo = plugin.findCurrentParagraph?.(editor, editor.getCursor());
    if (paragraphInfo) {
        console.log('段落边界信息:');
        console.log('  开始行:', paragraphInfo.startLine);
        console.log('  结束行:', paragraphInfo.endLine);
        console.log('  结束位置:', paragraphInfo.endPosition);
    } else {
        console.log('❌ 无法获取段落边界信息');
    }
    
}, 2000);

console.log('\n✅ 测试脚本执行完成！');
console.log('💡 请手动完成测试：');
console.log('   1. 在输入框中按 Ctrl+Enter 提交');
console.log('   2. 观察内容是否在段落末尾正确插入');
console.log('   3. 检查续写内容是否与原文风格一致');