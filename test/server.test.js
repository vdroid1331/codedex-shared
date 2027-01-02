const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

const { z } = require('zod');
const shared = require('codedex-shared/server');

function memoryLogger() {
    const lines = [];
    return { lines, logger: shared.createLogger('test', { write: line => lines.push(JSON.parse(line)) }) };
}

test('loadEnv converts values and uses defaults for empty ones', () => {
    const { port, envTypes, url } = { ...shared.envTypes, envTypes: shared.envTypes };
    assert.deepStrictEqual(
        shared.loadEnv({ PORT: port(3000), OTHER: envTypes.port(1), DB: url() }, { PORT: '81', OTHER: '', DB: 'mongodb://h/x', EXTRA: 'y' }),
        { PORT: 81, OTHER: 1, DB: 'mongodb://h/x' }
    );
});

test('loadEnv lists every problem, but no values', () => {
    assert.throws(() => shared.loadEnv({ PORT: shared.envTypes.port(1), KEY: shared.envTypes.internalKey(), DB: shared.envTypes.url() }, { PORT: 'abc', KEY: 'hunter2' }),
        error => /PORT/.test(error.message) && /KEY/.test(error.message) && /DB/.test(error.message) && !/hunter2/.test(error.message));
});

test('mongoUrl accepts several hosts', () => {
    const DB = shared.envTypes.mongoUrl();
    for(const url of ['mongodb://a:1,b:2/x', 'mongodb+srv://a.b/x']) assert.strictEqual(shared.loadEnv({ DB }, { DB: url }).DB, url);
    assert.throws(() => shared.loadEnv({ DB }, { DB: 'http://a' }));
});

test('parseBody explains what is wrong', () => {
    const schema = z.object({ name: z.string() });
    assert.deepStrictEqual(shared.parseBody(schema, { name: 'a', admin: true }), { name: 'a' });
    assert.throws(() => shared.parseBody(schema, {}), { statusCode: 400, message: 'name: Invalid input: expected string, received undefined' });
    assert.throws(() => shared.parseBody(schema, undefined), { statusCode: 400 });
});

test('unexpected errors are not described to the client', () => {
    const { statusCode, body, unexpected } = shared.toErrorResponse(new Error('password is 123'));
    assert.deepStrictEqual([statusCode, unexpected], [500, true]);
    assert.doesNotMatch(JSON.stringify(body), /123/);
    assert.strictEqual(shared.toErrorResponse(new shared.NotFoundError('Problem', 1)).statusCode, 404);
    assert.strictEqual(shared.toErrorResponse(Object.assign(new Error('bad JSON'), { statusCode: 400 })).statusCode, 400);
    assert.strictEqual(shared.toErrorResponse(null).statusCode, 500);
});

test('logs carry the request id, but no headers of failed requests', () => {
    const { lines, logger } = memoryLogger();
    const error = Object.assign(new Error('failed'), { config: { headers: { 'x-internal-key': 'secret' } } });
    shared.withRequestId('request-1', () => logger.error({ err: error }, 'oops'));
    logger.info('outside');
    assert.strictEqual(lines[0].requestId, 'request-1');
    assert.strictEqual(lines[0].err.message, 'failed');
    assert.doesNotMatch(JSON.stringify(lines[0]), /secret/);
    assert.ok(!('requestId' in lines[1]));
});

test('passwords, keys and tokens never reach a log', () => {
    process.env.SOME_TEST_KEY = 'a"key-of-20-characters';
    process.env.SOME_TEST_URL = 'mongodb+srv://ann:p%40ssword-of-ann@cluster.test/x?retryWrites=true';
    try {
        const { lines, logger } = memoryLogger();
        const jwt = `eyJ${'a'.repeat(20)}.${'b'.repeat(20)}.${'c'.repeat(20)}`;
        logger.error({ err: new Error(`no answer from ${process.env.SOME_TEST_URL}`) }, 'down');
        logger.info({ key: process.env.SOME_TEST_KEY, headers: { authorization: 'Bearer abcdefgh12345678' }, path: '/login?code=1234567&state=ok', cookie: jwt }, 'p@ssword-of-ann');
        logger.info({ address: 'http://problem:3000/problems/two-sum', text: 'The key is missing' }, 'nothing to hide');
        const text = JSON.stringify(lines);
        for(const secret of ['key-of-20', 'ssword-of-ann', 'abcdefgh1234', '1234567', jwt]) assert.ok(!text.includes(secret), secret);
        assert.match(lines[0].err.message, /mongodb\+srv:\/\/\[hidden\]@cluster\.test/);
        assert.match(lines[1].path, /state=ok/);
        assert.strictEqual(lines[2].address, 'http://problem:3000/problems/two-sum');
        assert.strictEqual(lines[2].text, 'The key is missing');

        const written = [];
        const stream = { write: chunk => written.push(chunk) };
        shared.hideSecretsInOutput([stream]);
        stream.write(`could not connect to ${process.env.SOME_TEST_URL}\n`);
        assert.deepStrictEqual(written, ['could not connect to mongodb+srv://[hidden]@cluster.test/x?retryWrites=true\n']);
    } finally {
        delete process.env.SOME_TEST_KEY;
        delete process.env.SOME_TEST_URL;
    }
});

test('health is 503 if a dependency fails or hangs', async () => {
    const ok = async () => 'PONG';
    assert.deepStrictEqual(await shared.checkHealth({ redis: ok }), { statusCode: 200, body: { status: 'ok', checks: { redis: 'ok' } } });
    const { statusCode, body } = await shared.checkHealth({ redis: ok, mongo: async () => { throw new Error('x'); }, other: () => new Promise(() => {}) });
    assert.strictEqual(statusCode, 503);
    assert.deepStrictEqual(body.checks, { redis: 'ok', mongo: 'down', other: 'down' });
});

test('the middleware works together', async () => {
    const { lines, logger } = memoryLogger();
    const requireKey = shared.requireInternalKey('0123456789abcdef');
    const server = http.createServer((req, res) => {
        shared.requestLogger(logger)(req, res, () => requireKey(req, res, error => {
            if(error) return shared.errorHandler(logger)(error, req, res, () => {});
            res.end('in');
        }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/internal?token=1`;
    try {
        const refused = await fetch(url, { headers: { 'x-request-id': 'bad id\t!' } });
        assert.strictEqual(refused.status, 401);
        assert.match(refused.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
        assert.strictEqual((await fetch(url, { headers: { 'x-internal-key': 'wrong' } })).status, 401);
        const allowed = await fetch(url, { headers: { 'x-internal-key': '0123456789abcdef', 'x-request-id': 'request-1' } });
        assert.strictEqual(await allowed.text(), 'in');
        assert.strictEqual(allowed.headers.get('x-request-id'), 'request-1');
        assert.deepStrictEqual([lines[2].requestId, lines[2].path, lines[2].status], ['request-1', '/internal', 200]);
    } finally {
        server.close();
    }
});
