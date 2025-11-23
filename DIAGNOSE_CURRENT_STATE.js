/**
 * Real-time diagnostic tool for current FlowAI configuration
 * Run this in Obsidian console to see exact provider status
 */

function diagnoseCurrentState() {
    console.log('🔍 FlowAI Current State Diagnosis');
    console.log('='.repeat(50));

    const plugin = app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.log('❌ FlowAI plugin not found');
        return;
    }

    const settings = plugin.settings;

    console.log('📊 Current Settings Summary:');
    console.log('- Version:', settings.version);
    console.log('- Total providers:', settings.providers.length);
    console.log('- Enabled providers:', settings.providers.filter(p => p.enabled).length);
    console.log('');

    console.log('🔍 Detailed Provider Analysis:');
    settings.providers.forEach((provider, index) => {
        console.log(`\nProvider ${index + 1}:`);
        console.log('  ID:', provider.id);
        console.log('  Name:', provider.name);
        console.log('  Type:', provider.type);
        console.log('  Enabled:', provider.enabled);
        console.log('  Is Custom:', provider.isCustom);
        console.log('  Base URL:', provider.baseUrl);
        console.log('  Has API Key:', provider.apiKey !== '' && provider.apiKey !== '••••••••');
        console.log('  Models count:', provider.models?.length || 0);
        if (provider.models && provider.models.length > 0) {
            console.log('  Models:', provider.models.map(m => m.name || m.id).join(', '));
        }
    });

    console.log('\n🎯 Analysis:');
    const enabledProviders = settings.providers.filter(p => p.enabled);
    const kimiProviders = settings.providers.filter(p => p.type === 'kimi');
    const enabledKimiProviders = settings.providers.filter(p => p.type === 'kimi' && p.enabled);

    console.log('- Enabled providers:', enabledProviders.length);
    console.log('- Total Kimi providers:', kimiProviders.length);
    console.log('- Enabled Kimi providers:', enabledKimiProviders.length);

    if (kimiProviders.length === 0) {
        console.log('\n❌ NO KIMI PROVIDER FOUND');
        console.log('You need to add a Kimi provider through settings.');
    } else if (enabledKimiProviders.length === 0) {
        console.log('\n⚠️ KIMI PROVIDER EXISTS BUT IS DISABLED');
        console.log('Found Kimi provider(s) but they are disabled. Enable them in settings.');
        kimiProviders.forEach((p, i) => {
            console.log(`  Kimi ${i+1}: ${p.name} (ID: ${p.id}) - Status: DISABLED`);
        });
    } else {
        console.log('\n✅ KIMI PROVIDER IS PROPERLY CONFIGURED');
        console.log('Kimi provider is enabled and should appear in dialog.');
        enabledKimiProviders.forEach((p, i) => {
            console.log(`  Kimi ${i+1}: ${p.name} (ID: ${p.id}) - Status: ENABLED`);
        });
    }

    // Check current dialog selection logic
    console.log('\n🗨️ Dialog Selection Logic:');
    const currentProviderId = enabledProviders.length > 0 ? enabledProviders[0].id : null;
    console.log('Current provider selection:', currentProviderId);
    console.log('Current provider name:', enabledProviders.length > 0 ? enabledProviders[0].name : 'None');

    return {
        totalProviders: settings.providers.length,
        enabledProviders: enabledProviders.length,
        kimiProviders: kimiProviders.length,
        enabledKimiProviders: enabledKimiProviders.length,
        hasEnabledKimi: enabledKimiProviders.length > 0,
        currentProvider: enabledProviders.length > 0 ? enabledProviders[0] : null
    };
}

function fixKimiProvider() {
    console.log('🔧 Attempting to fix Kimi provider issue...');

    const plugin = app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.log('❌ FlowAI plugin not found');
        return false;
    }

    const settings = plugin.settings;
    const kimiProviders = settings.providers.filter(p => p.type === 'kimi');

    if (kimiProviders.length === 0) {
        console.log('❌ No Kimi provider found to fix');
        return false;
    }

    if (kimiProviders.filter(p => p.enabled).length > 0) {
        console.log('✅ Kimi provider is already enabled');
        return true;
    }

    // Enable all Kimi providers
    console.log('📋 Found disabled Kimi providers:');
    kimiProviders.forEach((p, i) => {
        console.log(`  ${i+1}. ${p.name} (ID: ${p.id})`);
    });

    console.log('🔧 Enabling all Kimi providers...');

    // Enable all Kimi providers
    settings.providers.forEach(provider => {
        if (provider.type === 'kimi') {
            provider.enabled = true;
            console.log(`  ✓ Enabled: ${provider.name}`);
        }
    });

    // Save the changes
    return plugin.saveSettings().then(() => {
        console.log('✅ All Kimi providers enabled successfully!');
        console.log('🔄 Plugin will reload with new settings...');
        return true;
    }).catch(err => {
        console.log('❌ Failed to save settings:', err);
        return false;
    });
}

function testAtSymbol() {
    console.log('🧪 Testing @ symbol trigger...');

    // Create a test line with @ symbol
    const testText = 'This is a test line with @ symbol for testing.';
    const editor = app.workspace.activeLeaf?.view?.editor;

    if (!editor) {
        console.log('❌ No active editor found');
        return;
    }

    // Insert test text
    const cursor = editor.getCursor();
    editor.replaceRange(testText, cursor);

    // Position cursor at the end
    const newCursor = { line: cursor.line, ch: cursor.ch + testText.length };
    editor.setCursor(newCursor);

    console.log('✅ Test text inserted with @ symbol');
    console.log('🎯 Position cursor at the end and press any key to trigger FlowAI');
}

// Run diagnosis
const result = diagnoseCurrentState();

console.log('\n' + '='.repeat(50));
console.log('💡 Next Steps:');

if (!result.hasEnabledKimi) {
    console.log('1. Run fixKimiProvider() to enable Kimi providers');
    console.log('2. Or manually enable Kimi in FlowAI settings');
    console.log('3. Then test with @ symbol');
} else {
    console.log('1. Kimi provider is properly configured');
    console.log('2. Test with @ symbol to verify dialog shows both providers');
}

console.log('\n🔧 Available functions:');
console.log('- diagnoseCurrentState() - Check current configuration');
console.log('- fixKimiProvider() - Enable all Kimi providers');
console.log('- testAtSymbol() - Create test text with @ symbol');

// Return result for further processing
result;