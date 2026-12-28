import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { INTERNAL_KEY_HEADER, REQUEST_ID_HEADER } from '../contracts/constants.js';
import { toErrorResponse, UnauthorizedError } from './errors.js';
import { checkHealth, HealthChecks } from './health.js';
import { Logger, toRequestId, withRequestId } from './logger.js';

// Node's own types, so that this works with every version of Express
type Next = (error?: unknown) => void;

function sendJson(res: ServerResponse, statusCode: number, body: unknown) {
    res.statusCode = statusCode;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
}

/** Gives every request an id and logs how it went. Goes before everything else. */
export function requestLogger(logger: Logger) {
    return (req: IncomingMessage, res: ServerResponse, next: Next) => {
        const id = toRequestId(req.headers[REQUEST_ID_HEADER]);
        const startedAt = performance.now();
        const path = (req.url ?? '').split('?')[0];
        res.setHeader(REQUEST_ID_HEADER, id);
        withRequestId(id, () => {
            res.on('finish', () => {
                if(path === '/health') return; // asked for every few seconds
                logger.info({ method: req.method, path, status: res.statusCode, ms: Math.round(performance.now() - startedAt), requestId: id }, 'request');
            });
            next();
        });
    };
}

/** Lets only our own services through. */
export function requireInternalKey(key: string) {
    const expected = Buffer.from(key);
    return (req: IncomingMessage, _res: ServerResponse, next: Next) => {
        const given = Buffer.from(String(req.headers[INTERNAL_KEY_HEADER] ?? ''));
        const allowed = expected.length > 0 && given.length === expected.length && timingSafeEqual(given, expected);
        next(allowed ? undefined : new UnauthorizedError());
    };
}

export function healthHandler(checks: HealthChecks) {
    return async (_req: IncomingMessage, res: ServerResponse) => {
        const { statusCode, body } = await checkHealth(checks);
        sendJson(res, statusCode, body);
    };
}

/** Goes after everything else. Express recognizes it by its four parameters. */
export function errorHandler(logger: Logger) {
    return (error: unknown, _req: IncomingMessage, res: ServerResponse, next: Next) => {
        const { statusCode, body, unexpected } = toErrorResponse(error);
        if(unexpected) logger.error({ err: error }, 'request failed');
        if(res.headersSent) return next(error);
        sendJson(res, statusCode, body);
    };
}
