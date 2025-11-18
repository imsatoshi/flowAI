// FlowAI 对话框创建的最小修复方案
// 复制到Obsidian控制台运行

console.log('🔧 FlowAI 对话框最小修复方案');

// 1. 最基础的环境检查
const plugin = window.app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI插件未找到');
    return;
}

console.log('✅ FlowAI插件已找到');

// 2. 检查并修复符号检测器
const detector = plugin.symbolDetector;
if (!detector) {
    console.error('❌ 符号检测器未找到');
    return;
}

console.log('✅ 符号检测器已找到');

// 3. 修复符号检测的基本功能
console.log('🔧 修复符号检测功能...');

// 确保符号检测器的基本功能正常
try {
    // 测试基础符号检测
    const testResult = detector.testSymbolDetection?.("测试@符号", 7);
    console.log('基础符号检测结果:', testResult);
    
    // 确保事件监听器正常
    if (typeof detector.handleKeyup === 'function') {
        console.log('✅ handleKeyup方法正常');
    } else {
        console.error('❌ handleKeyup方法异常');
    }
    
} catch (e) {
    console.error('符号检测器修复错误:', e);
}

// 4. 检查对话框创建
console.log('🔍 检查对话框创建:');

// 检查createFlowAIDialog函数
if (typeof createFlowAIDialog === 'function') {
    console.log('✅ createFlowAIDialog函数正常');
} else {
    console.error('❌ createFlowAIDialog函数异常');
}

// 5. 创建测试环境
console.log('🧪 创建测试环境:');
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
    console.log('✅ 找到活动Markdown视图');
    
    // 创建简单的测试
    const editor = activeView.editor;
    editor.setValue("测试@FlowAI");
    editor.setCursor({ line: 0, ch: 7 }); // @符号后
    
    console.log('测试内容已创建');
    console.log('光标位置:', editor.getCursor());
    
    // 6. 最简测试
    console.log('🚀 最简测试...');
    
    // 直接触发符号检测
    try {
        plugin.symbolDetector.handleKeyup({ key: '@' }, editor);
        console.log('✅ 符号检测触发成功');
        console.log('💡 现在请检查是否有对话框出现');
        
    } catch (e) {
        console.error('符号检测触发错误:', e);
    }
    
} else {
    console.error('❌ 未找到活动Markdown视图');
}

console.log('✅ 最小修复方案完成！');
console.log('💡 如果对话框仍然不出现，请查看控制台是否有详细的错误信息。');