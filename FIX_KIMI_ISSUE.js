/**
 * Auto-fix tool for Kimi provider issue
 * This tool will diagnose and fix the Kimi provider configuration problem
 */

async function fixKimiProviderIssue() {
    console.log('🔧 FlowAI Kimi Provider Auto-Fix Tool');
    console.log('='.repeat(50));

    const plugin = app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.log('❌ FlowAI plugin not found');
        return false;
    }

    console.log('📋 Step 1: Analyzing current state...');

    // Get current settings
    const settings = plugin.settings;
    const allProviders = settings.providers;
    const enabledProviders = allProviders.filter(p => p.enabled);
    const kimiProviders = allProviders.filter(p => p.type === 'kimi');
    const enabledKimiProviders = allProviders.filter(p => p.type === 'kimi' && p.enabled);

    console.log(`- Total providers: ${allProviders.length}`);
    console.log(`- Enabled providers: ${enabledProviders.length}`);
    console.log(`- Kimi providers (total): ${kimiProviders.length}`);
    console.log(`- Kimi providers (enabled): ${enabledKimiProviders.length}`);

    // Show all providers
    console.log('\n📊 All providers:');
    allProviders.forEach((p, i) => {
        console.log(`${i + 1}. ${p.name} (${p.type}) - ${p.enabled ? 'ENABLED' : 'DISABLED'} - ID: ${p.id}`);
    });

    // Case 1: No Kimi provider at all
    if (kimiProviders.length === 0) {
        console.log('\n❌ No Kimi provider found');
        console.log('💡 Solution: You need to add a Kimi provider through settings');

        console.log('\n📝 Instructions to add Kimi provider:');
        console.log('1. Open Obsidian Settings');
        console.log('2. Go to Community Plugins → FlowAI → Settings');
        console.log('3. Click "添加提供商" (Add Provider)');
        console.log('4. Select "Kimi (Moonshot)" from the dropdown');
        console.log('5. Enter your Kimi API key');
        console.log('6. Make sure "启用此提供商" is checked');
        console.log('7. Click "保存" (Save)');

        return false;
    }

    // Case 2: Kimi providers exist but are disabled
    if (kimiProviders.length > 0 && enabledKimiProviders.length === 0) {
        console.log('\n⚠️ Found Kimi providers but they are disabled!');

        console.log('\n🔧 Enabling all Kimi providers...');

        let enabledCount = 0;
        settings.providers.forEach(provider => {
            if (provider.type === 'kimi') {
                if (!provider.enabled) {
                    provider.enabled = true;
                    console.log(`  ✓ Enabled: ${provider.name} (${provider.id})`);
                    enabledCount++;
                } else {
                    console.log(`  - Already enabled: ${provider.name} (${provider.id})`);
                }
            }
        });

        if (enabledCount > 0) {
            console.log(`\n💾 Saving changes (${enabledCount} providers enabled)...`);

            try {
                await plugin.saveSettings();
                console.log('✅ Settings saved successfully!');
                console.log('🔄 Plugin will reload with new settings...');

                // Wait a moment for reload
                setTimeout(() => {
                    console.log('\n🧪 Re-checking configuration after reload...');
                    const newSettings = plugin.settings;
                    const newEnabledKimi = newSettings.providers.filter(p => p.type === 'kimi' && p.enabled);

                    if (newEnabledKimi.length > 0) {
                        console.log('✅ SUCCESS! Kimi providers are now enabled!');
                        console.log(`   Found ${newEnabledKimi.length} enabled Kimi provider(s)`);

                        // Test with @ symbol
                        console.log('\n🎯 Now test with @ symbol - both providers should appear!');
                        console.log('   Expected dialog options: 豆包 (豆包), Kimi (Kimi)');
                    } else {
                        console.log('❌ Failed - Kimi providers still not enabled');
                    }
                }, 1000);

                return true;
            } catch (error) {
                console.log('❌ Failed to save settings:', error);
                return false;
            }
        }
    }

    // Case 3: Kimi providers are already enabled
    if (enabledKimiProviders.length > 0) {
        console.log('\n✅ Kimi providers are already enabled!');
        console.log(`   Found ${enabledKimiProviders.length} enabled Kimi provider(s)`);

        console.log('\n🧪 Testing current configuration...');
        console.log('   If you use @ symbol now, you should see both providers in the dialog');
        console.log('   Expected: 豆包 (豆包), Kimi (Kimi)');

        return true;
    }

    return false;
}

// Alternative: Manual provider addition
async function addKimiProviderManually(apiKey = '') {
    console.log('🔧 Manually adding Kimi provider...');

    const plugin = app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.log('❌ FlowAI plugin not found');
        return false;
    }

    const settings = plugin.settings;

    // Create Kimi provider configuration
    const kimiProvider = {
        id: 'kimi-' + Date.now(),
        name: 'Kimi',
        type: 'kimi',
        apiKey: apiKey,
        baseUrl: 'https://api.moonshot.cn/v1',
        models: [
            {
                id: 'kimi-k2-turbo-preview',
                name: 'Kimi K2 Turbo 预览版',
                type: 'text',
                contextLength: 128000,
                supportsImages: false,
                supportsStreaming: true,
                maxTokens: 4000
            }
        ],
        enabled: true,
        isCustom: false
    };

    console.log('Creating Kimi provider with configuration:');
    console.log('- Name:', kimiProvider.name);
    console.log('- Type:', kimiProvider.type);
    console.log('- Enabled:', kimiProvider.enabled);
    console.log('- Models:', kimiProvider.models.length);

    // Add to settings
    settings.providers.push(kimiProvider);

    try {
        await plugin.saveSettings();
        console.log('✅ Kimi provider added successfully!');
        return true;
    } catch (error) {
        console.log('❌ Failed to add Kimi provider:', error);
        return false;
    }
}

// Debug function to show exactly what's happening
function debugProviderStates() {
    console.log('🔍 Debug: Provider State Analysis');
    console.log('='.repeat(40));

    const plugin = app.plugins.plugins['flowai-plugin'];
    if (!plugin) {
        console.log('❌ FlowAI plugin not found');
        return;
    }

    const settings = plugin.settings;
    const allProviders = settings.providers;

    console.log('\n📊 Provider State Matrix:');
    console.log('Provider Name | Type | Enabled | ID | Status');
    console.log('-'.repeat(60));

    allProviders.forEach((p, i) => {
        const status = p.enabled ? '✅ ACTIVE' : '❌ DISABLED';
        const isKimi = p.type === 'kimi' ? ' 🎯' : '';
        console.log(`${p.name.padEnd(12)} | ${p.type.padEnd(6)} | ${p.enabled.toString().padEnd(7)} | ${p.id.substring(0, 8)}... | ${status}${isKimi}`);
    });

    console.log('\n🎯 Key Findings:');
    const enabledCount = allProviders.filter(p => p.enabled).length;
    const kimiCount = allProviders.filter(p => p.type === 'kimi').length;
    const enabledKimiCount = allProviders.filter(p => p.type === 'kimi' && p.enabled).length;

    console.log(`- Total providers: ${allProviders.length}`);
    console.log(`- Enabled providers: ${enabledCount}`);
    console.log(`- Kimi providers: ${kimiCount}`);
    console.log(`- Enabled Kimi providers: ${enabledKimiCount}`);

    if (kimiCount > 0 && enabledKimiCount === 0) {
        console.log('\n🚨 ISSUE IDENTIFIED: Kimi providers exist but are disabled!');
        console.log('💡 SOLUTION: Run fixKimiProviderIssue() to enable them');
    } else if (kimiCount === 0) {
        console.log('\n🚨 ISSUE IDENTIFIED: No Kimi provider found!');
        console.log('💡 SOLUTION: Add Kimi provider through settings or run addKimiProviderManually()');
    } else if (enabledKimiCount > 0) {
        console.log('\n✅ SUCCESS: Kimi providers are properly configured!');
        console.log('🎯 Test with @ symbol - both providers should appear');
    }
}

// Export functions for console use
console.log('\n' + '='.repeat(60));
console.log('🚀 FlowAI Kimi Provider Fix Tool Ready!');
console.log('='.repeat(60));
console.log('');
console.log('Available functions:');
console.log('- fixKimiProviderIssue() - Auto-diagnose and fix Kimi issue');
console.log('- addKimiProviderManually(apiKey) - Manually add Kimi provider');
console.log('- debugProviderStates() - Show detailed provider analysis');
console.log('');
console.log('💡 Quick start: Run fixKimiProviderIssue() to begin');
console.log('='.repeat(60));

// Run initial diagnosis
setTimeout(() => {
    console.log('\n📋 Initial State:');
    debugProviderStates();
}, 100);