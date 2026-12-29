const test = require('node:test');
const assert = require('node:assert');

const { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } = require('jose');

const { registerSchema } = require('codedex-shared/contracts');
const shared = require('codedex-shared/server');

const SHARED_KEY = 'a-key-between-services';

async function setup() {
    const { publicKey, privateKey } = await generateKeyPair('EdDSA');
    const values = new Map();
    const redis = { mget: async (...keys) => keys.map(key => values.get(key) ?? null) };
    const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'k', alg: 'EdDSA' }] });
    const sign = ({ claims, expires = '5m', audience = 'codedex', key = privateKey } = {}) =>
        new SignJWT({ sid: 's', ver: 2, permissions: ['submission:create'], ...claims })
            .setProtectedHeader({ alg: 'EdDSA', kid: 'k' }).setSubject('u').setIssuer('codedex-auth')
            .setAudience(audience).setIssuedAt().setExpirationTime(expires).sign(key);
    return { authenticate: shared.createAuthenticator({ keys, redis }), sign, values };
}

const bearer = async token => `Bearer ${await token}`;

test('a valid token gives the user and permissions', async () => {
    const { authenticate, sign } = await setup();
    const user = await authenticate(await bearer(sign()));
    assert.deepStrictEqual([user.id, user.sessionId, user.permissions], ['u', 's', ['submission:create']]);
    assert.ok(!('username' in user), 'an older token');
    shared.checkPermissions(user, 'submission:create');
    assert.throws(() => shared.checkPermissions(user, 'submission:create', 'role:assign'), { statusCode: 403 });
});

test('refuses missing, expired, foreign and forged tokens', async () => {
    const { authenticate, sign } = await setup();
    const other = await setup();
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"sub":"u"}').toString('base64url')}.`;
    for(const header of [
        undefined, 'Bearer', 'Bearer x', `Bearer ${unsigned}`,
        await bearer(sign({ expires: '-1m' })), await bearer(sign({ audience: 'other' })),
        await bearer(other.sign()), await bearer(sign({ claims: { ver: 'x' } }))
    ]) {
        await assert.rejects(authenticate(header), { statusCode: 401 }, String(header));
    }
});

test('refuses tokens that were taken back, and everyone if Redis is down', async () => {
    const { authenticate, sign, values } = await setup();
    const header = await bearer(sign());
    values.set(shared.revocationKeys.minVersion('u'), '2');
    await authenticate(header);
    values.set(shared.revocationKeys.minVersion('u'), '3');
    await assert.rejects(authenticate(header), { statusCode: 401 });
    values.clear();
    values.set(shared.revocationKeys.endedSession('s'), '1');
    await assert.rejects(authenticate(header), { statusCode: 401 });

    const { publicKey } = await generateKeyPair('EdDSA');
    const down = shared.createAuthenticator({ keys: async () => publicKey, redis: { mget: async () => { throw new Error('down'); } } });
    await assert.rejects(down(header), { statusCode: 401 }); // the signature is checked first
});

test('is unavailable if the keys cannot be fetched', async () => {
    const { sign } = await setup();
    const authenticate = shared.createAuthenticator({ keys: 'http://127.0.0.1:1/jwks', redis: {} });
    await assert.rejects(authenticate(await bearer(sign())), { statusCode: 503 });
});

test('a service token only works for one service', async () => {
    const headers = await shared.serviceTokenHeader(SHARED_KEY, 'problem');
    assert.ok(!JSON.stringify(headers).includes(SHARED_KEY));
    const check = (key, service, given) => new Promise(resolve => shared.requireServiceToken(key, service)({ headers: given }, {}, error => resolve(error?.statusCode ?? 200)));
    assert.strictEqual(await check(SHARED_KEY, 'problem', headers), 200);
    assert.strictEqual(await check(SHARED_KEY, 'socket', headers), 401);
    assert.strictEqual(await check('another-key-of-services', 'problem', headers), 401);
    assert.strictEqual(await check(SHARED_KEY, 'problem', {}), 401);
});

test('registering cleans up the email and refuses weak input', () => {
    const user = { email: ' Ann@Example.com ', username: 'ann-1', password: 'long enough' };
    assert.strictEqual(registerSchema.parse(user).email, 'ann@example.com');
    for(const change of [{ email: 'ann' }, { username: 'a' }, { username: '-ann' }, { username: 'a b c' }, { password: 'short' }]) {
        assert.ok(!registerSchema.safeParse({ ...user, ...change }).success, JSON.stringify(change));
    }
});
