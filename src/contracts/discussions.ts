// Posts about problems and in general, with comments, votes and reports.
import { z } from 'zod';

import { type Language, LANGUAGES } from './constants.js';
import { type ListedProblem } from './practice.js';

/** Questions and solutions belong to a problem, general posts don't. */
export const POST_KINDS = ['general', 'question', 'solution'] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const POST_SORTS = ['active', 'new', 'top'] as const;
export type PostSort = (typeof POST_SORTS)[number];
export const COMMENT_SORTS = ['top', 'new'] as const;
export type CommentSort = (typeof COMMENT_SORTS)[number];

export const MAX_POST_LENGTH = 20000;
export const MAX_COMMENT_LENGTH = 5000;

const objectId = z.string().regex(/^[0-9a-f]{24}$/);
const text = (max: number) => z.string().max(max, `Use at most ${max} characters`).refine(value => value.trim(), 'Write something');

const postFields = {
    title: z.string().trim().min(1, 'Write a title').max(150),
    /** Markdown */
    body: text(MAX_POST_LENGTH),
    /** Of a solution */
    language: z.enum(LANGUAGES).optional()
};
/** Bodies of the requests below /api/v1/posts and /api/v1/comments */
export const createPostSchema = z.object({ kind: z.enum(POST_KINDS), problemId: objectId.optional(), ...postFields })
    .refine(({ kind, problemId }) => (kind === 'general') === (problemId === undefined), 'Questions and solutions need a problem, and general posts have none');
export type CreatePost = z.infer<typeof createPostSchema>;
export const savePostSchema = z.object(postFields);
export type SavePost = z.infer<typeof savePostSchema>;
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
    kind: PostKind; title: string; language?: Language; commentCount: number;
    /** When it was posted or last commented on */
    activeAt: string;
    problem?: ListedProblem;
};
export type Post = PostSummary & { body: string };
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
