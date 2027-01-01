const test = require('node:test');
const assert = require('node:assert');

const { ARTICLE_TOPICS, saveKnownSchema, saveReadSchema } = require('codedex-shared/contracts');

test('progress is yes or no, and nothing else', () => {
    assert.ok(saveReadSchema.safeParse({ isRead: false }).success);
    assert.ok(saveKnownSchema.safeParse({ isKnown: true }).success);
    for(const wrong of [{}, { isRead: 'true', isKnown: 1 }]) {
        assert.ok(!saveReadSchema.safeParse(wrong).success && !saveKnownSchema.safeParse(wrong).success, JSON.stringify(wrong));
    }
    assert.strictEqual(new Set(ARTICLE_TOPICS).size, ARTICLE_TOPICS.length);
});
