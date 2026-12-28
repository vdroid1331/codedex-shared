import { z } from 'zod';

import { LANGUAGES, MAX_CODE_LENGTH, SUBMISSION_STATUSES, VERDICTS } from './constants.js';

const count = z.number().int().min(0);

/** Body of POST /api/v1/submissions. */
export const createSubmissionSchema = z.object({
    userId: z.string().min(1).max(100),
    problemId: z.string().min(1).max(100),
    code: z.string().min(1).max(MAX_CODE_LENGTH),
    language: z.enum(LANGUAGES)
});
export type CreateSubmission = z.infer<typeof createSubmissionSchema>;

export const testCaseSchema = z.object({
    input: z.string(),
    output: z.string(),
    isSample: z.boolean().default(false)
});
export type TestCase = z.infer<typeof testCaseSchema>;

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
    testCases: z.array(testCaseSchema).min(1),
    /** Of the request that created the submission, to follow it through the logs */
    requestId: z.string().optional()
});
export type SubmissionJobData = z.infer<typeof submissionJobSchema>;

/** A job in EVALUATION_QUEUE. */
export const evaluationJobSchema = z.object({
    submissionId: z.string().min(1),
    userId: z.string().min(1),
    verdict: z.enum(VERDICTS),
    passed: count,
    total: count,
    /** Slowest test, including the overhead of starting the process */
    timeMs: z.number().min(0),
    message: z.string(),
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
    message: z.string().optional()
});
export type SubmissionResult = z.infer<typeof submissionResultSchema>;

/** What the browser gets while a submission is being judged. */
export type SubmissionProgress = Progress & { submissionId: string };

/** A message on PROGRESS_CHANNEL. */
export const progressMessageSchema = z.object({ userId: z.string().min(1), submissionId: z.string().min(1) }).and(progressSchema);
export type ProgressMessage = z.infer<typeof progressMessageSchema>;

/** Body of the socket service's POST /sendPayload. */
export const sendPayloadSchema = z.object({ userId: z.string().min(1), payload: submissionResultSchema });
export type SendPayload = z.infer<typeof sendPayloadSchema>;
