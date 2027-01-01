// Projects whose programs run in the sandbox of the judge, with a whole folder.
import { z } from 'zod';

import type { Language } from './constants.js';

/** What is installed, and how an admin turns it off: with the language. */
export const PROJECT_ENVIRONMENTS = {
    node: { name: 'Node.js 24, with SQLite', language: 'JAVASCRIPT' },
    python: { name: 'Python 3.12, with SQLite, NumPy, Pandas and DuckDB', language: 'PYTHON' }
} as const satisfies Record<string, { name: string; language: Language }>;
export type ProjectEnvironment = keyof typeof PROJECT_ENVIRONMENTS;
const environment = z.enum(Object.keys(PROJECT_ENVIRONMENTS) as [ProjectEnvironment, ...ProjectEnvironment[]]);

/** Jobs from the submission service to the evaluator. */
export const PROJECT_RUN_QUEUE = 'ProjectRunQueue';
export const PROJECT_RUN_JOB = 'ProjectRunJob';

const slug = z.string().regex(/^[a-z0-9-]{1,100}$/);

/** Body of POST /api/v1/project-runs. Tests a milestone, or starts the program if there is none. The saved files count. */
export const createProjectRunSchema = z.object({ project: slug, milestone: slug.optional() });
export type CreateProjectRun = z.infer<typeof createProjectRunSchema>;

/** A job in PROJECT_RUN_QUEUE. The evaluator gets the files itself, so that they aren't kept in Redis. */
export const projectRunJobSchema = createProjectRunSchema.extend({ runId: z.string().min(1), userId: z.string().min(1), requestId: z.string().optional() });
export type ProjectRunJobData = z.infer<typeof projectRunJobSchema>;

/** What the submission service asks the problem service before it queues a run. */
export const projectRunInfoSchema = z.object({ environment });

/** What the evaluator gets from the problem service: tests, or the command of the program. */
export const projectRunDataSchema = z.object({
    environment,
    files: z.record(z.string(), z.string()),
    setup: z.string(),
    tests: z.array(z.object({ id: z.string(), code: z.string() })),
    command: z.array(z.string()).optional()
});
export type ProjectRunData = z.infer<typeof projectRunDataSchema>;

/** What the evaluator tells the problem service: ids of the goals whose tests have passed. */
export const projectPassedSchema = z.object({ userId: z.string().min(1), passed: z.array(z.string()) });

export const projectRunResultSchema = z.object({
    runId: z.string().min(1),
    /** "IE" if the judge itself has failed */
    status: z.enum(['PENDING', 'DONE', 'IE']),
    message: z.string(),
    /** In the order of the tests of the milestone */
    tests: z.array(z.object({ isPassed: z.boolean(), message: z.string(), output: z.string(), timeMs: z.number() })),
    /** Of the program. `message` says why it was stopped, if it was */
    program: z.object({ output: z.string(), errors: z.string(), exitCode: z.number().nullable(), timeMs: z.number(), message: z.string() }).optional()
});
export type ProjectRunResult = z.infer<typeof projectRunResultSchema>;
