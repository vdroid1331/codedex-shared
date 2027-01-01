const test = require('node:test');
const assert = require('node:assert');

const { createPostSchema, saveLinksSchema } = require('codedex-shared/contracts');

const isLink = repoUrl => saveLinksSchema.safeParse({ repoUrl }).success;

test('links lead to an ordinary https address', () => {
    for(const url of ['', 'https://github.com/ann/shop', ' https://shop.example.com/a?b=c ']) assert.ok(isLink(url), url);
    for(const url of ['http://example.com', 'javascript:alert(1)', 'https://localhost/x', 'https://github.com@evil.example', 'https://ann:secret@example.com', 'example.com', `https://example.com/${'a'.repeat(300)}`]) assert.ok(!isLink(url), url);
});

test('a post about a project names it, and its author', () => {
    const isPost = fields => createPostSchema.safeParse({ kind: 'general', title: 'My shop', body: 'Look', ...fields }).success;
    assert.ok(isPost({ topic: 'project', project: 'shop' }));
    for(const fields of [{ topic: 'project' }, { project: 'shop' }, { topic: 'study', project: 'shop' }, { topic: 'project', project: 'shop', isAnonymous: true }, { topic: 'project', project: '../x' }]) assert.ok(!isPost(fields), JSON.stringify(fields));
});
