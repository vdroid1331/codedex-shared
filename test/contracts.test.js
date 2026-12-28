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

test('a submission job names its problem, or has the tests like before 1.1', () => {
    const rest = { ...job, testCases: undefined };
    assert.ok(contracts.submissionJobSchema.safeParse({ ...rest, problemId: 'p', problemVersion: 'v' }).success);
    assert.ok(contracts.submissionJobSchema.safeParse(job).success);
    assert.ok(!contracts.submissionJobSchema.safeParse(rest).success);
});

test('problems are compared exactly unless they say otherwise', () => {
    const { checker, limits } = contracts.judgingDataSchema.parse({ version: 'v', testCases: job.testCases });
    assert.deepStrictEqual([checker, limits], [{ type: 'exact' }, {}]);
    assert.strictEqual(contracts.checkerSchema.parse({ type: 'float' }).tolerance, 1e-6);
    assert.ok(!contracts.checkerSchema.safeParse({ type: 'custom' }).success);
});

test('only verdicts are final', () => {
    assert.deepStrictEqual(contracts.SUBMISSION_STATUSES.filter(status => !contracts.isJudged(status)), ['PENDING', 'RUNNING']);
});

test('works as an ES module too', async () => {
    const { LANGUAGES } = await import('codedex-shared/contracts');
    assert.deepStrictEqual(LANGUAGES, contracts.LANGUAGES);
});

test('a submission in a list has no message or code', () => {
    const details = { submissionId: 's', problemId: 'p', language: 'CPP', status: 'AC', message: 'm', code: 'c', createdAt: '2026-01-01T00:00:00.000Z' };
    assert.deepStrictEqual(contracts.submissionDetailsSchema.parse(details), details);
    const summary = contracts.submissionSummarySchema.parse(details);
    assert.ok(!('code' in summary) && !('message' in summary));
});
