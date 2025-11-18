// 在Obsidian控制台中运行的测试脚本
// 复制以下内容到Obsidian开发者工具控制台中运行

console.log('🔍 === FlowAI 对话框故障排查（在Obsidian中运行） ===');

// 1. 基础环境检查
console.log('📋 环境检查:');
console.log('Obsidian版本:', window.app?.version || '未知');
console.log('当前时间:', new Date().toLocaleString());

// 2. 插件状态检查
try {
    const plugin = window.app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.error('❌ FlowAI插件未找到');
        console.log('可用插件:', Object.keys(window.app.plugins.plugins));
        throw new Error('FlowAI插件未找到');
    }
    
    console.log('✅ FlowAI插件已找到');
    console.log('插件构造函数:', plugin.constructor.name);
    
    // 3. 组件状态检查
    const components = {
        '符号检测器': !!plugin.symbolDetector,
        '上下文管理器': !!plugin.contextManager,
        '提供商管理器': !!plugin.providerManager,
        '流处理器': !!plugin.streamProcessor,
        '设置': !!plugin.settings
    };
    
    console.log('组件状态:');
    Object.entries(components).forEach(([name, exists]) => {
        console.log(`  ${name}: ${exists ? '✅' : '❌'}`);
    });
    
    // 4. 设置检查
    const settings = plugin.settings;
    console.log('\n⚙️ 设置检查:');
    console.log('符号检测启用:', settings.behavior?.enableSymbolDetection);
    console.log('段落续写启用:', settings.behavior?.enableParagraphContinuation);
    console.log('提供商数量:', settings.providers?.length || 0);
    
    // 5. 符号检测器详细检查
    const detector = plugin.symbolDetector;
    console.log('\n🎯 符号检测器检查:');
    console.log('符号检测器实例:', !!detector);
    if (detector) {
        console.log('符号检测启用:', detector.isEnabled?.());
        console.log('去抖延迟:', detector.getDebounceDelay?.());
    }
    
    // 6. 创建测试环境
    console.log('\n🧪 创建测试环境:');
    const activeView = app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView) {
        console.log('✅ 找到活动Markdown视图');
        const editor = activeView.editor;
        
        // 创建测试内容
        const testContent = "这是一个测试段落。让我们测试FlowAI的@符号检测功能。";
        editor.setValue(testContent);
        
        // 定位到@符号后
        const atIndex = testContent.indexOf('@');
        if (atIndex !== -1) {
            editor.setCursor({ line: 0, ch: atIndex + 1 });
            console.log('✅ 已定位到@符号后');
            console.log('当前光标:', editor.getCursor());
            console.log('当前行:', editor.getLine(0));
            
            // 7. 触发符号检测
            console.log('\n🚀 触发符号检测...');
            
            // 覆盖符号检测方法以添加调试信息
            const originalCheckForSymbol = detector.checkForSymbol.bind(detector);
            detector.checkForSymbol = function(editor) {
                console.log('🎯 符号检测被调用');
                const cursor = editor.getCursor();
                const line = editor.getLine(cursor.line);
                console.log('当前光标:', cursor);
                console.log('当前行:', line);
                
                const result = originalCheckForSymbol(editor);
                console.log('检测结果:', result ? '✅ 检测到符号' : '❌ 未检测到符号');
                
                return result;
            };
            
            // 触发符号检测
            detector.handleKeyup({ key: '@' }, editor);
            
            console.log('✅ 符号检测已触发');
            console.log('💡 请检查是否有对话框出现');
            
        } else {
            console.error('❌ 未找到@符号');
        }
        
    } else {
        console.error('❌ 未找到活动Markdown视图');
    }
    
} catch (error) {
    console.error('❌ 测试失败:', error);
    console.error('错误堆栈:', error.stack);
}

// 额外的调试信息
console.log('\n🔧 额外的调试信息:');
console.log('Node.js版本:', process.version);
console.log('用户代理:', navigator.userAgent);
console.log('屏幕分辨率:', `${screen.width}x${screen.height}`);