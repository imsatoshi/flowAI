// 极简的FlowAI对话框测试 - 只检查最基本的功能
console.log('🔍 FlowAI 极简测试');

// 最基础检查
try {
    console.log('1. 基础环境检查');
    console.log('app存在:', !!window.app);
    console.log('app.plugins存在:', !!window.app?.plugins);
    
    const plugin = window.app.plugins.plugins['flowai-plugin'];
    console.log('2. 插件检查');
    console.log('插件存在:', !!plugin);
    
    if (plugin) {
        console.log('3. 插件基础信息');
        console.log('插件类型:', typeof plugin);
        console.log('插件构造函数:', plugin.constructor?.name || '未知');
        
        // 只检查最核心的功能
        console.log('4. 核心功能检查');
        console.log('有符号检测器:', !!plugin.symbolDetector);
        console.log('有设置:', !!plugin.settings);
        
        // 5. 最简测试
        console.log('5. 最简测试');
        if (plugin.symbolDetector) {
            console.log('符号检测器类型:', typeof plugin.symbolDetector);
            
            // 尝试最基本的符号检测
            try {
                const detector = plugin.symbolDetector;
                console.log('符号检测器构造函数:', detector.constructor?.name || '未知');
                
                // 检查具体的方法
                console.log('checkForSymbol方法:', typeof detector.checkForSymbol);
                console.log('isEnabled方法:', typeof detector.isEnabled);
                
                if (typeof detector.isEnabled === 'function') {
                    const enabled = detector.isEnabled();
                    console.log('符号检测启用:', enabled);
                }
                
                console.log('✅ 基础功能检查完成');
                console.log('💡 如果符号检测正常，请尝试输入@符号');
                
            } catch (e) {
                console.error('符号检测器检查错误:', e);
            }
        }
        
    } else {
        console.error('❌ FlowAI插件未找到');
        console.log('可用插件:', Object.keys(window.app.plugins.plugins).slice(0, 10));
    }
    
} catch (error) {
    console.error('❌ 测试失败:', error);
    console.error('错误堆栈:', error.stack);
}