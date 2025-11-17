// Debug script to check FlowAI modal creation and display
// Run this in Obsidian console after typing @

console.log('=== FlowAI Modal Debug ===');

// Get the plugin instance
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI plugin not found');
    process.exit(1);
}

console.log('✅ Plugin found:', !!plugin);

// Check if dialog was created
console.log('📋 Checking dialog creation...');

// Override the openDialog method to add debugging
const originalOpenDialog = plugin.openDialog.bind(plugin);
plugin.openDialog = function(editor, trigger, mode) {
    console.log('🎯 openDialog called with:', { trigger, mode });
    
    // Call original but with debugging
    try {
        console.log('🚀 Starting dialog creation...');
        
        // Check current DOM state
        console.log('📄 Current DOM state:');
        console.log('  - Modal containers:', document.querySelectorAll('.modal-container').length);
        console.log('  - FlowAI dialogs:', document.querySelectorAll('.flowai-dialog').length);
        console.log('  - Modal modals:', document.querySelectorAll('.modal-modal').length);
        
        // Call original
        const result = originalOpenDialog(editor, trigger, mode);
        
        // Check DOM after
        setTimeout(() => {
            console.log('📊 DOM state after dialog creation:');
            console.log('  - Modal containers:', document.querySelectorAll('.modal-container').length);
            console.log('  - FlowAI dialogs:', document.querySelectorAll('.flowai-dialog').length);
            console.log('  - Modal modals:', document.querySelectorAll('.modal-modal').length);
            
            // Check for any modal elements
            const modals = document.querySelectorAll('.modal-container, .modal-modal, .flowai-dialog');
            console.log('🔍 Found modal elements:', modals.length);
            
            modals.forEach((modal, index) => {
                console.log(`  Modal ${index}:`, {
                    tagName: modal.tagName,
                    className: modal.className,
                    id: modal.id,
                    style: modal.style.cssText,
                    display: window.getComputedStyle(modal).display,
                    visibility: window.getComputedStyle(modal).visibility,
                    opacity: window.getComputedStyle(modal).opacity,
                    position: window.getComputedStyle(modal).position,
                    zIndex: window.getComputedStyle(modal).zIndex,
                    bounds: modal.getBoundingClientRect()
                });
            });
            
            // Check if any are visible
            const visibleModals = Array.from(modals).filter(modal => {
                const style = window.getComputedStyle(modal);
                return style.display !== 'none' && 
                       style.visibility !== 'hidden' && 
                       style.opacity !== '0' &&
                       modal.getBoundingClientRect().width > 0 &&
                       modal.getBoundingClientRect().height > 0;
            });
            
            console.log('👁️ Visible modals:', visibleModals.length);
            
            if (visibleModals.length === 0) {
                console.warn('⚠️ No visible modals found!');
                console.log('💡 This might mean:');
                console.log('  1. Modal is created but has display:none or visibility:hidden');
                console.log('  2. Modal is positioned off-screen');
                console.log('  3. Modal creation failed silently');
                console.log('  4. Obsidian\'s modal system isn\'t being triggered properly');
            }
        }, 100);
        
        return result;
    } catch (error) {
        console.error('❌ Error in openDialog:', error);
        throw error;
    }
};

// Test the dialog opening
console.log('🧪 Testing dialog opening...');
const activeView = app.workspace.getActiveViewOfType(MarkdownView);
if (activeView) {
    console.log('✅ Found active markdown view');
    
    // Manually trigger dialog
    console.log('🎯 Manually triggering dialog with @ symbol');
    plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);
    
    console.log('⏳ Waiting for dialog to appear... check console for results');
} else {
    console.error('❌ No active markdown view found');
}

// Additional debugging functions
window.flowaiDebug = {
    checkModalElements: () => {
        const elements = document.querySelectorAll('.modal-container, .modal-modal, .flowai-dialog, .flowai-modal-wrapper');
        console.log('🔍 All potential modal elements:', elements.length);
        elements.forEach((el, i) => {
            console.log(`Element ${i}:`, {
                tag: el.tagName,
                classes: el.className,
                style: el.style.cssText,
                computed: {
                    display: window.getComputedStyle(el).display,
                    visibility: window.getComputedStyle(el).visibility,
                    opacity: window.getComputedStyle(el).opacity,
                    position: window.getComputedStyle(el).position,
                    zIndex: window.getComputedStyle(el).zIndex
                },
                bounds: el.getBoundingClientRect()
            });
        });
    },
    
    forceShowModal: () => {
        // Try to force show any hidden modals
        const modals = document.querySelectorAll('.modal-container, .modal-modal, .flowai-dialog');
        modals.forEach(modal => {
            modal.style.display = 'block';
            modal.style.visibility = 'visible';
            modal.style.opacity = '1';
            modal.style.position = 'fixed';
            modal.style.left = '50%';
            modal.style.top = '50%';
            modal.style.transform = 'translate(-50%, -50%)';
            modal.style.zIndex = '9999';
            modal.style.background = 'white';
            modal.style.border = '2px solid red'; // Make it obvious
            modal.style.padding = '20px';
        });
        console.log('🔧 Forced show on', modals.length, 'modal elements');
    },
    
    checkObsidianModalSystem: () => {
        console.log('🏗️ Checking Obsidian modal system...');
        console.log('Modal constructor:', window.app?.plugins?.plugins['flowai-plugin']?.constructor?.name);
        console.log('Available modal methods:', Object.getOwnPropertyNames(window.app?.plugins?.plugins['flowai-plugin']?.prototype || {}));
        
        // Check if Obsidian has modal-related globals
        console.log('Obsidian modal globals:');
        console.log('  - app.modal:', !!window.app?.modal);
        console.log('  - Modal class:', !!window.Modal);
        console.log('  - ModalContainer:', !!window.ModalContainer);
    }
};

console.log('✅ Debug functions available:');
console.log('  - flowaiDebug.checkModalElements()');
console.log('  - flowaiDebug.forceShowModal()');
console.log('  - flowaiDebug.checkObsidianModalSystem()');

console.log('=== Debug Script Loaded ===');
console.log('💡 To test: Type @ in a note, then run the debug functions above');