const test = require('node:test');
const assert = require('node:assert');

const { loopRoundSchema, scoreLoop, scoreLoopRound, startLoopSchema } = require('../dist/cjs/contracts/index.js');

test('a round has questions, problems or both, but not too many', () => {
    const round = { title: 'Assessment', text: '', minutes: 90 };
    const isFine = fields => loopRoundSchema.safeParse({ ...round, ...fields }).success;
    assert.ok(!isFine({}));
    assert.ok(isFine({ questions: [{ tag: 'Aptitude', count: 20 }], problems: { kind: 'coding', count: 2 } }));
    assert.ok(!isFine({ questions: [{ tag: 'Aptitude', count: 30 }, { tag: 'Logic', count: 21 }] }));
    assert.ok(!isFine({ problems: { kind: 'coding', count: 5 } }));
    assert.ok(!startLoopSchema.safeParse({ slug: '../sde-1' }).success);
});

test('the score of a loop leaves out what nothing can judge', () => {
    const score = { marks: -2, maxMarks: 20, right: 2, wrong: 4, skipped: 14 };
    assert.strictEqual(scoreLoopRound({ test: { score }, interview: { score: 80 } }), 40);
    assert.strictEqual(scoreLoopRound({ test: { score: { ...score, marks: 15 } } }), 75);
    assert.strictEqual(scoreLoopRound({ interview: {} }), undefined);
    assert.strictEqual(scoreLoop([{ score: 40 }, { score: 75 }, {}]), 58);
    assert.strictEqual(scoreLoop([{}]), undefined);
});
