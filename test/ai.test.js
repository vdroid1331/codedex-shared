const test = require('node:test');
const assert = require('node:assert');

const { aiFeedbackSchema, askAISchema, draftSchema, EMBEDDING_BATCH, findAISchema, rubricSchema, saveEmbeddingsSchema, saveSettingsSchema, siteSettingsSchema, DEFAULT_SETTINGS } = require('../dist/cjs/contracts/index.js');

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

test('an interview has messages with code, and feedback at the end', () => {
    const message = { kind: 'interview', interviewId: ID, problemId: ID, language: 'GO', code: '', text: ' Hi ' };
    assert.strictEqual(askAISchema.parse(message).text, 'Hi');
    for(const wrong of [{ text: '  ' }, { text: 'x'.repeat(1001) }, { interviewId: undefined }]) assert.ok(!askAISchema.safeParse({ ...message, ...wrong }).success);
    assert.deepStrictEqual(findAISchema.parse({ interviewId: ID }), { interviewId: ID, kind: 'rubric' });

    const area = { score: 3, comment: 'Fine.' };
    const rubric = { summary: 'Good.', understanding: area, problemSolving: area, coding: { score: null, comment: 'No code.' }, communication: area, strengths: [], improvements: ['Test more.'] };
    assert.ok(rubricSchema.safeParse(rubric).success);
    for(const score of [0, 6, 2.5]) assert.ok(!rubricSchema.safeParse({ ...rubric, coding: { ...area, score } }).success);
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

test('vectors come in batches that are not empty', () => {
    const item = { problemId: ID, hash: 'h', vector: [0.6, 0.8] };
    assert.ok(saveEmbeddingsSchema.safeParse({ model: 'm', items: [item] }).success);
    for(const items of [[], new Array(EMBEDDING_BATCH + 1).fill(item), [{ ...item, vector: [] }], [{ ...item, vector: [NaN, 1] }], [{ ...item, problemId: '1' }]]) {
        assert.ok(!saveEmbeddingsSchema.safeParse({ model: 'm', items }).success);
    }
});

test('settings from before there was AI still work', () => {
    const { ai, ...old } = DEFAULT_SETTINGS;
    assert.strictEqual(ai, true);
    assert.deepStrictEqual(siteSettingsSchema.parse(old), DEFAULT_SETTINGS);
    assert.strictEqual(saveSettingsSchema.parse({ ...old, ai: false }).ai, false);
});
