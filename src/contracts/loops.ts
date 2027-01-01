// All rounds of an interview, one after the other. Each round is a timed test, a practice interview, or both with one clock.
import { z } from 'zod';

import { DIFFICULTIES } from './constants.js';
import { companySchema, INTERVIEW_KINDS, type InterviewKind, MAX_INTERVIEW_PROBLEMS } from './interviews.js';
import { type AssessmentScore, MAX_ASSESSMENT_MINUTES, MAX_ASSESSMENT_QUESTIONS } from './questions.js';

/** In the order of the page. */
export const LOOP_ROLES = ['SDE Intern', 'SDE 1', 'SDE 2', 'Backend Engineer', 'Frontend Engineer', 'Mobile Engineer', 'Data Engineer', 'Data Analyst', 'ML Engineer', 'AI Engineer', 'Forward Deployed Engineer'] as const;
export type LoopRole = (typeof LOOP_ROLES)[number];
/** In 30 days, without premium */
export const FREE_LOOPS = 1;
export const MAX_LOOP_ROUNDS = 8;

const tag = z.string().min(1).max(50);

/** What a round asks. Questions are those that can be marked, and everything else is a problem. */
export const loopRoundSchema = z.object({
    title: z.string().min(1).max(60),
    /** What to expect, in one or two sentences */
    text: z.string().max(500),
    minutes: z.number().int().min(10).max(MAX_ASSESSMENT_MINUTES),
    questions: z.array(z.object({ tag, count: z.number().int().min(1).max(MAX_ASSESSMENT_QUESTIONS) })).max(6).optional(),
    problems: z.object({
        kind: z.enum(INTERVIEW_KINDS), count: z.number().int().min(1).max(MAX_INTERVIEW_PROBLEMS), difficulty: z.enum(DIFFICULTIES).optional(),
        /** Problems with one of these */
        tags: z.array(tag).max(6).optional()
    }).optional()
}).refine(({ questions, problems }) => questions || problems, 'A round needs questions or problems')
    .refine(({ questions = [] }) => questions.reduce((sum, { count }) => sum + count, 0) <= MAX_ASSESSMENT_QUESTIONS, `A round can have at most ${MAX_ASSESSMENT_QUESTIONS} questions`);
export type LoopRound = z.infer<typeof loopRoundSchema>;

/** From the problem service to the submission service. */
export const loopSchema = z.object({
    slug: z.string().min(1).max(100), title: z.string().min(1).max(60), role: z.enum(LOOP_ROLES).optional(), company: companySchema.optional(),
    rounds: z.array(loopRoundSchema).min(1).max(MAX_LOOP_ROUNDS)
});
export type Loop = z.infer<typeof loopSchema>;

export type LoopSummary = Pick<Loop, 'slug' | 'title' | 'role' | 'company'> & {
    summary: string;
    roundCount: number;
    /** Of all rounds together */
    minutes: number;
};
export type LoopDetails = LoopSummary & {
    /** `plans` are study plans, or sections of them, to prepare for a round */
    rounds: (LoopRound & { plans: { id: string; title: string; section?: { name: string; start: number } }[] })[];
    /** Where the rounds come from. Nothing of this is official */
    sources: { url: string; title: string }[];
    /** When the sources were read */
    asOf?: string;
    /** The study plan with the same rounds. Missing if most of its problems aren't here */
    plan?: { id: string; title: string };
};

/** With `company`, the general rounds of a role take problems of that company. Companies need premium. */
export const startLoopSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,100}$/), company: companySchema.optional() });
export type StartLoop = z.infer<typeof startLoopSchema>;

export const LOOP_ROUND_STATES = ['waiting', 'running', 'done', 'skipped'] as const;
export type LoopRoundState = (typeof LOOP_ROUND_STATES)[number];
export type LoopRunRound = LoopRound & {
    state: LoopRoundState;
    startedAt?: string;
    test?: { id: string; isRunning: boolean; questionCount: number; score?: AssessmentScore };
    interview?: { id: string; kind: InterviewKind; isRunning: boolean; problemCount: number; solvedCount: number; score?: number };
    /** 0 to 100, once it is done. Missing if nothing in it can be judged, such as a talk */
    score?: number;
};
export type LoopRunSummary = {
    id: string; slug: string; title: string; role?: LoopRole; company?: string;
    /** The general rounds of a role, with problems of a company that there are too few reports about */
    isGeneral: boolean;
    startedAt: string;
    /** Whether there is a round left to start. The user can also end it early */
    isOpen: boolean;
    roundCount: number;
    /** Started or skipped ones */
    startedCount: number;
};
export type LoopRun = LoopRunSummary & {
    rounds: LoopRunRound[];
    /** The index of the round that can be started. Missing while one is running, and at the end */
    next?: number;
    /** The average of the rounds with a score, once nothing is left to do */
    score?: number;
};
/** `left` is missing with premium. */
export type LoopAllowance = { left?: number };

const average = (numbers: number[]): number | undefined => numbers.length === 0 ? undefined : Math.round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length);
const isNumber = (value: number | undefined): value is number => value !== undefined;

/** Questions and problems of a round count the same. */
export function scoreLoopRound({ test, interview }: Pick<LoopRunRound, 'test' | 'interview'>): number | undefined {
    const marks = test?.score && Math.max(0, Math.round(100 * test.score.marks / test.score.maxMarks));
    return average([marks, interview?.score].filter(isNumber));
}
export const scoreLoop = (rounds: Pick<LoopRunRound, 'score'>[]): number | undefined => average(rounds.map(({ score }) => score).filter(isNumber));
