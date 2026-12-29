const test = require('node:test');
const assert = require('node:assert');

const contracts = require('codedex-shared/contracts');

const id = 'a'.repeat(24);
const inContest = { contestId: id, title: 'Weekly 1' };
const EXAMPLES = [
    [{ kind: 'comment', postId: id, title: 'Hello', by: 'ann' }, 'ann commented on “Hello”'],
    [{ kind: 'reply', postId: id, title: 'Hello', by: 'ann' }, 'ann replied to you in “Hello”'],
    [{ kind: 'moderation', action: 'hidden', type: 'post', postId: id, about: 'Hello' }, 'A moderator has hidden your post “Hello”'],
    [{ kind: 'moderation', action: 'shown', type: 'comment', postId: id, about: 'Hello' }, 'A moderator shows your comment “Hello” again'],
    [{ kind: 'moderation', action: 'warned', type: 'post', postId: id, about: 'Hello' }, 'A moderator has warned you about your post “Hello”'],
    [{ kind: 'contest-soon', ...inContest, startsAt: '2026-01-01T10:00:00.000Z' }, 'Weekly 1 starts soon'],
    [{ kind: 'announcement', ...inContest, text: 'Read B again' }, 'Weekly 1: Read B again'],
    [{ kind: 'disqualified', ...inContest, reason: 'Copied' }, 'You were taken out of the standings of Weekly 1: Copied'],
    [{ kind: 'disqualified', ...inContest }, 'You are back in the standings of Weekly 1'],
    [{ kind: 'rating', ...inContest, rank: 1, before: 1500, after: 1530 }, 'Your rating after Weekly 1: 1500 → 1530']
];

test('every notification has a sentence, a page and a topic', () => {
    for(const [content, text] of EXAMPLES) {
        assert.deepStrictEqual(contracts.notificationContentSchema.parse(content), content);
        const path = content.postId ? `/discuss/${id}` : `/contests/${id}`;
        const query = content.kind === 'comment' ? '?sort=new' : '';
        assert.deepStrictEqual(contracts.describeNotification(content), { text, path: path + query });
        assert.ok(contracts.NOTIFICATION_TOPICS.includes(contracts.topicOf(content)));
    }
});

test('jobs need a key and recipients', () => {
    const accepts = job => contracts.notificationJobSchema.safeParse({ key: 'k', userIds: [id], content: EXAMPLES[0][0], ...job }).success;
    assert.deepStrictEqual(
        [{}, { key: '' }, { userIds: [] }, { userIds: Array(501).fill(id) }, { content: { kind: 'x' } }].map(accepts),
        [true, false, false, false, false]
    );
});

test('what moderators do is always shown', () => {
    const settings = contracts.DEFAULT_NOTIFICATION_SETTINGS;
    const accepts = moderation => contracts.notificationSettingsSchema.safeParse({ ...settings, moderation }).success;
    assert.deepStrictEqual([accepts({ app: true, email: true }), accepts({ app: false, email: true })], [true, false]);
});
