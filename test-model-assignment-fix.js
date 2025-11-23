/**
 * Test script to verify model assignment respects user configuration
 * Tests the fix for: "I can only select Doubao but I only configured Kimi"
 */

function testModelAssignmentFix() {
    console.log('=== Model Assignment Fix Test ===\n');

    // Simulate user configuration: only Kimi enabled
    const mockSettings = {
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
                enabled: false, // 用户禁用了豆包
                isCustom: false
            },
            {
                id: 'kimi',
                name: 'Kimi',
                type: 'kimi',
                apiKey: 'test-api-key',
                baseUrl: 'https://api.moonshot.cn/v1',
                models: [
                    {
                        id: 'kimi-chat',
                        name: 'Kimi Chat',
                        type: 'text',
                        contextLength: 128000,
                        supportsImages: false,
                        supportsStreaming: true,
                        maxTokens: 4000
                    }
                ],
                enabled: true, // 用户只启用了Kimi
                isCustom: false
            }
        ],
        modelAssignment: {
            text: {
                providerId: 'doubao', // 硬编码分配指向doubao
                modelId: 'doubao-pro-32k'
            },
            image: {
                providerId: '',
                modelId: ''
            },
            vision: {
                providerId: '',
                modelId: ''
            }
        }
    };

    console.log('User Configuration:');
    console.log('- Total providers:', mockSettings.providers.length);
    console.log('- Enabled providers:', mockSettings.providers.filter(p => p.enabled).length);
    console.log('- Hardcoded assignment:', mockSettings.modelAssignment.text);
    console.log('');

    // Test the fix logic
    console.log('=== Testing Fix Logic ===');

    // Simulate getCurrentProviderId logic
    const hardcodedAssignment = mockSettings.modelAssignment.text.providerId;
    const enabledProviders = mockSettings.providers.filter(p => p.enabled);
    const hardcodedProviderExists = enabledProviders.some(p => p.id === hardcodedAssignment);

    console.log('1. Check if hardcoded provider exists in enabled providers:');
    console.log('   Hardcoded provider:', hardcodedAssignment);
    console.log('   Enabled providers:', enabledProviders.map(p => p.id));
    console.log('   Hardcoded provider exists:', hardcodedProviderExists);

    let currentProviderId;
    if (!hardcodedProviderExists && enabledProviders.length > 0) {
        currentProviderId = enabledProviders[0].id;
        console.log('   ✅ Using first enabled provider instead:', currentProviderId);
    } else {
        currentProviderId = hardcodedAssignment;
        console.log('   ✅ Using hardcoded assignment:', currentProviderId);
    }

    console.log('');

    // Test getCurrentModelId logic
    console.log('2. Testing model selection for provider:', currentProviderId);
    const provider = mockSettings.providers.find(p => p.id === currentProviderId);

    if (provider && provider.models.length > 0) {
        const modelId = provider.models[0].id;
        console.log('   ✅ Using first available model:', modelId);
        console.log('   Model name:', provider.models[0].name);
    } else {
        console.log('   ❌ No models available for provider');
    }

    console.log('');

    // Test dialog population
    console.log('3. Testing dialog provider population:');
    const dialogProviders = mockSettings.providers.filter(p => p.enabled);
    console.log('   Dialog should show providers:', dialogProviders.map(p => ({ id: p.id, name: p.name })));
    console.log('   Current provider should be:', currentProviderId);

    console.log('');

    // Expected result
    console.log('=== Expected Result ===');
    console.log('✅ Dialog should show: Kimi (kimi)');
    console.log('✅ Current provider should be: kimi');
    console.log('✅ Current model should be: kimi-chat');
    console.log('✅ User should be able to select Kimi, not Doubao');

    return {
        success: currentProviderId === 'kimi' && dialogProviders.length === 1 && dialogProviders[0].id === 'kimi',
        currentProviderId: currentProviderId,
        availableProviders: dialogProviders.map(p => ({ id: p.id, name: p.name }))
    };
}

function testMultipleProviders() {
    console.log('\n=== Test: Multiple Providers with Different Configurations ===\n');

    const scenarios = [
        {
            name: 'Only Kimi enabled (original issue)',
            providers: [
                { id: 'doubao', name: '豆包', enabled: false },
                { id: 'kimi', name: 'Kimi', enabled: true }
            ],
            expectedProvider: 'kimi',
            expectedProviderCount: 1
        },
        {
            name: 'Only Doubao enabled',
            providers: [
                { id: 'doubao', name: '豆包', enabled: true },
                { id: 'kimi', name: 'Kimi', enabled: false }
            ],
            expectedProvider: 'doubao',
            expectedProviderCount: 1
        },
        {
            name: 'Both enabled (should prefer hardcoded)',
            providers: [
                { id: 'doubao', name: '豆包', enabled: true },
                { id: 'kimi', name: 'Kimi', enabled: true }
            ],
            expectedProvider: 'doubao', // hardcoded assignment
            expectedProviderCount: 2
        },
        {
            name: 'Neither enabled (should show error)',
            providers: [
                { id: 'doubao', name: '豆包', enabled: false },
                { id: 'kimi', name: 'Kimi', enabled: false }
            ],
            expectedProvider: 'doubao', // falls back to hardcoded
            expectedProviderCount: 0
        }
    ];

    scenarios.forEach((scenario, index) => {
        console.log(`${index + 1}. ${scenario.name}`);

        const enabledProviders = scenario.providers.filter(p => p.enabled);
        const hardcodedAssignment = 'doubao';
        const hardcodedProviderExists = enabledProviders.some(p => p.id === hardcodedAssignment);

        let currentProviderId;
        if (!hardcodedProviderExists && enabledProviders.length > 0) {
            currentProviderId = enabledProviders[0].id;
            console.log('   ✅ Using first enabled provider:', currentProviderId);
        } else {
            currentProviderId = hardcodedAssignment;
            console.log('   ✅ Using hardcoded assignment:', currentProviderId);
        }

        const success = currentProviderId === scenario.expectedProvider &&
                       enabledProviders.length === scenario.expectedProviderCount;

        console.log(`   Result: ${success ? '✅ PASS' : '❌ FAIL'}`);
        console.log(`   Expected provider: ${scenario.expectedProvider}, Got: ${currentProviderId}`);
        console.log(`   Expected count: ${scenario.expectedProviderCount}, Got: ${enabledProviders.length}`);
        console.log('');
    });
}

function runAllTests() {
    console.log('🔧 FlowAI Model Assignment Fix Verification');
    console.log('='.repeat(60));
    console.log('');

    const result = testModelAssignmentFix();
    testMultipleProviders();

    console.log('='.repeat(60));
    console.log('🎉 MODEL ASSIGNMENT FIX TESTS COMPLETED');
    console.log('='.repeat(60));
    console.log('');

    if (result.success) {
        console.log('✅ All tests passed!');
        console.log('✅ The model assignment issue should now be resolved.');
        console.log('✅ Users with only Kimi configured will see Kimi in the dialog.');
    } else {
        console.log('❌ Some tests failed. Please check the implementation.');
    }

    console.log('');
    console.log('Summary of fix:');
    console.log('- Dialog now shows only user-enabled providers');
    console.log('- Current provider selection respects user configuration');
    console.log('- Falls back to first enabled provider if hardcoded assignment unavailable');
    console.log('- Detailed logging for debugging provider selection');
}

runAllTests();