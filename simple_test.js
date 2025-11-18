// 简化的FlowAI对话框测试
console.log('🔍 FlowAI 简单测试');

// 基础检查
try {
  const plugin = app.plugins.plugins['flowai-plugin'];
  if (!plugin) {
    console.error('❌ FlowAI插件未找到');
    return;
  }
  
  console.log('✅ FlowAI插件已找到');
  console.log('插件名称:', plugin.constructor.name);
  
  // 检查关键组件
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
  
  // 检查设置
  const settings = plugin.settings;
  console.log('\n设置检查:');
  console.log('  符号检测启用:', settings.behavior?.enableSymbolDetection);
  console.log('  段落续写启用:', settings.behavior?.enableParagraphContinuation);
  
  // 创建简单测试
  const activeView = app.workspace.getActiveViewOfType(MarkdownView);
  if (activeView) {
    console.log('\n✅ 找到活动Markdown视图');
    
    // 创建简单的测试内容
    const testContent = "这是一个测试段落。让我们测试FlowAI的@符号检测。";
    editor.setValue(testContent);
    
    // 定位到@符号后
    const atIndex = testContent.indexOf('@');
    if (atIndex !== -1) {
      editor.setCursor({ line: 0, ch: atIndex + 1 });
      console.log('✅ 已定位到@符号后');
      
      // 简单触发测试
      console.log('\n🎯 触发符号检测...');
      plugin.symbolDetector.handleKeyup({ key: '@' }, editor);
      
      console.log('✅ 符号检测已触发');
      console.log('💡 请检查是否有对话框出现');
      console.log('🔍 如果对话框未出现，请查看控制台是否有错误信息');
    }
  } else {
    console.error('❌ 未找到活动Markdown视图');
  }
  
} catch (error) {
  console.error('❌ 测试失败:', error);
}