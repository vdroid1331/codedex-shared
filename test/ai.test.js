const test = require('node:test');
const assert = require('node:assert');

const { aiFeedbackSchema, askAISchema, saveSettingsSchema, siteSettingsSchema, DEFAULT_SETTINGS } = require('../dist/cjs/contracts/index.js');

const ID = '6'.repeat(24);

test('hints are for code, the rest is for submissions', () => {
    assert.ok(askAISchema.safeParse({ kind: 'explain', submissionId: ID }).success);
    assert.ok(askAISchema.safeParse({ kind: 'hints', problemId: ID, language: 'GO', code: '' }).success);
    for(const wrong of [{ kind: 'explain', problemId: ID }, { kind: 'verdict', submissionId: ID }, { kind: 'review', submissionId: '../1' },
        { kind: 'hints', problemId: ID, language: 'GO', code: 'x'.repeat(20001) }]) {
        assert.ok(!askAISchema.safeParse(wrong).success);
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
