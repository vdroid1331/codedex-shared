import { z } from 'zod';

import { type Difficulty, LANGUAGES, MAX_CODE_LENGTH, MAX_INPUT_LENGTH, RUN_STATUSES, SUBMISSION_STATUSES, VERDICTS } from './constants.js';

const count = z.number().int().min(0);

/** Body of POST /api/v1/submissions. The user comes from the access token. */
export const createSubmissionSchema = z.object({
    problemId: z.string().min(1).max(100),
    code: z.string().min(1).max(MAX_CODE_LENGTH),
    language: z.enum(LANGUAGES),
    /** Not used any more: all days are those in India. Goes with the next major version */
    timeZone: z.string().max(100).optional(),
    /** If it counts for a contest */
    contestId: z.string().regex(/^[0-9a-f]{24}$/).optional(),
    /** If it counts for an interview */
    interviewId: z.string().regex(/^[0-9a-f]{24}$/).optional()
});
export type CreateSubmission = z.infer<typeof createSubmissionSchema>;

/** Body of POST /api/v1/runs. Without an input, the sample tests of the problem are run. */
export const createRunSchema = createSubmissionSchema.omit({ timeZone: true }).extend({ input: z.string().max(MAX_INPUT_LENGTH).optional() });
export type CreateRun = z.infer<typeof createRunSchema>;

export const testCaseSchema = z.object({
    input: z.string(),
    output: z.string(),
    isSample: z.boolean().default(false)
});
export type TestCase = z.infer<typeof testCaseSchema>;

/** How the output of a program is compared with the expected one. */
export const checkerSchema = z.discriminatedUnion('type', [
    /** The same text, apart from spaces at the end of lines */
    z.object({ type: z.literal('exact') }),
    /** Numbers may differ by `tolerance`, absolute or relative */
    z.object({ type: z.literal('float'), tolerance: z.number().gt(0).max(1).default(1e-6) }),
    /** The items of a list, or the lines, may be in any order */
    z.object({ type: z.literal('unordered') }),
    /** Python code that defines check(input, expected, actual), which returns whether the output is right */
    z.object({ type: z.literal('custom'), code: z.string().min(1).max(MAX_CODE_LENGTH) })
]);
export type Checker = z.infer<typeof checkerSchema>;

/** The defaults are up to the evaluator. Slower languages get more time than `timeMs`. */
export const limitsSchema = z.object({
    timeMs: z.number().int().min(100).max(10000).optional(),
    memoryMb: z.number().int().min(128).max(1024).optional()
});
export type Limits = z.infer<typeof limitsSchema>;

/** What the evaluator needs to know about a problem. `version` changes whenever the rest does. */
export const judgingDataSchema = z.object({
    version: z.string().min(1),
    testCases: z.array(testCaseSchema).min(1),
    checker: checkerSchema.default({ type: 'exact' }),
    limits: limitsSchema.default({})
});
export type JudgingData = z.infer<typeof judgingDataSchema>;

/** Where the user's solution is in the source file. The driver code is around it. */
export const solutionPositionSchema = z.object({
    /** Lines before the solution */
    offset: count,
    /** Lines in the solution */
    count: z.number().int().min(1)
});
export type SolutionPosition = z.infer<typeof solutionPositionSchema>;

/** A job in SUBMISSION_QUEUE. */
export const submissionJobSchema = z.object({
    submissionId: z.string().min(1),
    userId: z.string().min(1),
    language: z.enum(LANGUAGES),
    code: z.string(),
    solutionPosition: solutionPositionSchema.optional(),
    /** The evaluator fetches the tests of this problem */
    problemId: z.string().min(1).optional(),
    /** Of the tests when the code was submitted, so that the evaluator knows when to fetch them again */
    problemVersion: z.string().optional(),
    /** Instead of problemId, in jobs from before version 1.1 */
    testCases: z.array(testCaseSchema).min(1).optional(),
    /** Set if it had a verdict already. The old one counts until the new one is there */
    rejudgeId: z.string().optional(),
    /** Of the request that created the submission, to follow it through the logs */
    requestId: z.string().optional()
}).refine(job => job.problemId || job.testCases, 'Either problemId or testCases is needed');
export type SubmissionJobData = z.infer<typeof submissionJobSchema>;

/** A job in RUN_QUEUE. */
export const runJobSchema = z.object({
    runId: z.string().min(1),
    userId: z.string().min(1),
    language: z.enum(LANGUAGES),
    code: z.string(),
    solutionPosition: solutionPositionSchema.optional(),
    /** Without an output, there is nothing to compare with */
    cases: z.array(z.object({ input: z.string(), output: z.string().optional() })).min(1),
    checker: checkerSchema,
    limits: limitsSchema,
    requestId: z.string().optional()
});
export type RunJobData = z.infer<typeof runJobSchema>;

/** A job in EVALUATION_QUEUE. */
export const evaluationJobSchema = z.object({
    submissionId: z.string().min(1),
    userId: z.string().min(1),
    verdict: z.enum(VERDICTS),
    passed: count,
    total: count,
    /** Slowest test, including the overhead of starting the process */
    timeMs: z.number().min(0),
    /** The most that any test needed. Only if all were passed */
    memoryKb: count.optional(),
    message: z.string(),
    /** From the submission job */
    rejudgeId: z.string().optional(),
    requestId: z.string().optional()
});
export type EvaluationJobData = z.infer<typeof evaluationJobSchema>;

export const progressSchema = z.discriminatedUnion('stage', [
    z.object({ stage: z.literal('compiling') }),
    z.object({ stage: z.literal('running'), test: count, total: count })
]);
export type Progress = z.infer<typeof progressSchema>;

/** What users get to see of a submission, over HTTP and over the socket. */
export const submissionResultSchema = z.object({
    submissionId: z.string().min(1),
    problemId: z.string(),
    language: z.enum(LANGUAGES),
    status: z.enum(SUBMISSION_STATUSES),
    passed: count.optional(),
    total: count.optional(),
    timeMs: z.number().min(0).optional(),
    /** Only for accepted ones since version 1.5 */
    memoryKb: count.optional(),
    message: z.string().optional()
});
export type SubmissionResult = z.infer<typeof submissionResultSchema>;

/** A submission in a list. Lists are sorted by time, newest first. */
export const submissionSummarySchema = submissionResultSchema.omit({ message: true }).extend({ createdAt: z.string(), contestId: z.string().optional(), interviewId: z.string().optional() });
export type SubmissionSummary = z.infer<typeof submissionSummarySchema>;

/** Answer to GET /api/v1/submissions/:id */
export const submissionDetailsSchema = submissionResultSchema.extend({
    createdAt: z.string(),
    contestId: z.string().optional(),
    interviewId: z.string().optional(),
    code: z.string(),
    /** Only for those who may see everyone's */
    userId: z.string().optional()
});
export type SubmissionDetails = z.infer<typeof submissionDetailsSchema>;

/** How far a user got with a problem. `done` are written answers, which nobody judges, and `todo` are those they never tried. */
export const PROBLEM_PROGRESS = ['solved', 'done', 'attempted', 'todo'] as const;
export type ProblemProgress = (typeof PROBLEM_PROGRESS)[number];

/** Ids of problems. `attempted` are the ones without an accepted submission or a right answer. */
export const userProgressSchema = z.object({ solved: z.array(z.string()), attempted: z.array(z.string()), /** With a written answer */ done: z.array(z.string()).default([]) });
export type UserProgress = z.infer<typeof userProgressSchema>;

/** What everyone can see of a user's submissions. Days are those in India, and only those with submissions. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const userActivitySchema = z.object({
    today: day.optional(),
    stats: z.object({ solved: count, currentStreak: count, longestStreak: count, languages: z.array(z.enum(LANGUAGES)) }).optional(),
    /** Without an accepted submission, newest first. Coins can fill them in, for the streak. */
    missedDays: z.array(day).optional(),
    days: z.array(z.object({ date: day, count })),
    /** Problems solved last, newest first */
    solved: z.array(z.object({ problemId: z.string(), solvedAt: z.string() }))
});
export type UserActivity = z.infer<typeof userActivitySchema>;

/** For each difficulty, how many problems there are, and how many of them a user has solved. */
export type SolvedCounts = Record<Difficulty, { solved: number; total: number }>;

/** What everyone can see of a user. */
export type PublicUser = { id: string; username: string; createdAt: string };

/** What the browser gets while a submission is being judged. */
export type SubmissionProgress = Progress & { submissionId: string };

/** One input that a program was run with. Long texts are cut off. */
export const runCaseSchema = z.object({
    input: z.string(),
    expected: z.string().optional(),
    output: z.string(),
    /** What the program wrote to stderr, or why it was stopped */
    error: z.string(),
    /** Missing if the program finished and there is no expected output */
    verdict: z.enum(['AC', 'WA', 'TLE', 'MLE', 'RE']).optional(),
    timeMs: z.number().min(0)
});
export type RunCase = z.infer<typeof runCaseSchema>;

/** What users get to see of a run, over HTTP and over the socket. */
export const runResultSchema = z.object({
    runId: z.string().min(1),
    status: z.enum(RUN_STATUSES),
    /** The compiler's errors for CE */
    message: z.string(),
    /** Can be fewer than were asked for: a program that has to be stopped ends the run */
    cases: z.array(runCaseSchema)
});
export type RunResult = z.infer<typeof runResultSchema>;

/** A message on RUN_RESULT_CHANNEL. */
export const runMessageSchema = z.object({ userId: z.string().min(1), result: runResultSchema });
export type RunMessage = z.infer<typeof runMessageSchema>;

/** A message on PROGRESS_CHANNEL. For a run, submissionId is the id of the run. */
export const progressMessageSchema = z.object({ userId: z.string().min(1), submissionId: z.string().min(1) }).and(progressSchema);
export type ProgressMessage = z.infer<typeof progressMessageSchema>;

/** Body of the socket service's POST /sendPayload. */
export const sendPayloadSchema = z.object({ userId: z.string().min(1), payload: submissionResultSchema });
export type SendPayload = z.infer<typeof sendPayloadSchema>;
