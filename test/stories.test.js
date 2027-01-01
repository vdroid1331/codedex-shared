const assert = require('node:assert');
const { test } = require('node:test');

const { askAISchema, findAISchema, MAX_STORY_QUESTIONS, missingIn, saveStorySchema, storyToText } = require('../dist/cjs/contracts/index.js');

const ID = 'a'.repeat(24);

test('a story needs a title, and nothing else yet', () => {
    const story = saveStorySchema.parse({ title: ' The late release ', action: ' I called. ' });
    assert.deepStrictEqual(story, { title: 'The late release', situation: '', task: '', action: 'I called.', result: '', learned: '', problemIds: [] });
    assert.throws(() => saveStorySchema.parse({ title: ' ' }), /Give it a title/);
    assert.throws(() => saveStorySchema.parse({ title: 'x', problemIds: Array(MAX_STORY_QUESTIONS + 1).fill(ID) }), /at most/);
    assert.deepStrictEqual(saveStorySchema.parse({ title: 'x', problemIds: [ID, ID] }).problemIds, [ID]);
});

test('a story as text only has the parts that were written', () => {
    const story = { situation: 'We were late.', task: ' ', result: 'They waited.' };
    assert.strictEqual(storyToText(story), 'Situation: We were late.\n\nResult: They waited.');
    assert.deepStrictEqual(missingIn(story), ['task', 'action', 'learned']);
    assert.strictEqual(storyToText({}), '');
});

test('the AI can be asked about a story and a written answer', () => {
    assert.deepStrictEqual(askAISchema.parse({ kind: 'story', storyId: ID, text: 'x' }), { kind: 'story', storyId: ID });
    assert.throws(() => askAISchema.parse({ kind: 'answer', storyId: ID }));
    assert.deepStrictEqual(findAISchema.parse({ attemptId: ID }), { attemptId: ID });
});
