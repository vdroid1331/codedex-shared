// What keeps users practicing: streaks, badges, rankings, the daily problem, lists and notes.
import { z } from 'zod';

import { type Difficulty, type Language, type ProblemKind } from './constants.js';
import { type ProblemProgress } from './schemas.js';

export type PracticeStats = {
    solved: number;
    /** Days in a row with an accepted submission, or filled in with coins. The current one still counts if today's is missing */
    currentStreak: number;
    longestStreak: number;
    /** With an accepted submission */
    languages: Language[];
};

const BADGES = [
    { id: 'solved-1', name: 'First solve', text: 'Solve a problem', goal: 1, of: 'solved' },
    { id: 'solved-10', name: 'Ten down', text: 'Solve 10 problems', goal: 10, of: 'solved' },
    { id: 'solved-50', name: 'Fifty', text: 'Solve 50 problems', goal: 50, of: 'solved' },
    { id: 'solved-100', name: 'Hundred', text: 'Solve 100 problems', goal: 100, of: 'solved' },
    { id: 'streak-7', name: 'Full week', text: 'Solve something on 7 days in a row', goal: 7, of: 'streak' },
    { id: 'streak-30', name: 'Full month', text: 'Solve something on 30 days in a row', goal: 30, of: 'streak' },
    { id: 'streak-100', name: 'Hundred days', text: 'Solve something on 100 days in a row', goal: 100, of: 'streak' },
    { id: 'languages-3', name: 'Polyglot', text: 'Have solutions accepted in 3 languages', goal: 3, of: 'languages' }
] as const;

export type Badge = { id: string; name: string; text: string; goal: number; value: number; isEarned: boolean };

/** All badges, and how far a user is with each. They follow from the submissions, so they aren't stored. */
export function listBadges({ solved, longestStreak, languages }: PracticeStats): Badge[] {
    const values = { solved, streak: longestStreak, languages: languages.length };
    return BADGES.map(({ of, ...badge }) => ({ ...badge, value: Math.min(values[of], badge.goal), isEarned: values[of] >= badge.goal }));
}

/** One accepted submission among the best ones of all users, for the same problem and language. */
export type RankingOf = {
    /** In milliseconds or KB */
    value: number;
    /** How many of 100 other users needed more */
    percent: number;
    /** How many users are between `from` and `from + step`. The last one has everyone above, too */
    buckets: { from: number; count: number }[];
    step: number;
};
/** Without `time` and `memory` if there is too little to compare with. */
export type SubmissionRanking = { others: number; time?: RankingOf; memory?: RankingOf };
/** Below this, a percentage says nothing. */
export const MIN_RANKED_USERS = 5;

/** `number` is the one on LeetCode. Problems that aren't from there have none. */
export type ListedProblem = { _id: string; number?: number; slug?: string; title: string; difficulty: Difficulty; /** Missing for code */ kind?: ProblemKind; progress?: ProblemProgress };

/** How many submissions of each problem were accepted, by the id of the problem. Those without any are missing. */
export type Acceptance = Record<string, { accepted: number; total: number }>;
/** With how many problems it has. */
export type TagCount = { name: string; count: number };

/** The same problem for everyone, from midnight to midnight in India. */
export type DailyProblem = { date: string; endsAt: string; problem: ListedProblem };

export const MAX_NOTE_LENGTH = 20000;
/** Bodies of the PUT requests below /api/v1/my-problems/:id. An empty note is deleted. */
export const saveNoteSchema = z.object({ note: z.string().max(MAX_NOTE_LENGTH) });
export const saveBookmarkSchema = z.object({ isBookmarked: z.boolean() });
/** Only for the user who wrote it. */
export type MyProblem = { isBookmarked: boolean; note: string; /** The numbers of the points of the checklist, from 0 */ ticked: number[] };
/** `preview` is the beginning of the note. */
export type NoteSummary = { problem: ListedProblem; preview: string; updatedAt: string };

export const MAX_LISTS = 50;
export const MAX_LIST_PROBLEMS = 500;
/** `recent`: what companies asked lately. These are recommended too, but there are too many to be among the others */
export const LIST_KINDS = ['curated', 'recent', 'public', 'mine'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

const listFields = {
    title: z.string().trim().min(1, 'Write a title').max(100),
    description: z.string().trim().max(1000).default(''),
    isPublic: z.boolean().default(false)
};
export const createListSchema = z.object(listFields);
export const listItemSchema = z.object({
    problemId: z.string().regex(/^[0-9a-f]{24}$/),
    /** Such as "Week 1", which turns a list into a study plan. Problems next to each other share a heading */
    section: z.string().trim().max(100).optional()
});
export type ListItem = z.infer<typeof listItemSchema>;
export const saveListSchema = z.object({
    ...listFields,
    /** The version that was open. If there is a newer one by now, the change is refused */
    baseVersion: z.number().int().min(1),
    items: z.array(listItemSchema).max(MAX_LIST_PROBLEMS, `A list can have at most ${MAX_LIST_PROBLEMS} problems`)
        .refine(items => new Set(items.map(({ problemId }) => problemId)).size === items.length, 'Each problem can only be there once')
});
export type SaveList = z.infer<typeof saveListSchema>;
export const setListCuratedSchema = z.object({ isCurated: z.boolean() });
export const setListHiddenSchema = z.object({ isHidden: z.boolean() });

/** What was asked lately, by one company, or by many if there is none. */
export type RecentQuestions = {
    company?: string;
    /** The day of the data, such as 2026-12-20 */
    asOf: string;
    /** How many problems were reported in the six months before it. The list may have fewer */
    reported: number;
    /** The most frequent topics. `share` is in percent of those problems, and `before` of the older ones, if there are enough */
    patterns: { topic: string; share: number; before?: number }[];
};
export type ProblemListSummary = {
    id: string; title: string; description: string; count: number;
    /** Missing for lists that came with CodeDex */
    ownerName?: string;
    isPublic: boolean;
    /** Recommended by an admin */
    isCurated: boolean;
    /** A moderator made it private, and the owner can't change that */
    isHidden: boolean;
    updatedAt: string;
    /** Whether it has the problem that was asked for */
    hasProblem?: boolean;
};
export type ProblemListDetails = ProblemListSummary & {
    version: number; isOwn: boolean; mayEdit: boolean;
    /** Of all its problems, for users who are logged in. Also those that are done with a written answer */
    solved?: number;
    /** One page of them, in order */
    problems: (ListedProblem & { section?: string })[];
    /** Of the whole list. Empty if no problem has one. `start` is how many problems come before it */
    sections: { name?: string; start: number; count: number; solved?: number }[];
    /** Problems of a well-known plan that CodeDex doesn't have, with their slugs on LeetCode */
    missing?: { slug: string; section?: string }[];
    /** Only for lists of the kind `recent` */
    recent?: RecentQuestions;
};
