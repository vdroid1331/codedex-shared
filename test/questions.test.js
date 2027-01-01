const test = require('node:test');
const assert = require('node:assert');

const {
    answerSchema, createAttemptSchema, importQuestionsSchema, problemContentSchema, questionSchema, scoreAssessment, startAssessmentSchema, userProgressSchema
} = require('../dist/cjs/contracts/index.js');

const CONTENT = { title: 'A', slug: 'a', difficulty: 'easy', tags: [], description: 'text', codeStubs: [], solutions: [] };
const OPTIONS = { type: 'options', options: [{ text: 'yes', isRight: true }, { text: 'no' }] };
const WRITTEN = { type: 'written', checklist: ['Names a cause'] };

test('a problem has a question that fits its kind, and old ones still take code', () => {
    assert.strictEqual(problemContentSchema.parse(CONTENT).kind, 'code');
    assert.ok(problemContentSchema.safeParse({ ...CONTENT, kind: 'choice', question: OPTIONS }).success);
    assert.ok(problemContentSchema.safeParse({ ...CONTENT, kind: 'choice', question: { type: 'number' } }).success);
    assert.ok(problemContentSchema.safeParse({ ...CONTENT, kind: 'written', question: WRITTEN }).success);
    for(const wrong of [{ kind: 'choice' }, { kind: 'choice', question: WRITTEN }, { kind: 'written', question: OPTIONS }, { question: OPTIONS }]) {
        assert.ok(!problemContentSchema.safeParse({ ...CONTENT, ...wrong }).success, JSON.stringify(wrong));
    }
});

test('questions have safe defaults, and a limit', () => {
    assert.deepStrictEqual(questionSchema.parse(OPTIONS), { type: 'options', options: [{ text: 'yes', isRight: true }, { text: 'no', isRight: false }], hasSeveral: false, isShuffled: true });
    assert.ok(!questionSchema.safeParse({ type: 'options', options: Array(11).fill({ text: 'a' }) }).success);
    assert.ok(!questionSchema.safeParse({ type: 'number', answer: 1, tolerance: -1 }).success);
});

test('a question can name what makes its numbers, and an answer the day of the question', () => {
    assert.strictEqual(questionSchema.parse({ type: 'number', answer: 1, generator: 'two-dice' }).generator, 'two-dice');
    for(const generator of ['../secret', 'Two Dice', '']) assert.ok(!questionSchema.safeParse({ type: 'number', generator }).success, generator);
    const attempt = { problemId: 'a'.repeat(24), answer: { type: 'number', value: 1 } };
    assert.strictEqual(createAttemptSchema.parse({ ...attempt, day: '2027-01-01' }).day, '2027-01-01');
    assert.ok(createAttemptSchema.safeParse(attempt).success);
    assert.ok(!createAttemptSchema.safeParse({ ...attempt, day: 'today' }).success);
});

test('an empty answer is none', () => {
    for(const wrong of [{ type: 'options', ids: [] }, { type: 'number', value: NaN }, { type: 'number' }, { type: 'written', text: ' ' }]) {
        assert.ok(!answerSchema.safeParse(wrong).success, JSON.stringify(wrong));
    }
});

test('a timed test takes marks away only as far as it gives them', () => {
    assert.deepStrictEqual(startAssessmentSchema.parse({ count: 5, minutes: 10 }).marking, { right: 1, wrong: 0 });
    assert.ok(startAssessmentSchema.safeParse({ count: 5, minutes: 10, marking: { right: 4, wrong: 1 } }).success);
    for(const marking of [{ right: 1, wrong: 2 }, { right: 1, wrong: 0.1 }, { right: 0, wrong: 0 }]) {
        assert.ok(!startAssessmentSchema.safeParse({ count: 5, minutes: 10, marking }).success);
    }
    const results = [{ isRight: true }, { isRight: true }, { isRight: false }, {}];
    assert.deepStrictEqual(scoreAssessment(results, { right: 4, wrong: 1 }), { marks: 7, maxMarks: 16, right: 2, wrong: 1, skipped: 1 });
    assert.strictEqual(scoreAssessment([{ isRight: false }], { right: 1, wrong: 0.25 }).marks, -0.25);
});

test('a typing mistake in a file with questions is noticed', () => {
    const question = { title: 'A', difficulty: 'easy', description: 'text', question: OPTIONS };
    assert.strictEqual(importQuestionsSchema.parse({ questions: [question] }).isPublished, false);
    assert.ok(!importQuestionsSchema.safeParse({ questions: [{ ...question, explanation: 'typed wrong' }] }).success);
});

test('progress from before written answers has none', () => {
    assert.deepStrictEqual(userProgressSchema.parse({ solved: ['a'], attempted: [] }).done, []);
});

test('a page has files and tests, and its answer says which of them passed', () => {
    const page = { type: 'page', files: { js: '' }, solution: { js: 'a' }, tests: [{ name: 'Works', code: 'ok(true)' }] };
    const question = questionSchema.parse(page);
    assert.deepStrictEqual([question.library, question.setup, question.files], ['none', '', { js: '' }]);
    assert.ok(problemContentSchema.safeParse({ ...CONTENT, kind: 'page', question: page }).success);
    for(const wrong of [{ kind: 'choice', question: page }, { kind: 'page', question: OPTIONS }, { kind: 'page' }]) assert.ok(!problemContentSchema.safeParse({ ...CONTENT, ...wrong }).success);
    const answer = { type: 'page', files: { js: 'a' }, passed: [true], version: 'v' };
    assert.ok(answerSchema.safeParse(answer).success);
    for(const wrong of [{ passed: [] }, { passed: Array(21).fill(true) }, { files: { js: 'a'.repeat(20001) } }]) assert.ok(!answerSchema.safeParse({ ...answer, ...wrong }).success);
});
