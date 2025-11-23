/**
 * Debug script for @ symbol deletion issue
 * Analyzes the position calculation and deletion logic
 */

function simulatePositionCalculation() {
    console.log('=== @ Symbol Position Analysis ===\n');

    // Simulate the text from your log
    const text = "床前明月光，疑似地上霜.@他推开那扇吱呀作响的木门，灰尘在斜照进来的阳光里翻飞...";
    const atPosition = { line: 0, ch: 12 }; // From your log

    console.log('Original text:', JSON.stringify(text));
    console.log('Text length:', text.length);
    console.log('@ position from log:', atPosition);
    console.log('Character at that position:', text[atPosition.ch]);

    // Check if there's actually an @ symbol
    const atIndex = text.indexOf('@');
    console.log('Actual @ symbol index:', atIndex);

    if (atIndex !== -1) {
        console.log('Character at actual @ position:', text[atIndex]);
        console.log('✅ @ symbol found at correct position');
    } else {
        console.log('❌ @ symbol not found in text');
    }

    console.log('');
}

function simulateDeletionProcess() {
    console.log('=== @ Symbol Deletion Process ===\n');

    const originalText = "床前明月光，疑似地上霜.@夜色像一层湿冷的纱";
    const atPosition = { line: 0, ch: 12 };

    console.log('Before deletion:', JSON.stringify(originalText));
    console.log('@ position:', atPosition);

    // Simulate the deletion
    if (originalText[atPosition.ch] === '@') {
        const beforeAt = originalText.substring(0, atPosition.ch);
        const afterAt = originalText.substring(atPosition.ch + 1);
        const result = beforeAt + afterAt;

        console.log('Before @:', JSON.stringify(beforeAt));
        console.log('After @:', JSON.stringify(afterAt));
        console.log('After deletion:', JSON.stringify(result));
        console.log('✅ Deletion successful');
    } else {
        console.log('❌ No @ symbol at position', atPosition.ch);
        console.log('Character at position:', originalText[atPosition.ch]);
    }

    console.log('');
}

function analyzeFlowSequence() {
    console.log('=== Flow Sequence Analysis ===\n');

    console.log('Expected sequence:');
    console.log('1. User types: "床前明月光，疑似地上霜.@"');
    console.log('2. @ detected → dialog opens');
    console.log('3. AI generates content');
    console.log('4. Content inserted after @');
    console.log('5. AI operation completes');
    console.log('6. @ symbol deleted');
    console.log('7. Final result: "床前明月光，疑似地上霜.生成的内容"');

    console.log('');
    console.log('From your log, I see:');
    console.log('✅ Mode execution completed - step 5 happened');
    console.log('❌ No "Removing @ symbol" log - step 6 missing');

    console.log('');
    console.log('Possible issues:');
    console.log('1. options.position is undefined');
    console.log('2. removeAtSymbol not called');
    console.log('3. Position calculation wrong');
    console.log('');
}

function testPositionScenarios() {
    console.log('=== Position Scenario Testing ===\n');

    const scenarios = [
        {
            name: 'Normal @ at end',
            text: '床前明月光，疑似地上霜.@',
            expectedPos: 12
        },
        {
            name: 'Space before @',
            text: '床前明月光，疑似地上霜 .@',
            expectedPos: 13
        },
        {
            name: '@ in middle',
            text: '床前明月光，疑似地上霜.@测试内容',
            expectedPos: 12
        }
    ];

    scenarios.forEach(scenario => {
        console.log(`Scenario: ${scenario.name}`);
        console.log(`Text: "${scenario.text}"`);

        const actualPos = scenario.text.indexOf('@');
        console.log(`Expected position: ${scenario.expectedPos}`);
        console.log(`Actual position: ${actualPos}`);
        console.log(`Match: ${actualPos === scenario.expectedPos ? '✅' : '❌'}`);

        if (actualPos !== -1) {
            console.log(`Character check: "${scenario.text[actualPos]}"`);
        }
        console.log('');
    });
}

function suggestFix() {
    console.log('=== Suggested Fix ===\n');

    console.log('1. Add detailed logging to track the exact flow:');
    console.log('   - Log when removeAtSymbol is called');
    console.log('   - Log the exact position being passed');
    console.log('   - Log the character at that position');

    console.log('\n2. Verify the position is being passed correctly:');
    console.log('   - Check if options.position exists');
    console.log('   - Verify the position contains correct line/ch values');

    console.log('\n3. Add error handling:');
    console.log('   - Handle cases where @ symbol is not found');
    console.log('   - Add fallback deletion logic');

    console.log('\n4. Test edge cases:');
    console.log('   - Multiple @ symbols');
    console.log('   - @ at line start/end');
    console.log('   - Empty lines');
}

// Run all tests
console.log('🔍 FlowAI @ Symbol Deletion Debug Analysis');
console.log('='.repeat(50));
console.log('');

simulatePositionCalculation();
simulateDeletionProcess();
analyzeFlowSequence();
testPositionScenarios();
suggestFix();

console.log('='.repeat(50));
console.log('🎯 Analysis complete - ready to implement fix');