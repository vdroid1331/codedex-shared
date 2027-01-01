const test = require('node:test');
const assert = require('node:assert');

const { isFilePath, MAX_WORKSPACE_FILES, saveWorkspaceSchema } = require('codedex-shared/contracts');

const isSaved = files => saveWorkspaceSchema.safeParse({ files, version: 0 }).success;

test('paths stay in the workspace', () => {
    for(const path of ['index.html', 'src/board/Card.test.jsx', 'README', '_a/b-c.d']) assert.ok(isFilePath(path), path);
    for(const path of ['', '/a', 'a/', 'a//b', '../a', 'a/../b', './a', '.env', 'a\\b', 'a b', '__proto__', 'a/__proto__', 'a'.repeat(200)]) assert.ok(!isFilePath(path), path);
});

test('a workspace has limits', () => {
    assert.ok(isSaved({ 'a.js': '', 'src/b.js': 'x' }));
    assert.ok(!isSaved({}));
    assert.ok(!isSaved({ 'src': 'x', 'src/b.js': 'x' }), 'a file and a folder');
    assert.ok(!isSaved({ 'a.js': 'x'.repeat(200_001) }));
    assert.ok(!isSaved(Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`${i}.js`, 'x'.repeat(190_000)]))), 'all together');
    assert.ok(!isSaved(Object.fromEntries(Array.from({ length: MAX_WORKSPACE_FILES + 1 }, (_, i) => [`${i}.js`, '']))));
});
