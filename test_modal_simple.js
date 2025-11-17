// Simple test to check if the modal is being created and displayed
// Run this in Obsidian console

console.log('=== Simple Modal Test ===');

// Get the plugin
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ Plugin not found');
    process.exit(1);
}

console.log('✅ Plugin found');

// Test 1: Check if we can manually create a simple modal
try {
    console.log('🧪 Test 1: Creating simple Obsidian modal');
    
    // Create a simple test modal using Obsidian's API
    const SimpleModal = class extends window.Modal {
        constructor(app) {
            super(app);
            console.log('✅ SimpleModal constructor called');
        }
        
        onOpen() {
            console.log('✅ SimpleModal onOpen called');
            const { contentEl } = this;
            contentEl.empty();
            contentEl.createEl('h2', { text: 'Test Modal' });
            contentEl.createEl('p', { text: 'This is a test modal from Obsidian API' });
            console.log('✅ SimpleModal content created');
        }
        
        onClose() {
            console.log('✅ SimpleModal onClose called');
        }
    };
    
    const testModal = new SimpleModal(app);
    console.log('📦 Test modal created:', testModal);
    
    console.log('🎯 Opening test modal...');
    testModal.open();
    
    console.log('⏳ Test modal opened - check if it appears on screen');
    
    // Check after a delay
    setTimeout(() => {
        console.log('🔍 Checking for test modal...');
        const modals = document.querySelectorAll('.modal-container, .modal-modal');
        console.log('Found modal elements:', modals.length);
        
        if (modals.length > 0) {
            console.log('✅ Test modal elements found in DOM');
            modals.forEach((modal, i) => {
                const style = window.getComputedStyle(modal);
                console.log(`Modal ${i}:`, {
                    display: style.display,
                    visibility: style.visibility,
                    opacity: style.opacity,
                    position: style.position,
                    bounds: modal.getBoundingClientRect()
                });
            });
        } else {
            console.log('❌ No modal elements found');
        }
    }, 1000);
    
} catch (error) {
    console.error('❌ Error in simple modal test:', error);
}

// Test 2: Check FlowAI dialog creation
setTimeout(() => {
    console.log('🧪 Test 2: Testing FlowAI dialog');
    
    try {
        const activeView = app.workspace.getActiveViewOfType(MarkdownView);
        if (activeView) {
            console.log('✅ Found active view, triggering FlowAI dialog');
            
            // Add debug logging to the dialog creation
            const originalCreateFlowAIDialog = window.createFlowAIDialog;
            if (originalCreateFlowAIDialog) {
                window.createFlowAIDialog = function(...args) {
                    console.log('🎯 createFlowAIDialog called with:', args);
                    const dialog = originalCreateFlowAIDialog(...args);
                    console.log('📦 Dialog created:', dialog);
                    
                    // Override the dialog's methods for debugging
                    const originalOpen = dialog.open.bind(dialog);
                    dialog.open = function() {
                        console.log('🚀 Dialog.open() called');
                        console.log('Dialog object before open:', {
                            constructor: dialog.constructor.name,
                            modalEl: !!dialog.modalEl,
                            contentEl: !!dialog.contentEl,
                            app: !!dialog.app
                        });
                        
                        const result = originalOpen();
                        console.log('✅ Dialog.open() completed');
                        
                        // Check DOM after open
                        setTimeout(() => {
                            console.log('🔍 Checking DOM after dialog open...');
                            const flowaiModals = document.querySelectorAll('.flowai-dialog, .flowai-modal-wrapper');
                            console.log('FlowAI modal elements:', flowaiModals.length);
                            
                            const allModals = document.querySelectorAll('.modal-container, .modal-modal, .flowai-dialog');
                            console.log('All modal elements:', allModals.length);
                            
                            allModals.forEach((modal, i) => {
                                const rect = modal.getBoundingClientRect();
                                const style = window.getComputedStyle(modal);
                                console.log(`Modal ${i}:`, {
                                    tag: modal.tagName,
                                    classes: modal.className,
                                    display: style.display,
                                    visibility: style.visibility,
                                    opacity: style.opacity,
                                    position: style.position,
                                    zIndex: style.zIndex,
                                    bounds: rect,
                                    hasContent: modal.innerHTML.length > 0
                                });
                            });
                        }, 500);
                        
                        return result;
                    };
                    
                    return dialog;
                };
            }
            
            // Trigger the dialog
            plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);
            console.log('🎯 Triggered @ symbol detection');
            
        } else {
            console.error('❌ No active markdown view');
        }
    } catch (error) {
        console.error('❌ Error in FlowAI dialog test:', error);
    }
}, 2000);

console.log('=== Test Script Loaded ===');
console.log('💡 The tests will run automatically. Check the console output above.');