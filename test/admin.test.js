const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('node:http');

const { CLASS_LANGUAGES, DEFAULT_SETTINGS, LANGUAGE_INFO, LANGUAGES, METHOD_LANGUAGES, problemContentSchema, SCRIPT_LANGUAGES, scriptStart, signatureSchema, TABLE_LANGUAGES, TABLE_STUBS, TENSOR_LANGUAGES } = require('codedex-shared/contracts');
const { checkOpen, createAuditor, createSettingsReader, requireServiceToken } = require('codedex-shared/server');

const KEY = 'only-for-tests-only-for-tests';
const CONTENT = { title: 'A', slug: 'a', difficulty: 'easy', tags: [], description: 'text', codeStubs: [], solutions: [] };

test('problems need a statement, a usable slug and each language once', () => {
    assert.deepStrictEqual(problemContentSchema.parse(CONTENT).checker, { type: 'exact' });
    const stub = { language: 'CPP' };
    for(const wrong of [{ description: ' \n' }, { slug: 'tags' }, { slug: 'a--b' }, { codeStubs: [stub, stub] }, { limits: { timeMs: 1 } }]) {
        assert.ok(!problemContentSchema.safeParse({ ...CONTENT, ...wrong }).success, JSON.stringify(wrong));
    }
});

test('settings turn things off, but maintenance leaves admins alone', () => {
    const admin = { id: 'a', sessionId: 's', permissions: ['queue:manage'], expiresAt: 0 };
    checkOpen(DEFAULT_SETTINGS, 'runs');
    const maintenance = { ...DEFAULT_SETTINGS, maintenance: true };
    checkOpen(maintenance, 'runs', admin);
    assert.throws(() => checkOpen(maintenance, 'runs', { ...admin, permissions: [] }), { statusCode: 503 });
    assert.throws(() => checkOpen({ ...DEFAULT_SETTINGS, submissions: false }, 'submissions', admin), { statusCode: 503 });
});

test('settings have defaults, and the last ones stay if Redis is gone', async () => {
    assert.deepStrictEqual(await createSettingsReader({ get: async () => null })(), DEFAULT_SETTINGS);
    assert.deepStrictEqual(await createSettingsReader({ get: async () => { throw new Error('gone'); } })(), DEFAULT_SETTINGS);
    const off = { ...DEFAULT_SETTINGS, runs: false };
    let reads = 0;
    const read = createSettingsReader({ get: async () => (reads++, JSON.stringify(off)) });
    assert.deepStrictEqual([await read(), await read(), reads], [off, off, 1]);
});

test('the auditor signs its entry, and throws if it was not written', async t => {
    const entries = [];
    let status = 200;
    const check = requireServiceToken(KEY, 'auth');
    const server = createServer((req, res) => check(req, res, error => {
        let body = '';
        req.on('data', part => body += part).on('end', () => {
            entries.push(JSON.parse(body));
            res.writeHead(error ? 401 : status).end();
        });
    }));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    const options = { url: `http://127.0.0.1:${server.address().port}`, key: KEY, logger: { error() {} } };
    const entry = { actorId: 'a', action: 'problem.save', target: 'problem:1' };
    await createAuditor(options)(entry);
    assert.deepStrictEqual(entries, [entry]);
    await assert.rejects(createAuditor({ ...options, key: 'another key another key' })(entry), { statusCode: 503 });
    status = 500;
    await assert.rejects(createAuditor(options)(entry), { statusCode: 503 });
});

test('signatures', () => {
    const signature = { name: 'twoSum', params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }], returns: 'int[]' };
    const accepts = changes => signatureSchema.safeParse({ ...signature, ...changes }).success;
    assert.ok(accepts({}) && accepts({ sortAnswer: true }) && accepts({ params: [{ name: 'root', type: 'TreeNode' }], returns: 'string[][]' }));
    for(const wrong of [
        { name: 'TwoSum' }, { name: 'two_sum' }, { name: 'delete' }, { name: 'lambda' }, { name: 'require' }, { name: 'main' }, { name: 'sort' }, { name: 'nums' }, { params: [] },
        { params: [{ name: 'a', type: 'int' }, { name: 'a', type: 'int' }] }, { params: [{ name: 'a', type: 'float' }] }, { returns: 'int[][][]' },
        { returns: 'double[]', sortAnswer: true }
    ]) assert.ok(!accepts(wrong), JSON.stringify(wrong));
});

test('every language is described', () => {
    assert.deepStrictEqual(Object.keys(LANGUAGE_INFO), [...LANGUAGES]);
    assert.deepStrictEqual([...METHOD_LANGUAGES, ...TABLE_LANGUAGES, ...SCRIPT_LANGUAGES, ...TENSOR_LANGUAGES, ...CLASS_LANGUAGES].sort(), [...LANGUAGES].sort());
    assert.deepStrictEqual(Object.keys(TABLE_STUBS), [...TABLE_LANGUAGES]);
    assert.strictEqual(scriptStart('file.txt'), String.raw`sed '$a\' > file.txt`);
});
