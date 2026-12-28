import { z } from 'zod';

import { BadRequestError } from './errors.js';

const describe = (error: z.ZodError) =>
    error.issues.map(({ path, message }) => path.length ? `${path.join('.')}: ${message}` : message);

/** Returns the valid data without unknown fields, or throws a BadRequestError. */
export function parseBody<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
    const result = schema.safeParse(data);
    if(result.success) return result.data;
    const problems = describe(result.error);
    throw new BadRequestError(problems.join('; '), { problems });
}

/** Building blocks for loadEnv. */
export const envTypes = {
    port: (defaultPort: number) => z.coerce.number().int().min(1).max(65535).default(defaultPort),
    url: () => z.string().url(),
    /** Not checked as a URL: MongoDB allows several hosts, separated by commas */
    mongoUrl: () => z.string().regex(/^mongodb(\+srv)?:\/\/./, 'Has to start with mongodb:// or mongodb+srv://'),
    text: () => z.string(),
    count: (defaultCount: number) => z.coerce.number().int().min(1).default(defaultCount),
    /** The key our services use to call each other: openssl rand -hex 24 */
    internalKey: () => z.string().min(16)
};

/**
 * Checks the environment variables when a service starts, so that a missing one stops it
 * right away instead of causing an odd failure later. Values are never part of the error.
 */
export function loadEnv<T extends z.ZodRawShape>(shape: T, env: Record<string, string | undefined> = process.env) {
    // An empty line in .env means "not set"
    const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
    const result = z.object(shape).safeParse(filled);
    if(result.success) return result.data;
    throw new Error(`Check the environment variables (.env.example lists them):\n  ${describe(result.error).join('\n  ')}`);
}
