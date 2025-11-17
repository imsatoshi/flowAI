// Complete verification script for FlowAI modal fix
// This script comprehensively tests the modal functionality

console.log('🚀 === FlowAI Modal Fix Verification ===');

// Get plugin instance
const plugin = app.plugins.plugins['flowai-plugin'];
if (!plugin) {
    console.error('❌ FlowAI plugin not found');
    process.exit(1);
}

console.log('✅ Plugin found and loaded');

// Test results tracking
const testResults = {
    pluginLoaded: true,
    symbolDetection: false,
    dialogCreated: false,
    dialogVisible: false,
    dialogFunctional: false,
    errors: []
};

// Enhanced debug logging
console.log('🔍 Starting comprehensive modal verification...');

// Test 1: Plugin Health Check
console.log('\n📋 Test 1: Plugin Health Check');
try {
    console.log('  - Plugin constructor:', plugin.constructor.name);
    console.log('  - Symbol detector available:', !!plugin.symbolDetector);
    console.log('  - Settings available:', !!plugin.settings);
    console.log('  - Context manager available:', !!plugin.contextManager);
    console.log('  - Provider manager available:', !!plugin.providerManager);
    console.log('  - Stream processor available:', !!plugin.streamProcessor);
    
    // Check symbol detection settings
    const symbolDetectionEnabled = plugin.symbolDetector?.isEnabled?.() ?? false;
    console.log('  - Symbol detection enabled:', symbolDetectionEnabled);
    
    if (!symbolDetectionEnabled) {
        console.warn('  ⚠️ Symbol detection might be disabled');
        testResults.errors.push('Symbol detection disabled');
    }
    
    console.log('✅ Plugin health check passed');
} catch (error) {
    console.error('❌ Plugin health check failed:', error);
    testResults.errors.push(`Plugin health: ${error.message}`);
}

// Test 2: Symbol Detection
console.log('\n🎯 Test 2: Symbol Detection');
try {
    const activeView = app.workspace.getActiveViewOfType(MarkdownView);
    if (!activeView) {
        throw new Error('No active markdown view');
    }
    
    console.log('✅ Found active markdown view');
    
    // Add comprehensive logging to symbol detection
    const originalCheckForSymbol = plugin.symbolDetector.checkForSymbol.bind(plugin.symbolDetector);
    plugin.symbolDetector.checkForSymbol = function(editor) {
        console.log('🔍 Symbol detection triggered');
        console.log('  - Editor available:', !!editor);
        
        if (editor) {
            const cursor = editor.getCursor();
            console.log('  - Current cursor:', cursor);
            const line = editor.getLine(cursor.line);
            console.log('  - Current line:', line);
            
            // Check for symbols
            const beforeCursor = line.substring(0, cursor.ch);
            const symbolMatch = beforeCursor.match(/[@#]$/);
            console.log('  - Symbol match:', symbolMatch);
            console.log('  - Text before cursor:', beforeCursor);
        }
        
        return originalCheckForSymbol(editor);
    };
    
    // Test symbol detection
    console.log('🧪 Testing symbol detection with @');
    plugin.symbolDetector.handleKeyup({ key: '@' }, activeView.editor);
    
    testResults.symbolDetection = true;
    console.log('✅ Symbol detection test triggered');
    
} catch (error) {
    console.error('❌ Symbol detection test failed:', error);
    testResults.errors.push(`Symbol detection: ${error.message}`);
}

// Test 3: Dialog Creation and Visibility
console.log('\n📦 Test 3: Dialog Creation and Visibility');
try {
    // Override dialog creation for detailed monitoring
    const originalOpenDialog = plugin.openDialog.bind(plugin);
    plugin.openDialog = function(editor, trigger, mode) {
        console.log('🎯 Dialog creation triggered');
        console.log('  - Trigger:', trigger);
        console.log('  - Mode:', mode);
        console.log('  - Editor available:', !!editor);
        
        if (editor) {
            const cursor = editor.getCursor();
            console.log('  - Cursor position:', cursor);
        }
        
        testResults.dialogCreated = true;
        console.log('✅ Dialog creation initiated');
        
        // Call original but with enhanced monitoring
        try {
            const result = originalOpenDialog(editor, trigger, mode);
            
            // Check DOM after dialog creation
            setTimeout(() => {
                console.log('🔍 Checking DOM after dialog creation...');
                checkDialogVisibility();
            }, 500);
            
            return result;
        } catch (error) {
            console.error('❌ Error in dialog creation:', error);
            testResults.errors.push(`Dialog creation: ${error.message}`);
            throw error;
        }
    };
    
} catch (error) {
    console.error('❌ Dialog creation monitoring failed:', error);
    testResults.errors.push(`Dialog monitoring: ${error.message}`);
}

// Function to check dialog visibility
function checkDialogVisibility() {
    console.log('\n👁️ Checking Dialog Visibility');
    
    try {
        // Check for FlowAI-specific elements
        const flowaiElements = document.querySelectorAll('.flowai-dialog, .flowai-modal-wrapper, .flowai-modal-header, .flowai-modal-body');
        console.log('  - FlowAI elements found:', flowaiElements.length);
        
        // Check for general modal elements
        const modalElements = document.querySelectorAll('.modal-container, .modal-modal');
        console.log('  - General modal elements found:', modalElements.length);
        
        // Detailed analysis of found elements
        let visibleCount = 0;
        let totalCount = 0;
        
        const allPotentialModals = [...flowaiElements, ...modalElements];
        console.log('  - Total potential modal elements:', allPotentialModals.length);
        
        allPotentialModals.forEach((element, index) => {
            totalCount++;
            const rect = element.getBoundingClientRect();
            const computedStyle = window.getComputedStyle(element);
            
            const isVisible = 
                computedStyle.display !== 'none' &&
                computedStyle.visibility !== 'hidden' &&
                computedStyle.opacity !== '0' &&
                rect.width > 0 &&
                rect.height > 0;
            
            if (isVisible) {
                visibleCount++;
                console.log(`  ✅ Visible modal ${index}:`, {
                    tagName: element.tagName,
                    className: element.className,
                    bounds: rect,
                    hasContent: element.innerHTML.length > 100 // Rough check for substantial content
                });
            } else {
                console.log(`  ❌ Hidden modal ${index}:`, {
                    tagName: element.tagName,
                    className: element.className,
                    display: computedStyle.display,
                    visibility: computedStyle.visibility,
                    opacity: computedStyle.opacity,
                    bounds: rect
                });
            }
        });
        
        testResults.dialogVisible = visibleCount > 0;
        
        if (visibleCount > 0) {
            console.log(`✅ Found ${visibleCount} visible modal elements out of ${totalCount} total`);
            testResults.dialogFunctional = true;
        } else {
            console.log(`❌ No visible modal elements found (${totalCount} total)`);
            console.log('💡 This could mean:');
            console.log('  - Modal is created but has display:none or visibility:hidden');
            console.log('  - Modal is positioned off-screen');
            console.log('  - Modal has zero opacity');
            console.log('  - Modal creation failed silently');
        }
        
    } catch (error) {
        console.error('❌ Error checking dialog visibility:', error);
        testResults.errors.push(`Visibility check: ${error.message}`);
    }
}

// Test 4: Functional Testing
console.log('\n⚙️ Test 4: Functional Testing');
try {
    setTimeout(() => {
        console.log('🔧 Testing dialog functionality...');
        
        // Look for input fields
        const inputs = document.querySelectorAll('input[type="text"], input[type="textarea"], .flowai-textarea');
        console.log('  - Input fields found:', inputs.length);
        
        // Look for buttons
        const buttons = document.querySelectorAll('button, .flowai-button');
        console.log('  - Buttons found:', buttons.length);
        
        // Look for select elements
        const selects = document.querySelectorAll('select, .flowai-select');
        console.log('  - Select elements found:', selects.length);
        
        if (inputs.length > 0 || buttons.length > 0 || selects.length > 0) {
            testResults.dialogFunctional = true;
            console.log('✅ Dialog appears to have functional elements');
        } else {
            console.log('⚠️ No typical dialog elements found');
        }
        
        // Final results
        console.log('\n📊 === FINAL TEST RESULTS ===');
        console.log('Plugin Loaded:', testResults.pluginLoaded);
        console.log('Symbol Detection:', testResults.symbolDetection);
        console.log('Dialog Created:', testResults.dialogCreated);
        console.log('Dialog Visible:', testResults.dialogVisible);
        console.log('Dialog Functional:', testResults.dialogFunctional);
        console.log('Errors:', testResults.errors.length > 0 ? testResults.errors : 'None');
        
        if (testResults.dialogVisible && testResults.dialogFunctional) {
            console.log('\n🎉 SUCCESS! FlowAI dialog is working correctly!');
            console.log('✅ You can now use @ to trigger the AI dialog');
        } else if (testResults.dialogCreated && !testResults.dialogVisible) {
            console.log('\n⚠️ PARTIAL SUCCESS: Dialog is created but not visible');
            console.log('💡 The modal might be hidden or positioned incorrectly');
            console.log('🛠️ Check the visibility analysis above for clues');
        } else {
            console.log('\n❌ ISSUE DETECTED: Dialog is not working properly');
            console.log('🛠️ Review the error messages and test results above');
            console.log('📋 Run additional debugging with the provided debug functions');
        }
        
    }, 1000); // Wait 1 second for dialog to appear
    
} catch (error) {
    console.error('❌ Functional testing failed:', error);
    testResults.errors.push(`Functional test: ${error.message}`);
}

// Provide additional debugging functions
window.flowaiAdvancedDebug = {
    resetPlugin: () => {
        console.log('🔄 Resetting plugin state...');
        if (plugin.symbolDetector) {
            plugin.symbolDetector.resetPosition();
        }
        console.log('✅ Plugin state reset');
    },
    
    forceModalCreation: () => {
        console.log('🚀 Forcing modal creation...');
        const activeView = app.workspace.getActiveViewOfType(MarkdownView);
        if (activeView) {
            plugin.openDialog(activeView.editor, '@');
            console.log('✅ Forced modal creation');
        } else {
            console.error('❌ No active view for forced modal creation');
        }
    },
    
    checkModalStyles: () => {
        console.log('🎨 Checking modal styles...');
        const modals = document.querySelectorAll('.modal-container, .modal-modal, .flowai-dialog');
        modals.forEach((modal, i) => {
            const computed = window.getComputedStyle(modal);
            console.log(`Modal ${i} styles:`, {
                position: computed.position,
                display: computed.display,
                visibility: computed.visibility,
                opacity: computed.opacity,
                zIndex: computed.zIndex,
                top: computed.top,
                left: computed.left,
                transform: computed.transform
            });
        });
    }
};

console.log('\n🛠️ Advanced debugging functions available:');
console.log('  - flowaiAdvancedDebug.resetPlugin()');
console.log('  - flowaiAdvancedDebug.forceModalCreation()');
console.log('  - flowaiAdvancedDebug.checkModalStyles()');

console.log('\n=== Verification Complete ===');