import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import pino from 'pino';

import { hideSecrets } from './secrets.js';

const requestIds = new AsyncLocalStorage<string>();

/** The id of the request or job being handled, if any. */
export const currentRequestId = () => requestIds.getStore();

/** Everything logged by `action`, or by what it calls, carries the id. */
export const withRequestId = <T>(id: string | undefined, action: () => T): T => requestIds.run(id ?? randomUUID(), action);

/** Accepts an id from another service, but nothing that could mess up the logs. */
export function toRequestId(header: unknown): string {
    return typeof header === 'string' && /^[\w-]{8,64}$/.test(header) ? header : randomUUID();
}

/** Writes one JSON object per line to stdout, without passwords, keys and tokens. LOG_LEVEL sets how much is logged. */
export function createLogger(service: string, destination?: pino.DestinationStream) {
    const options: pino.LoggerOptions = {
        level: process.env.LOG_LEVEL || 'info',
        base: { service },
        timestamp: pino.stdTimeFunctions.isoTime,
        formatters: { level: label => ({ level: label }) },
        hooks: { streamWrite: hideSecrets },
        serializers: { err: toLoggableError },
        mixin: () => {
            const requestId = currentRequestId();
            return requestId ? { requestId } : {};
        }
    };
    return destination ? pino(options, destination) : pino(options);
}

/** Leaves out extra properties: errors from HTTP clients carry headers, and so our internal key. */
function toLoggableError(error: unknown) {
    if(!(error instanceof Error)) return error;
    const { name, message, stack } = error;
    const { code } = error as { code?: unknown };
    return { name, message, stack, ...(code === undefined ? {} : { code }) };
}

export type Logger = ReturnType<typeof createLogger>;
