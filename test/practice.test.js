const test = require('node:test');
const assert = require('node:assert');

const contracts = require('codedex-shared/contracts');

test('badges follow from what a user did', () => {
    const badges = contracts.listBadges({ solved: 12, currentStreak: 0, longestStreak: 7, languages: ['CPP'] });
    assert.deepStrictEqual(badges.filter(({ isEarned }) => isEarned).map(({ id }) => id), ['solved-1', 'solved-10', 'streak-7']);
    const next = badges.find(({ id }) => id === 'solved-50');
    assert.deepStrictEqual([next.value, next.goal], [12, 50]);
});

test('a problem is only once in a list', () => {
    const list = { title: ' Week 1 ', baseVersion: 1, items: [{ problemId: 'a'.repeat(24), section: 'Arrays' }] };
    assert.deepStrictEqual(contracts.saveListSchema.parse(list), { ...list, title: 'Week 1', description: '', isPublic: false });
    assert.ok(!contracts.saveListSchema.safeParse({ ...list, items: [...list.items, ...list.items] }).success);
    assert.ok(!contracts.saveListSchema.safeParse({ ...list, title: ' ' }).success);
});

test('only submissions say where the user is', () => {
    const body = { problemId: 'p', code: 'c', language: 'CPP', timeZone: 'Asia/Kolkata' };
    assert.strictEqual(contracts.createSubmissionSchema.parse(body).timeZone, 'Asia/Kolkata');
    assert.ok(!('timeZone' in contracts.createRunSchema.parse(body)));
});
