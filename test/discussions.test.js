const test = require('node:test');
const assert = require('node:assert');

const contracts = require('codedex-shared/contracts');

test('questions and solutions belong to a problem, general posts do not', () => {
    const accepts = post => contracts.createPostSchema.safeParse({ title: 'Hi', body: 'Text', ...post }).success;
    const problemId = 'a'.repeat(24);
    assert.deepStrictEqual(
        [accepts({ kind: 'general' }), accepts({ kind: 'question', problemId }), accepts({ kind: 'solution', problemId, language: 'CPP' })],
        [true, true, true]
    );
    assert.deepStrictEqual([accepts({ kind: 'general', problemId }), accepts({ kind: 'question' }), accepts({ kind: 'general', body: ' \n' })], [false, false, false]);
});

test('votes and reports only take known values', () => {
    assert.deepStrictEqual([-1, 0, 1, 2, '1'].map(value => contracts.voteSchema.safeParse({ value }).success), [true, true, true, false, false]);
    assert.deepStrictEqual(contracts.createReportSchema.parse({ reason: 'spam' }), { reason: 'spam', text: '' });
    assert.deepStrictEqual(contracts.decideReportSchema.parse({ decision: 'hide' }), { decision: 'hide', warning: '' });
});
