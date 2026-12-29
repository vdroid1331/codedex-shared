const test = require('node:test');
const assert = require('node:assert');

const contracts = require('codedex-shared/contracts');

const CONTEST = {
    title: 'Weekly 1', baseVersion: 1, description: '', startsAt: '2027-01-01T10:00:00.000Z', durationMinutes: 90, freezeMinutes: 15, penaltyMinutes: 5,
    isRated: true, problems: [{ problemId: 'a'.repeat(24), points: 100 }]
};

test('a contest has each problem once, and freezes only a part of it', () => {
    const accepts = changes => contracts.saveContestSchema.safeParse({ ...CONTEST, ...changes }).success;
    assert.ok(accepts({}));
    assert.deepStrictEqual([
        accepts({ problems: [...CONTEST.problems, ...CONTEST.problems] }), accepts({ freezeMinutes: 90 }), accepts({ startsAt: 'tomorrow' }), accepts({ durationMinutes: 0 })
    ], [false, false, false, false]);
});

test('nobody is disqualified without a reason', () => {
    const accepts = body => contracts.decideMatchSchema.safeParse(body).success;
    assert.deepStrictEqual([accepts({ disqualify: [] }), accepts({ disqualify: ['a'] }), accepts({ disqualify: ['a'], reason: 'Copied' })], [true, false, true]);
});

test('a submission and a run can be for a contest', () => {
    const body = { problemId: 'p', code: 'c', language: 'CPP', contestId: 'b'.repeat(24) };
    assert.strictEqual(contracts.createSubmissionSchema.parse(body).contestId, body.contestId);
    assert.strictEqual(contracts.createRunSchema.parse(body).contestId, body.contestId);
});
