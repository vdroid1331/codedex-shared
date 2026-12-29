const test = require('node:test');
const assert = require('node:assert');

const { aiFeedbackSchema, askAISchema, draftSchema, findAISchema, saveSettingsSchema, siteSettingsSchema, DEFAULT_SETTINGS } = require('../dist/cjs/contracts/index.js');

const ID = '6'.repeat(24);

test('hints are for code, the rest is for submissions', () => {
    assert.ok(askAISchema.safeParse({ kind: 'explain', submissionId: ID }).success);
    assert.ok(askAISchema.safeParse({ kind: 'hints', problemId: ID, language: 'GO', code: '' }).success);
    for(const wrong of [{ kind: 'explain', problemId: ID }, { kind: 'verdict', submissionId: ID }, { kind: 'review', submissionId: '../1' },
        { kind: 'hints', problemId: ID, language: 'GO', code: 'x'.repeat(20001) }]) {
        assert.ok(!askAISchema.safeParse(wrong).success);
    }
});

test('what admins ask', () => {
    assert.ok(askAISchema.safeParse({ kind: 'tests', problemId: ID }).success);
    assert.ok(askAISchema.safeParse({ kind: 'draft', topic: 'Two pointers', difficulty: 'easy' }).success);
    assert.ok(askAISchema.safeParse({ kind: 'match', contestId: ID, matchId: ID }).success);
    for(const wrong of [{ kind: 'draft', topic: ' a ', difficulty: 'easy' }, { kind: 'draft', topic: 'Trees', difficulty: 'huge' }, { kind: 'match', matchId: ID }]) {
        assert.ok(!askAISchema.safeParse(wrong).success);
    }
    assert.deepStrictEqual(findAISchema.parse({ problemId: ID }), { problemId: ID, kind: 'hints' });
    assert.ok(!findAISchema.safeParse({ kind: 'tests' }).success);
});

test('a draft has a method that works in every language, and at least one test', () => {
    const draft = {
        title: 'Sum', difficulty: 'easy', tags: ['Math'], description: 'Add them.', editorial: '', solution: 'class Solution: pass',
        signature: { name: 'add', params: [{ name: 'a', type: 'int' }], returns: 'int' }, tests: [{ purpose: 'Zero', code: 'test(0)' }]
    };
    assert.ok(draftSchema.safeParse(draft).success);
    for(const wrong of [{ tests: [] }, { solution: '' }, { signature: { ...draft.signature, name: 'lambda' } }]) {
        assert.ok(!draftSchema.safeParse({ ...draft, ...wrong }).success);
    }
});

test('the content belongs to the kind', () => {
    const base = { id: '1', status: 'DONE', problemId: ID, createdAt: '' };
    const content = { summary: 'a', cause: 'b', line: null, nextStep: 'c' };
    assert.ok(aiFeedbackSchema.safeParse({ ...base, kind: 'explain', content }).success);
    assert.ok(!aiFeedbackSchema.safeParse({ ...base, kind: 'review', content }).success);
});

test('settings from before there was AI still work', () => {
    const { ai, ...old } = DEFAULT_SETTINGS;
    assert.strictEqual(ai, true);
    assert.deepStrictEqual(siteSettingsSchema.parse(old), DEFAULT_SETTINGS);
    assert.strictEqual(saveSettingsSchema.parse({ ...old, ai: false }).ai, false);
});
