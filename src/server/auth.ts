import type { IncomingMessage, ServerResponse } from 'node:http';

import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey, SignJWT } from 'jose';

import type { Permission } from '../contracts/auth.js';
import { SERVICE_TOKEN_HEADER } from '../contracts/constants.js';
import { ForbiddenError, ServiceUnavailableError, UnauthorizedError } from './errors.js';

/** How the auth service signs access tokens, and what everyone else expects. */
export const ACCESS_TOKEN = { algorithm: 'EdDSA', issuer: 'codedex-auth', audience: 'codedex', seconds: 15 * 60 } as const;

/**
 * Access tokens can't be taken back, so the auth service writes these keys to Redis when it has
 * to. They only have to stay for as long as tokens from before live.
 */
export const revocationKeys = {
    /** Tokens with a lower version are refused: after a suspension, a new role or a new password */
    minVersion: (userId: string) => `auth:min-version:${userId}`,
    /** Set when this login was ended */
    endedSession: (sessionId: string) => `auth:ended-session:${sessionId}`
};

export type AuthUser = {
    id: string;
    /** Missing in tokens from before version 1.5 */
    username?: string;
    sessionId: string;
    permissions: readonly string[];
    /** When the token runs out, in milliseconds since 1970 */
    expiresAt: number;
};

type RedisReader = { mget(...keys: string[]): Promise<(string | null)[]> };

type AuthenticatorOptions = {
    /** Address of the auth service's /.well-known/jwks.json, or the keys themselves */
    keys: string | JWTVerifyGetKey;
    redis: RedisReader;
};

const REDIS_TIMEOUT_MS = 2000;

export type Authenticate = (authorization: string | undefined) => Promise<AuthUser>;

/**
 * Returns a function that takes an Authorization header and returns the user, or throws. Each
 * service checks tokens itself, so getting around the gateway doesn't help anyone.
 */
export function createAuthenticator({ keys, redis }: AuthenticatorOptions): Authenticate {
    const getKey = typeof keys === 'string' ? createRemoteJWKSet(new URL(keys)) : keys;

    return async authorization => {
        const token = authorization?.match(/^Bearer ([\w.-]+)$/i)?.[1];
        if(!token) throw new UnauthorizedError('Please log in');

        const payload = await verify(token, getKey);
        const { sub, sid, ver, name, permissions, exp } = payload;
        if(typeof sub !== 'string' || typeof sid !== 'string' || typeof ver !== 'number' || !Array.isArray(permissions)) {
            throw new UnauthorizedError('Please log in');
        }

        const [minVersion, ended] = await readRevocations(redis, sub, sid);
        if(ended !== null || (minVersion !== null && ver < Number(minVersion))) {
            throw new UnauthorizedError('Please log in again');
        }
        return { id: sub, ...(typeof name === 'string' && { username: name }), sessionId: sid, permissions: permissions as string[], expiresAt: exp! * 1000 };
    };
}

async function verify(token: string, getKey: JWTVerifyGetKey) {
    try {
        const { payload } = await jwtVerify(token, getKey, {
            algorithms: [ACCESS_TOKEN.algorithm],
            issuer: ACCESS_TOKEN.issuer,
            audience: ACCESS_TOKEN.audience,
            requiredClaims: ['exp', 'sub']
        });
        return payload;
    } catch(error) {
        // Anything else means that the keys could not be fetched
        const invalid = error instanceof errors.JWTExpired || error instanceof errors.JWTClaimValidationFailed
            || error instanceof errors.JWTInvalid || error instanceof errors.JWSInvalid
            || error instanceof errors.JWSSignatureVerificationFailed || error instanceof errors.JWKSNoMatchingKey
            || error instanceof errors.JOSEAlgNotAllowed || error instanceof errors.JOSENotSupported;
        throw invalid ? new UnauthorizedError('Please log in again') : new ServiceUnavailableError('login');
    }
}

/** If Redis can't say whether a token was taken back, nobody gets in. */
async function readRevocations(redis: RedisReader, userId: string, sessionId: string) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), REDIS_TIMEOUT_MS);
    });
    try {
        return await Promise.race([redis.mget(revocationKeys.minVersion(userId), revocationKeys.endedSession(sessionId)), timeout]);
    } catch {
        throw new ServiceUnavailableError('login');
    } finally {
        clearTimeout(timer);
    }
}

export const hasPermission = (user: AuthUser, permission: Permission) => user.permissions.includes(permission);

/** Throws unless the user has all of these permissions. */
export function checkPermissions(user: AuthUser, ...permissions: Permission[]) {
    if(!permissions.every(permission => hasPermission(user, permission))) throw new ForbiddenError();
}

type Next = (error?: unknown) => void;

/** Express middleware: only lets users with all of these permissions through, and sets `req.user`. */
export function requirePermissions(authenticate: Authenticate, ...permissions: Permission[]) {
    return (req: IncomingMessage & { user?: AuthUser }, _res: ServerResponse, next: Next) => {
        authenticate(req.headers.authorization).then(user => {
            checkPermissions(user, ...permissions);
            req.user = user;
        }).then(() => next(), next);
    };
}

/** What services call each other in the tokens below. */
export type ServiceName = 'ai' | 'auth' | 'problem' | 'socket' | 'submission';

const SERVICE_TOKEN_SECONDS = 60;
const encodeKey = (key: string) => new TextEncoder().encode(key);

/** The header for a request to `service`. The key itself never leaves this process. */
export async function serviceTokenHeader(key: string, service: ServiceName): Promise<Record<string, string>> {
    const token = await new SignJWT()
        .setProtectedHeader({ alg: 'HS256' })
        .setAudience(`internal:${service}`)
        .setIssuedAt()
        .setExpirationTime(`${SERVICE_TOKEN_SECONDS}s`)
        .sign(encodeKey(key));
    return { [SERVICE_TOKEN_HEADER]: token };
}

/** Express middleware: only lets our own services through, with a token for this service. */
export function requireServiceToken(key: string, service: ServiceName) {
    return (req: IncomingMessage, _res: ServerResponse, next: Next) => {
        const token = String(req.headers[SERVICE_TOKEN_HEADER] ?? '');
        jwtVerify(token, encodeKey(key), { algorithms: ['HS256'], audience: `internal:${service}`, requiredClaims: ['exp'], clockTolerance: 10 })
            .then(() => next(), () => next(new UnauthorizedError()));
    };
}

