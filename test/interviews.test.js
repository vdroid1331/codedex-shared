const test = require('node:test');
const assert = require('node:assert');

const { createPairSchema, pairRoomIdSchema, scoreInterview, startInterviewSchema } = require('../dist/cjs/contracts/index.js');

test('an interview has one of the lengths, and up to four problems', () => {
    assert.strictEqual(startInterviewSchema.parse({ minutes: 45, count: 2 }).kind, 'coding');
    for(const wrong of [{ minutes: 44, count: 2 }, { minutes: 45, count: 0 }, { minutes: 45, count: 5 }, { minutes: 45, count: 1, company: ' ' }]) {
        assert.ok(!startInterviewSchema.safeParse(wrong).success);
    }
});

test('scores reward solving, then speed, then few wrong tries', () => {
    const score = (...problems) => scoreInterview({ minutes: 60, problems });
    assert.strictEqual(score({ tries: 1, solvedAt: 0 }), 100);
    assert.strictEqual(score({ tries: 1, solvedAt: 1800 }), 90);
    assert.strictEqual(score({ tries: 9, solvedAt: 3600 }), 70);
    assert.strictEqual(score({ tries: 3, passed: 5, total: 10 }), 15);
    assert.strictEqual(score({ tries: 0 }), 0);
    assert.strictEqual(score({ tries: 1, solvedAt: 0 }, { tries: 0 }), 50);
    assert.strictEqual(score(), 0);
});

test('a room starts with code in the language that is open', () => {
    const room = { problemId: '6'.repeat(24), language: 'PYTHON', code: { PYTHON: '', SQL: 'SELECT 1' } };
    assert.ok(createPairSchema.safeParse(room).success);
    assert.ok(!createPairSchema.safeParse({ ...room, language: 'GO' }).success);
    assert.ok(!createPairSchema.safeParse({ ...room, code: { ...room.code, COBOL: '' } }).success);
    assert.ok(!pairRoomIdSchema.safeParse('../other').success);
});
