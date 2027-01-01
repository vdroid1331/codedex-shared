// What the AI service and its users send each other. It explains and coaches, and never decides a verdict.
import { z } from 'zod';

import { MAX_GENERATORS, problemDraftSchema, signatureSchema, testGeneratorSchema } from './admin.js';
import { DIFFICULTIES, LANGUAGES } from './constants.js';
import { INTERVIEW_KINDS } from './interviews.js';

/**
 * For users: why a submission failed, three hints for a problem, a review of accepted code, and what to improve in a written answer or a story.
 * In interviews: an interviewer who asks questions, and feedback at the end.
 * For the admin panel: ideas for tests, a draft of a problem, and what two similar solutions have in common.
 */
export const AI_KINDS = ['explain', 'hints', 'review', 'answer', 'story', 'interview', 'rubric', 'tests', 'draft', 'match'] as const;
export type AIKind = (typeof AI_KINDS)[number];

/** Longer code is refused, because everyone shares a small free limit. */
export const MAX_AI_CODE_LENGTH = 20000;

/** To the interviewer, in one interview. All of them together count as one request of the day. */
export const MAX_INTERVIEW_MESSAGES = 12;
export const MAX_INTERVIEW_MESSAGE_LENGTH = 1000;
/** Always the same, so it costs nothing. */
export const INTERVIEW_OPENER = 'Hi! Take a moment to read the problem. Then tell me in your own words what it asks for, and how you would start.';
export const DESIGN_OPENER = 'Hi! Today you design a system. Take a moment to read what it should do. What would you ask me before you begin, and how big do you think it has to be?';

const id = z.string().regex(/^[0-9a-f]{24}$/);

/** Body of POST /api/v1/ai/feedback */
export const askAISchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('explain'), submissionId: id }),
    z.object({ kind: z.literal('review'), submissionId: id }),
    z.object({ kind: z.literal('hints'), problemId: id, language: z.enum(LANGUAGES), code: z.string().max(MAX_AI_CODE_LENGTH) }),
    z.object({ kind: z.literal('answer'), attemptId: id }),
    z.object({ kind: z.literal('story'), storyId: id }),
    z.object({
        kind: z.literal('interview'), interviewId: id, problemId: id,
        /** Missing for system design. Then `code` is what the user has written and drawn so far, see designToText */
        language: z.enum(LANGUAGES).optional(), code: z.string().max(MAX_AI_CODE_LENGTH),
        text: z.string().trim().min(1, 'Write something first').max(MAX_INTERVIEW_MESSAGE_LENGTH)
    }),
    z.object({ kind: z.literal('rubric'), interviewId: id }),
    z.object({ kind: z.literal('tests'), problemId: id }),
    z.object({ kind: z.literal('draft'), topic: z.string().trim().min(3, 'Say what it is about').max(500), difficulty: z.enum(DIFFICULTIES) }),
    z.object({ kind: z.literal('match'), contestId: id, matchId: id })
]);
export type AskAI = z.infer<typeof askAISchema>;

/** Query of GET /api/v1/ai/feedback, which answers with the last one */
export const findAISchema = z.union([
    z.object({ submissionId: id }),
    z.object({ matchId: id }),
    z.object({ attemptId: id }),
    z.object({ storyId: id }),
    z.object({ interviewId: id, kind: z.literal('rubric').default('rubric') }),
    z.object({ problemId: id, kind: z.enum(['hints', 'tests']).default('hints') }),
    z.object({ kind: z.literal('draft') })
]);
export type FindAI = z.input<typeof findAISchema>;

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

/** On a written answer, or on a story for an interview. */
export const coachingSchema = z.object({
    summary: z.string().min(1),
    strengths: z.array(z.string().min(1)).max(5),
    /** The most important first */
    improvements: z.array(z.string().min(1)).max(5),
    /** What an interviewer would ask next */
    questions: z.array(z.string().min(1)).max(5)
});
export type Coaching = z.infer<typeof coachingSchema>;

/** What the interviewer says next. */
export const interviewReplySchema = z.object({ reply: z.string().min(1) });
export type InterviewReply = z.infer<typeof interviewReplySchema>;

export const RUBRIC_AREAS = ['understanding', 'problemSolving', 'coding', 'communication'] as const;
export type RubricArea = (typeof RUBRIC_AREAS)[number];
/** From 1 to 5. Null if nothing in the interview shows it */
const areaSchema = z.object({ score: z.number().int().min(1).max(5).nullable(), comment: z.string().min(1) });
/** Feedback after an interview. It has nothing to do with the score, which comes from the tests. */
export const rubricSchema = z.object({
    summary: z.string().min(1),
    understanding: areaSchema, problemSolving: areaSchema, coding: areaSchema, communication: areaSchema,
    strengths: z.array(z.string().min(1)).max(5),
    improvements: z.array(z.string().min(1)).max(5)
});
export type Rubric = z.infer<typeof rubricSchema>;

/** Only inputs: the expected outputs always come from the reference solution. */
export const testIdeasSchema = z.object({ tests: z.array(testGeneratorSchema).min(1).max(MAX_GENERATORS) });
export type TestIdeas = z.infer<typeof testIdeasSchema>;

/** A person reads and changes it. It has to pass the same checks as any other problem before it is published. */
export const draftSchema = problemDraftSchema.extend({ title: z.string().trim().min(1).max(200), ...testIdeasSchema.shape });
export type Draft = z.infer<typeof draftSchema>;

/** Helps a person to compare two solutions. It doesn't say whether somebody cheated. */
export const matchSummarySchema = z.object({
    summary: z.string().min(1),
    /** What both have, and few others would */
    alike: z.array(z.string().min(1)).max(10),
    different: z.array(z.string().min(1)).max(10),
    /** How two people could have come to this by themselves */
    innocent: z.string().min(1)
});
export type MatchSummary = z.infer<typeof matchSummarySchema>;

const base = {
    id: z.string().min(1),
    status: z.enum(['PENDING', 'DONE', 'FAILED']),
    submissionId: z.string().optional(),
    matchId: z.string().optional(),
    interviewId: z.string().optional(),
    attemptId: z.string().optional(),
    storyId: z.string().optional(),
    /** Missing for stories, drafts and the feedback on an interview */
    problemId: z.string().optional(),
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
    z.object({ ...base, kind: z.literal('review'), content: reviewSchema.optional() }),
    z.object({ ...base, kind: z.literal('answer'), content: coachingSchema.optional() }),
    z.object({ ...base, kind: z.literal('story'), content: coachingSchema.optional() }),
    /** `text` is what the user said */
    z.object({ ...base, kind: z.literal('interview'), text: z.string(), content: interviewReplySchema.optional() }),
    z.object({ ...base, kind: z.literal('rubric'), content: rubricSchema.optional() }),
    z.object({ ...base, kind: z.literal('tests'), content: testIdeasSchema.optional() }),
    z.object({ ...base, kind: z.literal('draft'), content: draftSchema.optional() }),
    z.object({ ...base, kind: z.literal('match'), content: matchSummarySchema.optional() })
]);
export type AIFeedback = z.infer<typeof aiFeedbackSchema>;

/** Answer of GET /api/v1/ai/interviews/:id: what was said, oldest first, about all of its problems. */
export type InterviewChat = {
    messages: Extract<AIFeedback, { kind: 'interview' }>[];
    /** How many more the user can send */
    left: number;
};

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

/** Answers of the submission service: what a user wrote, if they may get help with it right now. */
export const answerSourceSchema = z.object({
    problemId: z.string(), text: z.string(),
    /** What they were shown after they sent it */
    model: z.string(), checklist: z.array(z.string())
});
export type AnswerSource = z.infer<typeof answerSourceSchema>;
export const storySourceSchema = z.object({ title: z.string(), text: z.string() });
export type StorySource = z.infer<typeof storySourceSchema>;

/** Answer of the submission service: how an interview goes, for the interviewer. */
export const interviewSourceSchema = z.object({
    kind: z.enum(INTERVIEW_KINDS).default('coding'),
    minutes: z.number(),
    isRunning: z.boolean(),
    /** Since the start, up to its end */
    secondsUsed: z.number(),
    /** Submissions without a verdict */
    waiting: z.number(),
    problems: z.array(z.object({
        problemId: z.string(), tries: z.number(),
        /** Seconds after the start. Missing if it was not solved */
        solvedAt: z.number().optional(),
        /** Of the accepted submission, or else of the best one. Missing without any */
        best: z.object({ language: z.enum(LANGUAGES), code: z.string(), status: z.string(), passed: z.number().optional(), total: z.number().optional() }).optional(),
        /** About system design: what the interviewer may compare with, and the answer that was sent, as text */
        model: z.string().optional(), design: z.string().optional()
    }))
});
export type InterviewSource = z.infer<typeof interviewSourceSchema>;

/** Answer of the problem service: the newest version of a problem, which may be a secret. */
export const problemSourceSchema = z.object({
    title: z.string(), difficulty: z.string(), description: z.string(),
    signature: signatureSchema.optional(),
    solution: z.object({ language: z.enum(LANGUAGES), code: z.string() }).optional(),
    /** Who may see it, besides those who may change every problem */
    authorId: z.string().optional(),
    testCases: z.array(z.object({ input: z.string(), output: z.string() }))
});
export type ProblemSource = z.infer<typeof problemSourceSchema>;

/** Answer of the submission service: two solutions that look alike, without the names of their authors. */
export const matchSourceSchema = z.object({ problemId: z.string(), language: z.enum(LANGUAGES), similarity: z.number(), codes: z.array(z.string()).length(2) });
export type MatchSource = z.infer<typeof matchSourceSchema>;

/** For the admin panel. */
export type AIUsage = {
    /** In the order they are asked. `limit` is in requests a day, or in tokens */
    models: { name: string; provider: string; used: number; limit: number; unit: 'requests' | 'tokens'; isSpent: boolean }[];
    /** Of the last 7 days. `cached` ones cost nothing */
    kinds: { kind: AIKind; done: number; failed: number; cached: number }[];
    /** What compares problems, in requests a day. Null without a key */
    embedding: { name: string; provider: string; used: number; limit: number; isSpent: boolean } | null;
    perUser: number;
    perMinute: number;
    promptVersion: string;
    resetsAt: string;
};

/** How many problems the AI service asks for at a time. */
export const EMBEDDING_BATCH = 20;

/** Published problems that still need a vector. `hash` is of the text, so that an old answer isn't saved for a new text. */
export const textsToEmbedSchema = z.array(z.object({ problemId: id, hash: z.string(), text: z.string().min(1) }));
export type TextsToEmbed = z.infer<typeof textsToEmbedSchema>;

/** Where each text lies among all others. Only vectors of the same `model` can be compared, and all have the length 1. */
export const saveEmbeddingsSchema = z.object({
    model: z.string().min(1).max(100),
    items: z.array(z.object({ problemId: id, hash: z.string().max(100), vector: z.array(z.number()).min(2).max(4096) })).min(1).max(EMBEDDING_BATCH)
});
export type SaveEmbeddings = z.infer<typeof saveEmbeddingsSchema>;
