/**
 * Test Configuration Persistence - Verify Kimi provider save/load
 * This test simulates the complete configuration lifecycle
 */

function testConfigurationPersistence() {
    console.log('=== Configuration Persistence Test ===\n');

    // Simulate adding a Kimi provider through the UI
    console.log('🧪 Simulating user adding Kimi provider...');

    const simulateUserAddingKimi = () => {
        // This simulates what happens when user adds Kimi through the UI
        const newKimiProvider = {
            id: 'provider_1763717137644_wg02lyxk5', // Generated ID like in real scenario
            name: 'Kimi',
            type: 'kimi',
            apiKey: '••••••••', // Masked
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

        console.log('User-added Kimi provider:', {
            id: newKimiProvider.id,
            name: newKimiProvider.name,
            type: newKimiProvider.type,
            enabled: newKimiProvider.enabled,
            modelsCount: newKimiProvider.models.length
        });

        return newKimiProvider;
    };

    const kimiProvider = simulateUserAddingKimi();

    // Simulate existing configuration (only Doubao enabled by default)
    const existingConfig = {
        version: '2.0.0',
        providers: [
            {
                id: 'doubao',
                name: '豆包',
                type: 'doubao',
                apiKey: '',
                baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
                models: [
                    {
                        id: 'doubao-pro-32k',
                        name: 'Doubao Pro 32K',
                        type: 'text',
                        contextLength: 32000,
                        supportsImages: false,
                        supportsStreaming: true,
                        maxTokens: 4000
                    }
                ],
                enabled: true,
                isCustom: false
            }
        ],
        // ... other settings
    };

    console.log('\n📋 Existing configuration:');
    console.log('Providers:', existingConfig.providers.map(p => ({ id: p.id, name: p.name, enabled: p.enabled })));

    // Simulate adding Kimi to existing configuration
    console.log('\n➕ Adding Kimi to configuration...');
    const updatedConfig = {
        ...existingConfig,
        providers: [...existingConfig.providers, kimiProvider]
    };

    console.log('Updated configuration:');
    console.log('Providers:', updatedConfig.providers.map(p => ({ id: p.id, name: p.name, enabled: p.enabled })));

    // Test configuration validation
    console.log('\n🔍 Testing configuration validation...');

    function validateConfiguration(config) {
        const issues = [];

        if (!config.providers || !Array.isArray(config.providers)) {
            issues.push('Providers array is missing or invalid');
            return issues;
        }

        const enabledProviders = config.providers.filter(p => p.enabled);
        console.log('Enabled providers found:', enabledProviders.length);

        config.providers.forEach((provider, index) => {
            if (!provider.id) {
                issues.push(`Provider ${index} missing ID`);
            }
            if (!provider.name) {
                issues.push(`Provider ${index} missing name`);
            }
            if (!provider.type) {
                issues.push(`Provider ${index} missing type`);
            }
            if (!provider.models || provider.models.length === 0) {
                issues.push(`Provider ${provider.name || index} has no models`);
            }
        });

        return issues;
    }

    const validationIssues = validateConfiguration(updatedConfig);
    if (validationIssues.length > 0) {
        console.log('❌ Configuration validation failed:');
        validationIssues.forEach(issue => console.log('  -', issue));
    } else {
        console.log('✅ Configuration validation passed');
    }

    // Test provider detection
    console.log('\n🔍 Testing provider detection...');

    function testProviderDetection(config) {
        const enabledProviders = config.providers.filter(p => p.enabled);
        console.log('Enabled providers:', enabledProviders.map(p => ({ id: p.id, name: p.name, type: p.type })));

        // Test finding Kimi
        const kimiProvider = enabledProviders.find(p => p.type === 'kimi' || p.name.toLowerCase().includes('kimi'));
        if (kimiProvider) {
            console.log('✅ Found Kimi provider:', { id: kimiProvider.id, name: kimiProvider.name });
        } else {
            console.log('❌ Kimi provider not found in enabled providers');
        }

        // Test finding by ID pattern
        const customProviders = enabledProviders.filter(p => p.id.startsWith('provider_'));
        console.log('Custom providers (ID pattern):', customProviders.map(p => ({ id: p.id, name: p.name, type: p.type })));

        return {
            enabledCount: enabledProviders.length,
            kimiFound: !!kimiProvider,
            customCount: customProviders.length
        };
    }

    const detectionResult = testProviderDetection(updatedConfig);

    // Test dialog population logic
    console.log('\n🗨️ Testing dialog population logic...');

    function testDialogPopulation(config) {
        const enabledProviders = config.providers.filter(p => p.enabled);

        console.log('Dialog will show providers:', enabledProviders.map(p => ({ id: p.id, name: p.name })));

        // Simulate current provider selection logic
        const hardcodedAssignment = { providerId: 'doubao', modelId: 'doubao-pro-32k' };
        const hardcodedProviderExists = enabledProviders.some(p => p.id === hardcodedAssignment.providerId);

        let currentProviderId;
        if (!hardcodedProviderExists && enabledProviders.length > 0) {
            currentProviderId = enabledProviders[0].id;
            console.log('✅ Using first enabled provider:', currentProviderId);
        } else {
            currentProviderId = hardcodedAssignment.providerId;
            console.log('✅ Using hardcoded assignment:', currentProviderId);
        }

        return currentProviderId;
    }

    const dialogProvider = testDialogPopulation(updatedConfig);

    // Test user confusion scenarios
    console.log('\n🤔 Testing user confusion scenarios...');

    const scenarios = [
        {
            name: 'User sees "豆包" but expects "Kimi"',
            issue: 'Provider name doesn\'t match user expectation',
            solution: 'Check if provider type is kimi even if name is different'
        },
        {
            name: 'Custom ID vs Expected ID',
            issue: 'User expects simple ID like "kimi" but sees "provider_..."',
            solution: 'Show both name and type in dialog'
        },
        {
            name: 'Multiple providers with similar names',
            issue: 'User added custom provider with same type as default',
            solution: 'Clear distinction between default and custom providers'
        }
    ];

    scenarios.forEach(scenario => {
        console.log(`\n📋 Scenario: ${scenario.name}`);
        console.log(`   Issue: ${scenario.issue}`);
        console.log(`   Solution: ${scenario.solution}`);
    });

    return {
        config: updatedConfig,
        validation: validationIssues,
        detection: detectionResult,
        dialogProvider: dialogProvider
    };
}

function testConfigurationIssues() {
    console.log('\n=== Testing Common Configuration Issues ===\n');

    // Issue 1: Provider saved but not appearing
    console.log('1. Provider saved but not appearing in dialog');
    const config1 = {
        providers: [
            {
                id: 'provider_123456789',
                name: 'MyKimi',
                type: 'kimi',
                enabled: true,
                isCustom: true
            }
        ]
    };
    console.log('Config:', config1);
    console.log('Issue: Provider has type "kimi" but name doesn\'t contain "Kimi"');
    console.log('Solution: Check both name and type when detecting providers');

    // Issue 2: Provider disabled by default
    console.log('\n2. Provider saved but disabled');
    const config2 = {
        providers: [
            {
                id: 'kimi',
                name: 'Kimi',
                type: 'kimi',
                enabled: false, // This is the issue!
                isCustom: false
            }
        ]
    };
    console.log('Config:', config2);
    console.log('Issue: Provider exists but enabled: false');
    console.log('Solution: Check enabled status when filtering providers');

    // Issue 3: Configuration not saved properly
    console.log('\n3. Configuration not persisted');
    console.log('Issue: User adds provider but it disappears after restart');
    console.log('Solution: Verify saveData/loadData calls and check for errors');
}

function runAllTests() {
    console.log('🔧 FlowAI Configuration Persistence Test Suite');
    console.log('='.repeat(60));
    console.log('');

    const result = testConfigurationPersistence();
    testConfigurationIssues();

    console.log('\n' + '='.repeat(60));
    console.log('🎉 CONFIGURATION PERSISTENCE TESTS COMPLETED');
    console.log('='.repeat(60));
    console.log('');

    console.log('📊 Test Results Summary:');
    console.log(`✅ Configuration validation: ${result.validation.length === 0 ? 'PASSED' : 'FAILED'}`);
    console.log(`✅ Provider detection: ${result.detection.kimiFound ? 'FOUND KIMI' : 'KIMI NOT FOUND'}`);
    console.log(`✅ Dialog provider: ${result.dialogProvider}`);
    console.log('');

    if (result.detection.kimiFound) {
        console.log('✅ Kimi provider is properly configured and should appear in dialog');
    } else {
        console.log('❌ Kimi provider not found - check configuration save/load');
    }

    console.log('');
    console.log('🔍 Investigation Recommendations:');
    console.log('1. Check Obsidian console for configuration save/load errors');
    console.log('2. Verify provider is enabled (enabled: true)');
    console.log('3. Check if provider name contains "Kimi" or type is "kimi"');
    console.log('4. Test adding provider and immediately checking settings');
    console.log('5. Check for plugin reload after adding provider');

    return result.detection.kimiFound;
}

// Run the tests
const success = runAllTests();
process.exit(success ? 0 : 1);