// Posts about problems and in general, with comments, votes and reports.
import { z } from 'zod';

import { type Language, LANGUAGES } from './constants.js';
import { type ListedProblem } from './practice.js';
import { type ProjectKind, type ProjectLinks, projectSlug } from './projects.js';

/** Questions and solutions belong to a problem, general posts don't. */
export const POST_KINDS = ['general', 'question', 'solution'] as const;
export type PostKind = (typeof POST_KINDS)[number];
/** What the comments right below a problem belong to. Each problem has one, which nobody wrote and no list shows. */
export const THREAD = 'thread';
/** What a general post is about. */
export const POST_TOPICS = ['general', 'interview', 'compensation', 'career', 'study', 'project', 'feedback'] as const;
export type PostTopic = (typeof POST_TOPICS)[number];
/** These say which company and job they are about. */
export const JOB_TOPICS: readonly PostTopic[] = ['interview', 'compensation'];
export const INTERVIEW_RESULTS = ['offer', 'rejected', 'waiting'] as const;
export type InterviewResult = (typeof INTERVIEW_RESULTS)[number];
export const PAY_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'] as const;
export const POST_SORTS = ['active', 'new', 'top'] as const;
export type PostSort = (typeof POST_SORTS)[number];
export const COMMENT_SORTS = ['top', 'new'] as const;
export type CommentSort = (typeof COMMENT_SORTS)[number];

export const MAX_POST_LENGTH = 20000;
export const MAX_COMMENT_LENGTH = 5000;
export const MAX_POST_TAGS = 5;

const objectId = z.string().regex(/^[0-9a-f]{24}$/);
const text = (max: number) => z.string().max(max, `Use at most ${max} characters`).refine(value => value.trim(), 'Write something');

const amount = z.number().int().min(0).max(1e10);
export const paySchema = z.object({ currency: z.enum(PAY_CURRENCIES), base: amount.min(1, 'Write the base salary'), bonus: amount.default(0), stock: amount.default(0) });
/** For a whole year, in whole units of the currency. */
export type Pay = z.infer<typeof paySchema>;
export const totalPay = ({ base, bonus, stock }: Pay) => base + bonus + stock;

export const jobSchema = z.object({
    company: z.string().trim().min(1, 'Write the company').max(60),
    role: z.string().trim().min(1, 'Write the role').max(80),
    location: z.string().trim().max(60).optional(),
    /** In years */
    experience: z.number().min(0).max(60).optional(),
    /** Of an interview */
    result: z.enum(INTERVIEW_RESULTS).optional(),
    /** Only for compensation, and always there */
    pay: paySchema.optional()
});
export type Job = z.infer<typeof jobSchema>;
/** Whether a post about this has to have such a job. */
export const fitsTopic = (topic: PostTopic | undefined, job: Job | undefined) =>
    topic && JOB_TOPICS.includes(topic)
        ? job !== undefined && (topic === 'compensation') === (job.pay !== undefined) && (topic === 'interview' || job.result === undefined)
        : job === undefined;

/** Small letters, so that "DP" and "dp" are the same. */
const tag = z.string().trim().toLowerCase().min(1).max(30);

const postFields = {
    title: z.string().trim().min(1, 'Write a title').max(150),
    /** Markdown */
    body: text(MAX_POST_LENGTH),
    /** Of a solution */
    language: z.enum(LANGUAGES).optional(),
    tags: z.array(tag).max(MAX_POST_TAGS, `Use at most ${MAX_POST_TAGS} tags`).transform(tags => [...new Set(tags)]).default([]),
    job: jobSchema.optional()
};
/** Bodies of the requests below /api/v1/posts and /api/v1/comments */
export const createPostSchema = z.object({
    kind: z.enum(POST_KINDS), problemId: objectId.optional(),
    /** Of a general post, "general" if it is missing */
    topic: z.enum(POST_TOPICS).optional(),
    /** Others don't see who wrote it. Moderators do, if it is reported */
    isAnonymous: z.boolean().default(false),
    /** The slug of the project that is shown. Its links come from the project */
    project: projectSlug.optional(),
    ...postFields
})
    .refine(({ kind, problemId }) => (kind === 'general') === (problemId === undefined), 'Questions and solutions need a problem, and general posts have none')
    .refine(({ kind, topic }) => kind === 'general' || topic === undefined, 'Only general posts have a topic')
    .refine(({ topic, project }) => (topic === 'project') === (project !== undefined), 'Open the project to show it')
    .refine(({ project, isAnonymous }) => !project || !isAnonymous, 'A project is shown with your name')
    .refine(({ topic, job }) => fitsTopic(topic, job), 'This needs the company and role, and for compensation the pay');
export type CreatePost = z.input<typeof createPostSchema>;
export const savePostSchema = z.object(postFields);
export type SavePost = z.input<typeof savePostSchema>;
export const saveCommentSchema = z.object({ body: text(MAX_COMMENT_LENGTH) });
/** With `parentId`, a reply. A reply to a reply goes below the same comment */
export const createCommentSchema = saveCommentSchema.extend({ parentId: objectId.optional() });
/** 0 takes the vote back */
export const voteSchema = z.object({ value: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });
export type VoteValue = z.infer<typeof voteSchema>['value'];
export type VoteResult = { score: number; myVote: VoteValue };

type Written = {
    id: string; authorId: string; authorName: string; score: number; createdAt: string;
    /** If the text was changed later */
    editedAt?: string;
    /** For users who are logged in */
    myVote?: VoteValue;
    /** By a moderator. Only the author and moderators still see it */
    isHidden: boolean;
};
export type PostSummary = Written & {
    kind: PostKind | typeof THREAD; title: string; language?: Language; commentCount: number;
    /** Of general posts */
    topic?: PostTopic;
    tags: string[];
    job?: Job;
    /** What is shown, and where it is */
    project?: ProjectLinks & { slug: string; title: string; kind?: ProjectKind };
    /** Then `authorId` is empty, except for the author */
    isAnonymous: boolean;
    /** How the text begins, without Markdown */
    excerpt: string;
    /** When it was posted or last commented on */
    activeAt: string;
    problem?: ListedProblem;
};
export type Post = PostSummary & { body: string };
/** Those that posts are about, with how many. */
export type PostCompany = { name: string; count: number };
/** The text is empty if it was deleted, or hidden from this user. Such comments stay for their replies. */
export type Comment = Written & { postId: string; parentId?: string; body: string; replyCount: number; isDeleted: boolean };

export const REPORT_REASONS = ['spam', 'abuse', 'spoiler', 'off-topic', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const createReportSchema = z.object({ reason: z.enum(REPORT_REASONS), text: z.string().trim().max(500).default('') });
export type CreateReport = z.infer<typeof createReportSchema>;
export const setHiddenSchema = z.object({ isHidden: z.boolean() });

/** What moderators decide about something that was reported. */
export const REPORT_DECISIONS = ['dismiss', 'hide'] as const;
export type ReportDecision = (typeof REPORT_DECISIONS)[number];
export const decideReportSchema = z.object({
    decision: z.enum(REPORT_DECISIONS),
    /** Shown to the author until they have read it. Empty for none */
    warning: z.string().trim().max(500).default('')
});
export type DecideReport = z.infer<typeof decideReportSchema>;

export const REPORT_STATUSES = ['open', 'closed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
/** Everything that was reported about one post or comment. */
export type ReportCase = {
    /** Of the post or comment */
    id: string;
    type: 'post' | 'comment'; postId: string; authorId: string; authorName: string;
    /** As it was when it was first reported, even if it was changed or deleted since */
    title?: string; body: string;
    status: ReportStatus;
    count: number;
    /** The latest ones */
    reports: { userName: string; reason: ReportReason; text: string; at: string }[];
    reportedAt: string;
    decision?: ReportDecision; warning?: string; decidedBy?: string; decidedAt?: string;
};
export type Warning = { id: string; text: string; about: string; createdAt: string };
