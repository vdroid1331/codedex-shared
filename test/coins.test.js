const test = require('node:test');
const assert = require('node:assert');

const { buyItemSchema, coinJobSchema, coinsFor, describeCoins } = require('codedex-shared/contracts');

const contest = (rank, participants) => ({ kind: 'contest', contestId: 'a'.repeat(24), title: 'Weekly 1', rank, participants });

test('what coins are earned with and spent on', () => {
    const amounts = [{ kind: 'visit', date: '2026-01-01' }, { kind: 'daily', date: '2026-01-01' }, { kind: 'premium-month' }, { kind: 'missed-day', date: '2026-01-01' }].map(coinsFor);
    assert.deepStrictEqual(amounts, [1, 10, -2000, -50]);
    assert.deepStrictEqual([contest(1, 9), contest(1, 10), contest(3, 10), contest(4, 10)].map(coinsFor), [5, 205, 55, 5]);
    assert.strictEqual(describeCoins({ kind: 'daily', date: '2026-01-02' }), 'Daily problem of January 2');
    assert.strictEqual(describeCoins({ kind: 'daily-month', month: '2026-01' }), 'Every daily problem in January 2026');
    assert.strictEqual(describeCoins(contest(2, 10)), 'Weekly 1, rank 2');
});

test('other services can only report daily problems and contests', () => {
    const accepts = reason => coinJobSchema.safeParse({ userId: 'u', reason }).success;
    assert.deepStrictEqual([contest(1, 10), { kind: 'daily', date: '2026-01-01' }, { kind: 'visits', date: '2026-01-01' }, { kind: 'daily', date: 'today' }].map(accepts), [true, true, false, false]);
    assert.ok(!buyItemSchema.safeParse({ item: 'missed-day' }).success);
});
