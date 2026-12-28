/** Resolves if a dependency works, rejects if it doesn't. */
export type HealthChecks = Record<string, () => Promise<unknown>>;

const TIMEOUT_MS = 2000;

/** Reports which dependencies work. Reasons are left out, because /health is public. */
export async function checkHealth(checks: HealthChecks) {
    const results = await Promise.all(Object.entries(checks).map(async ([name, check]) => {
        let timer: NodeJS.Timeout | undefined;
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
        });
        try {
            await Promise.race([check(), timeout]);
            return [name, 'ok'] as const;
        } catch {
            return [name, 'down'] as const;
        } finally {
            clearTimeout(timer);
        }
    }));
    const healthy = results.every(([, status]) => status === 'ok');
    return { statusCode: healthy ? 200 : 503, body: { status: healthy ? 'ok' : 'down', checks: Object.fromEntries(results) } };
}
