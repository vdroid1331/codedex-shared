// Interview practice: a few problems and a clock.
import { z } from 'zod';

import { DIFFICULTIES, type Difficulty, type Language } from './constants.js';

/** A talk has written questions, such as those of HR, and a page is built in the browser. Neither has an AI interviewer */
export const INTERVIEW_KINDS = ['coding', 'sql', 'design', 'talk', 'page'] as const;
export type InterviewKind = (typeof INTERVIEW_KINDS)[number];
export const INTERVIEW_MINUTES = [30, 45, 60, 90] as const;
export const MAX_INTERVIEW_PROBLEMS = 4;
/** In 30 days, without premium */
export const FREE_INTERVIEWS = 3;
export const FREE_INTERVIEW_DAYS = 30;

const objectId = z.string().regex(/^[0-9a-f]{24}$/);
export const companySchema = z.string().trim().min(1).max(50);

export const startInterviewSchema = z.object({
    kind: z.enum(INTERVIEW_KINDS).default('coding'),
    minutes: z.union(INTERVIEW_MINUTES.map(minutes => z.literal(minutes))),
    /** An interview about system design always has one */
    count: z.number().int().min(1).max(MAX_INTERVIEW_PROBLEMS),
    /** Without it, a mix */
    difficulty: z.enum(DIFFICULTIES).optional(),
    /** Only with premium */
    company: companySchema.optional()
});
export type StartInterview = z.infer<typeof startInterviewSchema>;

/** From the submission service to the problem service. */
export const pickProblemsSchema = z.object({
    ...startInterviewSchema.pick({ kind: true, count: true, difficulty: true, company: true }).shape,
    /** Only problems with one of these. Without them, some topics are left out, and a talk is about behavior */
    tags: z.array(z.string().min(1).max(50)).max(6).optional(),
    /** Solved ones, which are only taken if there are too few others */
    solved: z.array(z.string()).max(10000),
    /** Never taken, such as those of a running contest */
    exclude: z.array(objectId).max(1000)
});
export type PickProblems = z.infer<typeof pickProblemsSchema>;
export const pickedProblemsSchema = z.array(z.object({
    problemId: objectId, title: z.string(), slug: z.string().optional(), difficulty: z.enum(DIFFICULTIES)
}));

export type InterviewProblem = {
    problemId: string; title: string; slug?: string; difficulty: Difficulty;
    /** Submissions with a verdict that counts */
    tries: number;
    /** Seconds after the start. Missing if it was not solved */
    solvedAt?: number;
    /** Of the best try */
    passed?: number; total?: number; language?: Language;
    /** Without code: the answer that was sent. Of a page, the first one that passed all tests */
    attemptId?: string;
};
export type InterviewSummary = {
    id: string; kind: InterviewKind; minutes: number; difficulty?: Difficulty; company?: string;
    /** The loop it is a round of */
    loopRunId?: string;
    startedAt: string;
    /** When it ended, or when its time is over */
    endsAt: string; isRunning: boolean; problemCount: number; solvedCount: number;
};
export type Interview = InterviewSummary & {
    /** Of the server, because the clock of the browser can be wrong */
    now: string;
    problems: InterviewProblem[];
    /** Submissions that are still being judged */
    waiting: number;
    /** 0 to 100, once it is over: how much was solved, how fast, and with how few wrong tries. Missing for system design and talks, which no test can judge */
    score?: number;
};
/** `left` is missing with premium. */
export type InterviewAllowance = { left?: number; runningId?: string };

type Scored = { minutes: number; problems: Pick<InterviewProblem, 'tries' | 'solvedAt' | 'passed' | 'total'>[] };
/**
 * Each problem is worth the same. A solved one gives 70 of 100, up to 20 more for speed, and 10 more
 * without a wrong try. One that isn't solved gives up to 30, for the tests that were passed.
 */
export function scoreInterview({ minutes, problems }: Scored): number {
    const seconds = minutes * 60;
    const points = problems.map(({ tries, solvedAt, passed = 0, total = 0 }) => {
        if(solvedAt === undefined) return total > 0 ? 30 * passed / total : 0;
        return 70 + 20 * Math.max(0, 1 - solvedAt / seconds) + Math.max(0, 10 - 5 * (tries - 1));
    });
    return points.length === 0 ? 0 : Math.round(points.reduce((sum, value) => sum + value, 0) / points.length);
}
