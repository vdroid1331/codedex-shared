const test = require('node:test');
const assert = require('node:assert');

const { createAttemptSchema, designToText, drawingToText, fitsKind, questionSchema } = require('../dist/cjs/contracts/index.js');

const box = (id, text) => [{ id, type: 'rectangle' }, { id: `${id}-text`, type: 'text', containerId: id, text }];
const arrow = (id, from, to) => ({ id, type: 'arrow', startBinding: from && { elementId: from }, endBinding: to && { elementId: to } });
const draw = (...shapes) => JSON.stringify(shapes.flat());

test('a drawing is read as boxes, arrows with names, and notes', () => {
    const text = drawingToText(draw(
        box('a', 'Load\nbalancer'), box('b', 'Cache'), { id: 'c', type: 'ellipse' }, { id: 'n', type: 'text', text: 'Reads first' }, { id: 't', type: 'text', text: 'User' },
        arrow('1', 'a', 'b'), { id: 'l', type: 'text', containerId: '1', text: 'get' }, arrow('2', 'b', 'c'), arrow('3', 't', 'a'), arrow('4', 'a', null),
        { id: 'x', type: 'text', text: 'Gone', isDeleted: true }
    ));
    assert.deepStrictEqual(text.split('\n'), ['Boxes: Load balancer, Cache', 'Load balancer -> Cache (get)', 'Cache -> a shape without a name', 'User -> Load balancer', 'Note: Reads first']);
});

test('a drawing that is none has no text, and a huge one is cut off', () => {
    for(const wrong of ['', '{', '{}', '[null, 1, {"type":"text","text":5}]']) assert.strictEqual(drawingToText(wrong), '');
    assert.strictEqual(drawingToText(draw(Array.from({ length: 999 }, (_, i) => ({ id: `${i}`, type: 'text', text: 'x' })))).split('\n').length, 150);
});

test('a design as text has its steps in order, without the empty ones', () => {
    const answer = { type: 'design', texts: { tradeOffs: 'Slow writes', requirements: ' Short links ', api: ' ' }, estimates: [null, 40], drawing: draw(box('a', 'App')) };
    assert.strictEqual(designToText(answer, [{ text: 'a', unit: '' }, { text: 'Writes?', unit: 'per second' }]), 'Requirements:\nShort links\n\nEstimates:\nWrites? 40 per second\n\nDrawing:\nBoxes: App\n\nTrade-offs:\nSlow writes');
});

test('a design needs something in it, and is a written kind of question', () => {
    const problemId = 'a'.repeat(24);
    const send = answer => createAttemptSchema.safeParse({ problemId, answer: { type: 'design', texts: {}, estimates: [null], ...answer } }).success;
    assert.deepStrictEqual([send({}), send({ texts: { api: ' ' } }), send({ estimates: [0] }), send({ texts: { data: 'a' } }), send({ drawing: '[]' })], [false, false, true, true, true]);
    const question = questionSchema.parse({ type: 'design', estimates: [{ text: 'How many?' }], checklist: [] });
    assert.deepStrictEqual([fitsKind('written', question), fitsKind('choice', question), fitsKind('code', question)], [true, false, false]);
});
