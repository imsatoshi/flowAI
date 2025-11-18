// 专门检查对话框创建具体问题的调试脚本
// 复制到Obsidian控制台运行

console.log('🔍 === FlowAI 对话框创建具体调试 ===');

// 1. 插件基础检查
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI插件未找到');
    return;
}

console.log('✅ FlowAI插件已找到');

// 2. 检查具体的对话框创建函数
console.log('\n🔍 检查对话框创建函数:');

// 检查createFlowAIDialog函数
if (typeof plugin.constructor.prototype.createFlowAIDialog === 'function') {
    console.log('✅ createFlowAIDialog 函数存在');
} else {
    console.log('❌ createFlowAIDialog 函数不存在');
}

// 检查createEnhancedFlowAIDialog函数（如果存在）
if (typeof window.createEnhancedFlowAIDialog === 'function') {
    console.log('✅ createEnhancedFlowAIDialog 函数存在（全局）');
} else if (typeof plugin.constructor.prototype.createEnhancedFlowAIDialog === 'function') {
    console.log('✅ createEnhancedFlowAIDialog 函数存在（原型）');
} else {
    console.log('❌ createEnhancedFlowAIDialog 函数不存在');
}

// 3. 检查符号检测器的具体实现
console.log('\n🔍 检查符号检测器实现:');
const detector = plugin.symbolDetector;
if (detector) {
    console.log('检测器存在');
    console.log('检测器类型:', typeof detector);
    console.log('检测器构造函数:', detector.constructor?.name || '未知');
    
    // 检查具体的方法
    console.log('checkForSymbol方法:', typeof detector.checkForSymbol);
    console.log('handleKeyup方法:', typeof detector.handleKeyup);
    console.log('isEnabled方法:', typeof detector.isEnabled);
    console.log('getDebounceDelay方法:', typeof detector.getDebounceDelay);
}

// 4. 检查事件系统
console.log('\n🔍 检查事件系统:');
const eventBus = plugin?.eventBus || window.eventBus;
if (eventBus) {
    console.log('事件总线存在');
    console.log('事件总线类型:', typeof eventBus);
} else {
    console.log('❌ 事件总线不存在');
}

// 5. 测试具体的创建流程
console.log('\n🧪 测试具体的创建流程:');

// 创建测试环境
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
    console.log('✅ 找到活动Markdown视图');
    const editor = activeView.editor;
    
    // 创建简单的测试内容
    editor.setValue("测试@符号检测");
    editor.setCursor({ line: 0, ch: 7 }); // 定位到@后
    
    console.log('测试内容已创建');
    console.log('光标位置:', editor.getCursor());
    
    // 测试符号检测的每个步骤
    console.log('\n步骤1: 基础符号检测测试');
    try {
        const result = plugin.symbolDetector.testSymbolDetection?.("测试@符号", 7);
        console.log('基础符号检测结果:', result);
    } catch (e) {
        console.error('基础符号检测错误:', e);
    }
    
    console.log('\n步骤2: 实际符号检测调用');
    try {
        plugin.symbolDetector.handleKeyup({ key: '@' }, editor);
        console.log('✅ 符号检测调用成功');
    } catch (e) {
        console.error('符号检测调用错误:', e);
    }
    
} else {
    console.error('❌ 未找到活动Markdown视图');
}

// 6. 检查是否有错误信息
console.log('\n📋 错误信息检查:');
// 这里可以添加更多的错误检查逻辑

console.log('\n✅ 具体调试完成！');
console.log('💡 根据以上检查结果，可以进一步定位问题所在。');