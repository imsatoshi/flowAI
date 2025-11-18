// 系统性的FlowAI对话框故障排查脚本
// 在Obsidian控制台中运行

console.log('🔍 === FlowAI 对话框故障排查 ===');

// 1. 基础检查
console.log('\n📋 步骤1：基础检查');
console.log('Obsidian版本:', window.app?.version);
console.log('当前时间:', new Date().toISOString());

// 2. 插件状态检查
console.log('\n🔌 步骤2：插件状态检查');
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI插件未找到');
    console.log('可用插件:', Object.keys(app.plugins.plugins));
    process.exit(1);
}

console.log('✅ FlowAI插件已找到');
console.log('插件实例:', plugin);
console.log('插件构造函数:', plugin.constructor.name);

// 3. 插件组件检查
console.log('\n🏗️ 步骤3：插件组件检查');
console.log('符号检测器:', !!plugin.symbolDetector);
console.log('上下文管理器:', !!plugin.contextManager);
console.log('提供商管理器:', !!plugin.providerManager);
console.log('流处理器:', !!plugin.streamProcessor);
console.log('设置:', !!plugin.settings);

// 4. 设置检查
console.log('\n⚙️ 步骤4：设置检查');
const settings = plugin.settings;
console.log('设置对象:', settings);
console.log('符号检测启用:', settings.behavior?.enableSymbolDetection);
console.log('段落续写启用:', settings.behavior?.enableParagraphContinuation);
console.log('提供商数量:', settings.providers?.length || 0);

// 5. 符号检测器详细检查
console.log('\n🎯 步骤5：符号检测器详细检查');
const detector = plugin.symbolDetector;
console.log('符号检测器实例:', detector);
console.log('符号检测启用:', detector?.isEnabled?.());
console.log('去抖延迟:', detector?.getDebounceDelay?.());

// 6. 事件监听器检查
console.log('\n📡 步骤6：事件监听器检查');
console.log('注册的事件数量:', plugin.registeredEvents?.length || 0);
console.log('注册的DOM事件数量:', plugin.registeredDomEvents?.length || 0);

// 7. 测试符号检测
console.log('\n🧪 步骤7：测试符号检测');
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
    console.log('✅ 找到活动Markdown视图');
    const editor = activeView.editor;
    
    // 创建测试内容
    const testContent = "这是一个测试段落。让我们测试@符号检测功能。";
    editor.setValue(testContent);
    
    // 将光标放在@符号后
    editor.setCursor({ line: 0, ch: testContent.indexOf('@') + 1 });
    
    console.log('测试内容:', testContent);
    console.log('光标位置:', editor.getCursor());
    
    // 覆盖符号检测方法以添加调试信息
    const originalCheckForSymbol = detector.checkForSymbol.bind(detector);
    detector.checkForSymbol = function(editor) {
        console.log('🎯 符号检测被调用');
        console.log('当前光标:', editor.getCursor());
        console.log('当前行:', editor.getLine(editor.getCursor().line));
        
        const result = originalCheckForSymbol(editor);
        console.log('检测结果:', result ? '✅ 检测到符号' : '❌ 未检测到符号');
        
        return result;
    };
    
    // 触发符号检测
    console.log('🚀 触发符号检测...');
    detector.handleKeyup({ key: '@' }, editor);
    
} else {
    console.error('❌ 未找到活动Markdown视图');
}

// 8. 事件总线检查
console.log('\n📡 步骤8：事件总线检查');
const eventBus = plugin?.eventBus || window.eventBus;
if (eventBus) {
    console.log('事件总线可用:', !!eventBus);
    console.log('事件监听器数量:', eventBus.listenerCount || '未知');
} else {
    console.error('❌ 事件总线不可用');
}

// 9. 对话框创建检查
console.log('\n📦 步骤9：对话框创建检查');

// 覆盖对话框创建方法以添加调试信息
const originalOpenDialog = plugin.openDialog.bind(plugin);
plugin.openDialog = function(editor, trigger, mode) {
    console.log('🚀 打开对话框被调用');
    console.log('触发器:', trigger);
    console.log('模式:', mode);
    console.log('编辑器:', !!editor);
    
    try {
        const result = originalOpenDialog(editor, trigger, mode);
        console.log('✅ 对话框创建成功');
        return result;
    } catch (error) {
        console.error('❌ 对话框创建失败:', error);
        throw error;
    }
};

// 10. DOM检查
console.log('\n🔍 步骤10：DOM检查');
setTimeout(() => {
    console.log('DOM元素检查:');
    const modals = document.querySelectorAll('.flowai-dialog, .modal-container, .modal-modal');
    console.log('模态框元素数量:', modals.length);
    
    modals.forEach((modal, index) => {
        console.log(`模态框 ${index}:`, {
            tagName: modal.tagName,
            className: modal.className,
            style: {
                display: window.getComputedStyle(modal).display,
                visibility: window.getComputedStyle(modal).visibility,
                opacity: window.getComputedStyle(modal).opacity
            },
            bounds: modal.getBoundingClientRect()
        });
    });
    
    // 检查特定FlowAI元素
    const flowaiElements = document.querySelectorAll('.flowai-textarea, .flowai-button, .flowai-select');
    console.log('FlowAI UI元素数量:', flowaiElements.length);
    
}, 1000);

// 11. 错误日志检查
console.log('\n📋 步骤11：最近错误日志');
// 这里可以添加检查最近错误日志的逻辑

// 12. 建议的解决方案
console.log('\n💡 步骤12：建议的解决方案');
console.log('基于以上检查结果，建议：');
console.log('1. 检查控制台是否有详细的错误信息');
console.log('2. 验证插件设置是否正确');
console.log('3. 检查是否有其他插件冲突');
console.log('4. 尝试在安全模式下测试');
console.log('5. 查看具体的错误堆栈信息');

console.log('\n✅ 故障排查完成！');
console.log('💡 请根据以上检查结果采取相应的解决措施。');