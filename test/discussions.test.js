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

test('interviews and compensation say which job they are about', () => {
    const accepts = (topic, job) => contracts.createPostSchema.safeParse({ kind: 'general', title: 'Hi', body: 'Text', topic, job }).success;
    const job = { company: 'Acme', role: 'SDE' };
    const pay = { currency: 'INR', base: 2000000 };
    assert.deepStrictEqual([accepts('career'), accepts('interview', { ...job, result: 'offer' }), accepts('compensation', { ...job, pay })], [true, true, true]);
    assert.deepStrictEqual(
        [accepts('interview'), accepts('career', job), accepts('compensation', job), accepts('interview', { ...job, pay }), accepts('compensation', { ...job, pay, result: 'offer' }), accepts(undefined, job)],
        [false, false, false, false, false, false]
    );
    assert.strictEqual(contracts.totalPay(contracts.paySchema.parse({ ...pay, stock: 5 })), 2000005);
});

test('tags are written in one way, and only general posts have a topic', () => {
    const post = { kind: 'question', problemId: 'a'.repeat(24), title: 'Hi', body: 'Text' };
    assert.deepStrictEqual(contracts.createPostSchema.parse({ ...post, tags: ['DP', ' dp ', 'Two Pointers'] }).tags, ['dp', 'two pointers']);
    assert.strictEqual(contracts.createPostSchema.safeParse({ ...post, topic: 'career' }).success, false);
    assert.strictEqual(contracts.createPostSchema.safeParse({ ...post, tags: ['a', 'b', 'c', 'd', 'e', 'f'] }).success, false);
});
