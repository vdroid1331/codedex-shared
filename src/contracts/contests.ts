// Contests with standings, ratings, virtual contests, and matches between solutions.
import { z } from 'zod';

import { type Difficulty, type Language } from './constants.js';

export const MAX_CONTEST_PROBLEMS = 20;
export const MAX_ANNOUNCEMENTS = 20;
/** For each problem of a contest */
export const MAX_CONTEST_TRIES = 100;
export const START_RATING = 1500;

const objectId = z.string().regex(/^[0-9a-f]{24}$/);
const baseVersion = z.number().int().min(1);

export const createContestSchema = z.object({ title: z.string().trim().min(1, 'Write a title').max(100) });
export const saveContestSchema = z.object({
    ...createContestSchema.shape,
    /** The version that was open. If there is a newer one by now, the change is refused */
    baseVersion,
    /** Markdown */
    description: z.string().max(10000),
    startsAt: z.iso.datetime(),
    durationMinutes: z.number().int().min(1).max(14 * 24 * 60),
    /** For this long before the end, standings show no new results. 0 for never */
    freezeMinutes: z.number().int().min(0),
    /** Added for each wrong try, once the problem is solved */
    penaltyMinutes: z.number().int().min(0).max(60),
    isRated: z.boolean(),
    problems: z.array(z.object({ problemId: objectId, points: z.number().int().min(1).max(10000) }))
        .max(MAX_CONTEST_PROBLEMS, `A contest can have at most ${MAX_CONTEST_PROBLEMS} problems`)
        .refine(items => new Set(items.map(({ problemId }) => problemId)).size === items.length, 'Each problem can only be there once')
}).refine(({ durationMinutes, freezeMinutes }) => freezeMinutes < durationMinutes, 'Standings can only be frozen for a part of the contest');
export type SaveContest = z.infer<typeof saveContestSchema>;
export const setContestPublishedSchema = z.object({ baseVersion, isPublished: z.boolean() });
export const announceSchema = z.object({ text: z.string().trim().min(1, 'Write something').max(500) });

export const CONTEST_LISTS = ['current', 'past'] as const;
export type ContestList = (typeof CONTEST_LISTS)[number];
/** While it is `finishing`, the last submissions are judged. */
export type ContestPhase = 'upcoming' | 'running' | 'finishing' | 'finished';

export type ContestSummary = {
    id: string; title: string; startsAt: string; endsAt: string; durationMinutes: number; isRated: boolean;
    phase: ContestPhase; problemCount: number; participantCount: number;
    /** For users who are logged in */
    isRegistered?: boolean;
};
export type ContestProblem = {
    problemId: string;
    /** A, B, C and so on */
    label: string;
    title: string; slug?: string; difficulty: Difficulty; points: number;
    /** Of the user, in this contest */
    progress?: 'solved' | 'attempted';
};
export type ContestDetails = ContestSummary & {
    /** Of the server, because the clock of the browser can be wrong */
    now: string;
    description: string; freezeMinutes: number; penaltyMinutes: number;
    /** Missing until the user may see them */
    problems?: ContestProblem[];
    announcements: { text: string; at: string }[];
    /** Ratings were changed */
    isRatingDone: boolean;
    /** The user's own time in a contest that is over */
    virtual?: { startedAt: string; endsAt: string };
    /** Why the user is not in the standings */
    disqualified?: string;
};

export type StandingsResult = {
    /** Seconds after the start */
    solvedAt?: number;
    /** Wrong ones, before it was solved */
    wrong: number;
    /** Tries since the standings are frozen */
    hidden?: number;
};
export type StandingsRow = {
    rank: number; userId: string; username: string; points: number;
    /** Seconds until the last problem was solved, and what wrong tries add to it */
    penalty: number;
    /** By the id of the problem. Those without a try are missing */
    results: Record<string, StandingsResult>;
    isVirtual?: boolean;
    rating?: { before: number; after: number };
};
export type Standings = {
    rows: StandingsRow[]; isFrozen: boolean; me?: StandingsRow;
    /** The columns, also for those who can't see the problems themselves yet */
    problems: Pick<ContestProblem, 'problemId' | 'label' | 'points'>[];
};

export type RatingRow = { rank: number; userId: string; username: string; rating: number; contests: number };
/** `points` are the latest changes, oldest first. */
export type UserRating = { rating: number; best: number; contests: number; points: { contestId: string; title: string; rating: number; at: string }[] };
export type RatingChange = { contestId: string; title: string; at: string; rank: number; before: number; after: number };

export type AdminContestSummary = Omit<ContestSummary, 'isRegistered'> & { isPublished: boolean };
export type AdminContest = AdminContestSummary & {
    version: number; description: string; freezeMinutes: number; penaltyMinutes: number;
    problems: (ContestProblem & { isReserved: boolean })[];
    announcements: ContestDetails['announcements'];
    /** What has to be done before it can be published. Empty if nothing */
    missing: string[];
    /** Solutions are compared after the end. Until then, there are no matches */
    isCompared: boolean;
    openMatches: number;
    ratings: 'none' | 'running' | 'done';
};

/** Two solutions that look alike. A person decides what that means. */
export const MATCH_STATUSES = ['open', 'cleared', 'confirmed'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];
export type SolutionMatch = {
    id: string; problemId: string; label: string; language: Language;
    /** 0 to 100 */
    similarity: number;
    /** `isDisqualified` is only about this match */
    users: { userId: string; username: string; submissionId: string; isDisqualified: boolean }[];
    status: MatchStatus; reason?: string; decidedBy?: string; decidedAt?: string;
};
export type SolutionMatchDetails = SolutionMatch & {
    /** In the order of `users`. `lines` are those that look alike, starting with 0 */
    solutions: { code: string; lines: number[]; submittedAt: string }[];
};
export const decideMatchSchema = z.object({
    /** Who is taken out of the standings. Nobody if the match means nothing */
    disqualify: z.array(z.string().min(1).max(100)).max(2),
    /** Shown to them */
    reason: z.string().trim().max(500).default('')
}).refine(({ disqualify, reason }) => disqualify.length === 0 || reason, 'Write a reason, which they will see');
export type DecideMatch = z.infer<typeof decideMatchSchema>;

/** What the submission service needs to know about a problem in a contest, from the problem service. */
export const contestProblemInfoSchema = z.object({
    title: z.string(), slug: z.string().optional(), difficulty: z.enum(['easy', 'medium', 'hard']), authorId: z.string().optional(),
    isReserved: z.boolean()
});
export type ContestProblemInfo = z.infer<typeof contestProblemInfoSchema>;
/** After a contest, to the problem service. */
export const publishReservedSchema = z.object({ ids: z.array(objectId).max(MAX_CONTEST_PROBLEMS) });
