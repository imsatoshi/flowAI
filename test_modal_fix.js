// Test script to verify FlowAI modal fix
// Run this in Obsidian console after building the plugin

console.log('=== FlowAI Modal Fix Test ===');

// Get the plugin instance
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI plugin not found');
    process.exit(1);
}

console.log('✅ Plugin found');

// Test the modal opening
console.log('🧪 Testing FlowAI modal opening...');

const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (!activeView) {
    console.error('❌ No active markdown view found');
    process.exit(1);
}

console.log('✅ Found active markdown view');

// Override the dialog creation to add debugging
const originalOpenDialog = plugin.openDialog.bind(plugin);
plugin.openDialog = function(editor, trigger, mode) {
    console.log('🎯 openDialog called with:', { trigger, mode });
    
    // Add debugging to the dialog's onOpen method
    const result = originalOpenDialog(editor, trigger, mode);
    
    // Check DOM state after a delay
    setTimeout(() => {
        console.log('🔍 Checking DOM state after dialog creation...');
        
        // Look for FlowAI modal elements
        const flowaiModals = document.querySelectorAll('.flowai-dialog, .flowai-modal-wrapper');
        console.log('FlowAI modal elements found:', flowaiModals.length);
        
        // Look for all modal containers
        const allModals = document.querySelectorAll('.modal-container, .modal-modal');
        console.log('All modal containers found:', allModals.length);
        
        // Check each modal for visibility
        allModals.forEach((modal, index) => {
            const style = window.getComputedStyle(modal);
            const rect = modal.getBoundingClientRect();
            const isVisible = style.display !== 'none' && 
                            style.visibility !== 'hidden' && 
                            style.opacity !== '0' &&
                            rect.width > 0 && 
                            rect.height > 0;
            
            console.log(`Modal ${index}:`, {
                tagName: modal.tagName,
                className: modal.className,
                id: modal.id,
                display: style.display,
                visibility: style.visibility,
                opacity: style.opacity,
                position: style.position,
                zIndex: style.zIndex,
                bounds: rect,
                isVisible: isVisible,
                hasContent: modal.innerHTML.length > 0
            });
        });
        
        // Specifically check for FlowAI content
        const flowaiContent = document.querySelector('.flowai-dialog');
        if (flowaiContent) {
            console.log('✅ Found .flowai-dialog element');
            const style = window.getComputedStyle(flowaiContent);
            console.log('FlowAI dialog styles:', {
                display: style.display,
                visibility: style.visibility,
                opacity: style.opacity,
                position: style.position
            });
        } else {
            console.log('❌ No .flowai-dialog element found');
        }
        
        // Check for specific FlowAI elements
        const flowaiElements = {
            '.flowai-modal-wrapper': document.querySelector('.flowai-modal-wrapper'),
            '.flowai-textarea': document.querySelector('.flowai-textarea'),
            '.flowai-toolbar': document.querySelector('.flowai-toolbar'),
            '.flowai-button-container': document.querySelector('.flowai-button-container')
        };
        
        console.log('FlowAI specific elements:');
        Object.entries(flowaiElements).forEach(([selector, element]) => {
            console.log(`  ${selector}:`, element ? '✅ Found' : '❌ Not found');
        });
        
    }, 500);
    
    return result;
};

// Trigger the dialog
console.log('🎯 Triggering @ symbol detection...');
plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);

console.log('⏳ Waiting for dialog to appear... Check console output above for results');

// Additional debugging functions
window.flowaiModalTest = {
    checkModalState: () => {
        console.log('🔍 Current modal state:');
        
        const modals = document.querySelectorAll('.modal-container, .modal-modal');
        console.log('Modal containers:', modals.length);
        
        const flowaiContent = document.querySelector('.flowai-dialog');
        console.log('FlowAI content:', flowaiContent ? '✅ Found' : '❌ Not found');
        
        if (flowaiContent) {
            const parentModal = flowaiContent.closest('.modal-container, .modal-modal');
            console.log('Parent modal:', parentModal ? '✅ Found' : '❌ Not found');
            
            if (parentModal) {
                const style = window.getComputedStyle(parentModal);
                const rect = parentModal.getBoundingClientRect();
                console.log('Parent modal info:', {
                    display: style.display,
                    visibility: style.visibility,
                    opacity: style.opacity,
                    position: style.position,
                    zIndex: style.zIndex,
                    bounds: rect,
                    isVisible: rect.width > 0 && rect.height > 0 && style.display !== 'none'
                });
            }
        }
    },
    
    forceShowFlowAI: () => {
        const flowaiContent = document.querySelector('.flowai-dialog');
        if (flowaiContent) {
            const parentModal = flowaiContent.closest('.modal-container, .modal-modal');
            if (parentModal) {
                parentModal.style.display = 'block';
                parentModal.style.visibility = 'visible';
                parentModal.style.opacity = '1';
                parentModal.style.position = 'fixed';
                parentModal.style.left = '50%';
                parentModal.style.top = '50%';
                parentModal.style.transform = 'translate(-50%, -50%)';
                parentModal.style.zIndex = '9999';
                console.log('🔧 Forced FlowAI modal to be visible');
            } else {
                console.log('❌ No parent modal found for FlowAI content');
            }
        } else {
            console.log('❌ No FlowAI content found to force show');
        }
    }
};

console.log('✅ Additional test functions available:');
console.log('  - flowaiModalTest.checkModalState()');
console.log('  - flowaiModalTest.forceShowFlowAI()');

console.log('=== Test Script Loaded ===');