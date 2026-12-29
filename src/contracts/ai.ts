// What the AI service and its users send each other. It explains and coaches, and never decides a verdict.
import { z } from 'zod';

import { LANGUAGES } from './constants.js';

/** Why a submission failed, three hints for a problem, and a review of accepted code. */
export const AI_KINDS = ['explain', 'hints', 'review'] as const;
export type AIKind = (typeof AI_KINDS)[number];

/** Longer code is refused, because everyone shares a small free limit. */
export const MAX_AI_CODE_LENGTH = 20000;

const id = z.string().regex(/^[0-9a-f]{24}$/);

/** Body of POST /api/v1/ai/feedback */
export const askAISchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('explain'), submissionId: id }),
    z.object({ kind: z.literal('review'), submissionId: id }),
    z.object({ kind: z.literal('hints'), problemId: id, language: z.enum(LANGUAGES), code: z.string().max(MAX_AI_CODE_LENGTH) })
]);
export type AskAI = z.infer<typeof askAISchema>;

/** Counted from 1, in the code of the user. Null if it isn't about one line */
const line = z.number().int().nullable();

export const explanationSchema = z.object({
    /** What went wrong, in a sentence or two */
    summary: z.string().min(1),
    /** Why the code does that */
    cause: z.string().min(1),
    line,
    /** What to look at next, without the solution */
    nextStep: z.string().min(1)
});
export type Explanation = z.infer<typeof explanationSchema>;

/** From a nudge to the key step. They are shown one after the other. */
export const hintsSchema = z.object({ nudge: z.string().min(1), approach: z.string().min(1), keyStep: z.string().min(1) });
export type Hints = z.infer<typeof hintsSchema>;

export const ISSUE_SEVERITIES = ['info', 'warning', 'bug'] as const;
export const reviewSchema = z.object({
    timeComplexity: z.string().min(1),
    spaceComplexity: z.string().min(1),
    summary: z.string().min(1),
    issues: z.array(z.object({ line, severity: z.enum(ISSUE_SEVERITIES), message: z.string().min(1) })).max(10),
    nextStep: z.string().min(1)
});
export type Review = z.infer<typeof reviewSchema>;

const base = {
    id: z.string().min(1),
    status: z.enum(['PENDING', 'DONE', 'FAILED']),
    submissionId: z.string().optional(),
    problemId: z.string(),
    createdAt: z.string(),
    /** Why there is none, if it FAILED */
    message: z.string().optional(),
    /** Which model wrote it */
    model: z.string().optional()
};
/** `content` is there once it is DONE. It is untrusted Markdown. */
export const aiFeedbackSchema = z.discriminatedUnion('kind', [
    z.object({ ...base, kind: z.literal('explain'), content: explanationSchema.optional() }),
    z.object({ ...base, kind: z.literal('hints'), content: hintsSchema.optional() }),
    z.object({ ...base, kind: z.literal('review'), content: reviewSchema.optional() })
]);
export type AIFeedback = z.infer<typeof aiFeedbackSchema>;

/** Whether a user can ask right now. */
export type AIAllowance = {
    /** False without a provider, or if an admin turned it off */
    isOn: boolean;
    /** The companies that get to see the code. None if the answers are made up, for tests */
    sentTo: string[];
    /** Of today. Missing for those without a limit */
    left?: number;
    limit?: number;
    /** When the day of the limits ends */
    resetsAt: string;
};

/** From the API to the worker of the AI service. */
export const AI_QUEUE = 'AIQueue';
export const AI_JOB = 'AIJob';
export const aiJobSchema = z.object({ feedbackId: z.string().min(1), requestId: z.string().optional() });

/** Redis pub/sub channel for finished feedback, from the AI service to the socket service. */
export const AI_RESULT_CHANNEL = 'ai:result';
export const aiMessageSchema = z.object({ userId: z.string().min(1), feedback: aiFeedbackSchema });
export type AIMessage = z.infer<typeof aiMessageSchema>;

/** Answer of the submission service, if a user may get help with a problem right now. */
export const helpSchema = z.object({
    submission: z.object({
        id: z.string(),
        problemId: z.string(),
        language: z.enum(LANGUAGES),
        code: z.string(),
        status: z.string(),
        passed: z.number().optional(),
        total: z.number().optional(),
        /** Never has anything from a hidden test */
        message: z.string().optional()
    }).optional()
});
export type Help = z.infer<typeof helpSchema>;

/** For the admin panel. */
export type AIUsage = {
    /** In the order they are asked. `limit` is in requests a day, or in tokens */
    models: { name: string; provider: string; used: number; limit: number; unit: 'requests' | 'tokens'; isSpent: boolean }[];
    /** Of the last 7 days. `cached` ones cost nothing */
    kinds: { kind: AIKind; done: number; failed: number; cached: number }[];
    perUser: number;
    perMinute: number;
    promptVersion: string;
    resetsAt: string;
};
