const test = require('node:test');
const assert = require('node:assert');

const contracts = require('codedex-shared/contracts');

const job = { submissionId: 's', userId: 'u', language: 'CPP', code: 'x', testCases: [{ input: '', output: '' }] };

test('a submission job is hidden unless it says otherwise', () => {
    assert.strictEqual(contracts.submissionJobSchema.parse(job).testCases[0].isSample, false);
    assert.ok(!contracts.submissionJobSchema.safeParse({ ...job, language: 'cpp' }).success);
    assert.ok(!contracts.submissionJobSchema.safeParse({ ...job, testCases: [] }).success);
});

test('unknown fields are dropped, so services can be updated one at a time', () => {
    assert.ok(!('added' in contracts.submissionJobSchema.parse({ ...job, added: 1 })));
});

test('progress needs a test number only while running', () => {
    const message = { userId: 'u', submissionId: 's' };
    assert.deepStrictEqual(contracts.progressMessageSchema.parse({ ...message, stage: 'compiling' }), { ...message, stage: 'compiling' });
    assert.ok(!contracts.progressMessageSchema.safeParse({ ...message, stage: 'running' }).success);
});

test('works as an ES module too', async () => {
    const { LANGUAGES } = await import('codedex-shared/contracts');
    assert.deepStrictEqual(LANGUAGES, contracts.LANGUAGES);
});
