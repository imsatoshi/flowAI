// 专门检查FlowAI对话框创建问题的详细调试脚本
console.log('🔍 === FlowAI 对话框创建详细调试 ===');

// 1. 环境基础检查
console.log('📋 环境基础:');
console.log('app存在:', !!window.app);
console.log('app.plugins存在:', !!window.app?.plugins);
console.log('workspace存在:', !!window.app?.workspace);

// 2. 插件基础检查
try {
    const plugin = window.app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.error('❌ FlowAI插件未找到');
        console.log('所有插件:', Object.keys(window.app.plugins.plugins));
        return;
    }
    
    console.log('✅ FlowAI插件已找到');
    console.log('插件类型:', typeof plugin);
    console.log('插件构造函数:', plugin.constructor?.name || '未知');
    
    // 3. 详细组件检查
    console.log('\n🔍 详细组件检查:');
    const components = {
        'symbolDetector': plugin.symbolDetector,
        'contextManager': plugin.contextManager,
        'providerManager': plugin.providerManager,
        'streamProcessor': plugin.streamProcessor,
        'settings': plugin.settings
    };
    
    Object.entries(components).forEach(([name, component]) => {
        console.log(`  ${name}:`, component ? '✅ 存在' : '❌ 不存在');
        if (component) {
            console.log(`    类型:`, typeof component);
            console.log(`    构造函数:`, component.constructor?.name || '未知');
        }
    });
    
    // 4. 设置详细检查
    console.log('\n⚙️ 设置详细检查:');
    const settings = plugin.settings;
    if (settings) {
        console.log('设置对象存在:', typeof settings);
        console.log('行为设置:', settings.behavior);
        console.log('提供商数量:', settings.providers?.length || 0);
        console.log('UI设置:', settings.ui);
        
        // 检查具体的段落续写设置
        console.log('段落续写设置:', settings.behavior?.enableParagraphContinuation);
        console.log('段落上下文窗口:', settings.behavior?.paragraphContextWindow);
    }
    
    // 5. 符号检测器详细检查
    console.log('\n🎯 符号检测器详细检查:');
    const detector = plugin.symbolDetector;
    if (detector) {
        console.log('检测器存在:', typeof detector);
        console.log('检测器类型:', detector.constructor?.name || '未知');
        
        try {
            const isEnabled = detector.isEnabled?.();
            console.log('检测器启用:', isEnabled);
            
            const delay = detector.getDebounceDelay?.();
            console.log('去抖延迟:', delay);
        } catch (e) {
            console.error('检测器方法调用错误:', e);
        }
    }
    
    // 6. 创建简单测试环境
    console.log('\n🧪 创建简单测试环境:');
    const activeView = app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView) {
        console.log('✅ 找到活动Markdown视图');
        const editor = activeView.editor;
        
        // 清空并创建测试内容
        const testContent = "这是一个测试段落。让我们测试FlowAI的@符号检测功能。";
        editor.setValue(testContent);
        
        // 精确定位到@符号后
        const atIndex = testContent.indexOf('@');
        if (atIndex !== -1) {
            editor.setCursor({ line: 0, ch: atIndex + 1 });
            console.log('✅ 精确定位到@符号后');
            console.log('光标位置:', editor.getCursor());
            console.log('当前行内容:', editor.getLine(0));
            
            // 7. 测试符号检测功能
            console.log('\n🎯 测试符号检测功能:');
            
            // 保存原始方法
            const originalCheckForSymbol = detector.checkForSymbol.bind(detector);
            
            // 覆盖方法以添加调试信息
            detector.checkForSymbol = function(editor) {
                console.log('🎯 符号检测被调用');
                const cursor = editor.getCursor();
                const line = editor.getLine(cursor.line);
                console.log('当前光标:', cursor);
                console.log('当前行:', line);
                console.log('光标前文本:', line.substring(0, cursor.ch));
                
                try {
                    const result = originalCheckForSymbol(editor);
                    console.log('检测结果:', result ? '✅ 检测到符号' : '❌ 未检测到符号');
                    return result;
                } catch (error) {
                    console.error('检测过程中出错:', error);
                    return false;
                }
            };
            
            console.log('🚀 触发符号检测...');
            detector.handleKeyup({ key: '@' }, editor);
            
            console.log('✅ 符号检测已触发');
            console.log('💡 现在请检查是否有对话框出现');
            console.log('🔍 如果对话框未出现，请查看控制台是否有错误信息');
            
        } else {
            console.error('❌ 未找到@符号');
        }
        
    } else {
        console.error('❌ 未找到活动Markdown视图');
    }
    
} catch (error) {
    console.error('❌ 详细检查失败:', error);
    console.error('错误堆栈:', error.stack);
}

// 最终建议
console.log('\n💡 最终建议:');
console.log('1. 检查Obsidian开发者工具控制台是否有详细错误信息');
console.log('2. 验证插件设置是否正确');
console.log('3. 检查是否有其他插件冲突');
console.log('4. 尝试在Obsidian安全模式下测试');
console.log('5. 查看具体的JavaScript错误堆栈');