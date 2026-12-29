import { type AuditEntry } from '../contracts/admin.js';
import { REQUEST_ID_HEADER } from '../contracts/constants.js';
import { serviceTokenHeader } from './auth.js';
import { ServiceUnavailableError } from './errors.js';
import { currentRequestId, type Logger } from './logger.js';

type AuditorOptions = {
    /** Address of the auth service, which keeps the log */
    url: string;
    /** INTERNAL_API_KEY */
    key: string;
    logger: Logger;
};

/**
 * Returns a function that records what an admin is about to do. Call it before the change: if it
 * can't be recorded, this throws, and the change must not happen.
 */
export function createAuditor({ url, key, logger }: AuditorOptions) {
    return async (entry: AuditEntry) => {
        try {
            const requestId = currentRequestId();
            const response = await fetch(`${url}/internal/audit-logs`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    ...await serviceTokenHeader(key, 'auth'),
                    ...(requestId && { [REQUEST_ID_HEADER]: requestId })
                },
                body: JSON.stringify(entry),
                signal: AbortSignal.timeout(5000)
            });
            if(!response.ok) throw new Error(`The auth service answered ${response.status}`);
        } catch(error) {
            logger.error({ err: error, action: entry.action, target: entry.target }, 'could not write to the audit log');
            throw new ServiceUnavailableError('audit log');
        }
    };
}
