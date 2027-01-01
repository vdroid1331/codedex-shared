// Questions that the judge doesn't run. Options and numbers are checked at once, written answers are compared with a model answer,
// and pages are tested in the browser of the user.
// Timed tests are made of the first two.
import { z } from 'zod';

import { DIFFICULTIES, type Difficulty, type ProblemKind } from './constants.js';

export const MAX_OPTIONS = 10;
export const MAX_CHECKLIST = 30;
export const MAX_ANSWER_LENGTH = 20000;

/** How to design a system, in this order. In the estimates, each answer is a number. The drawing is made on a board. */
export const DESIGN_STEPS = ['requirements', 'estimates', 'api', 'data', 'drawing', 'deepDives', 'tradeOffs'] as const;
export type DesignStep = (typeof DESIGN_STEPS)[number];
export const MAX_ESTIMATES = 6;
/** In one step */
export const MAX_STEP_LENGTH = 5000;
/** As JSON. That is enough for more than 500 shapes */
export const MAX_DRAWING_LENGTH = 400000;

/** Of a page: each file, and the tests of a problem together with their set-up */
export const MAX_PAGE_LENGTH = 20000;
export const MAX_PAGE_TESTS = 20;
/** How wide the window of a test is, if it doesn't say so */
export const PAGE_WIDTH = 1000;

const objectId = z.string().regex(/^[0-9a-f]{24}$/);
const text = z.string().trim().min(1).max(2000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** The name of the code in the problem service that makes the question, with other numbers for each user and day. */
const generator = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(100).optional();

const checklist = z.array(z.string().max(300)).max(MAX_CHECKLIST, `There can be at most ${MAX_CHECKLIST} points`);

const file = z.string().max(MAX_PAGE_LENGTH, 'This file is too long').optional();
/** What a user can change. A file that is missing isn't part of the problem. The HTML is only the inside of the body. */
const pageFilesSchema = z.object({ html: file, css: file, js: file });
export type PageFiles = z.infer<typeof pageFilesSchema>;
const pageTestSchema = z.object({
    /** What has to be so, as users read it */
    name: z.string().max(200),
    /** The body of an async function in JavaScript, with the helpers of the frame. It throws if something is wrong */
    code: z.string().max(5000),
    /** Of the window, in pixels */
    width: z.number().int().min(200).max(2000).optional()
});
export type PageTest = z.infer<typeof pageTestSchema>;

/** What a setter writes, with the key. Users never get it like this. A draft can still lack something. */
export const questionSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('options'),
        /** Markdown */
        options: z.array(z.object({ text: z.string().max(2000), isRight: z.boolean().default(false) })).max(MAX_OPTIONS, `There can be at most ${MAX_OPTIONS} options`),
        /** Users are told to choose all that are right. Otherwise they can choose one */
        hasSeveral: z.boolean().default(false),
        /** Off for options with an order, such as "none of these" at the end */
        isShuffled: z.boolean().default(true),
        generator
    }),
    z.object({
        type: z.literal('number'),
        answer: z.number().optional(),
        /** How far off an answer can be */
        tolerance: z.number().min(0).default(0),
        /** Shown after the field, such as "km/h" */
        unit: z.string().trim().max(30).default(''),
        generator
    }),
    z.object({
        type: z.literal('written'),
        /** What a good answer has. Users tick it once they have sent theirs */
        checklist
    }),
    z.object({
        type: z.literal('design'),
        /** Each has a number that can be worked out from the description */
        estimates: z.array(z.object({
            text: z.string().max(500), answer: z.number().optional(), tolerance: z.number().min(0).default(0), unit: z.string().trim().max(30).default('')
        })).max(MAX_ESTIMATES, `There can be at most ${MAX_ESTIMATES} estimates`),
        checklist
    }),
    z.object({
        type: z.literal('page'),
        /** With React, the JavaScript can have JSX, and its default export is drawn */
        library: z.enum(['none', 'react']).default('none'),
        /** What users start with */
        files: pageFilesSchema,
        solution: pageFilesSchema,
        /** JavaScript that runs before that of the user, such as a fetch with fixed answers */
        setup: z.string().max(MAX_PAGE_LENGTH).default(''),
        tests: z.array(pageTestSchema).max(MAX_PAGE_TESTS, `There can be at most ${MAX_PAGE_TESTS} tests`)
    })
]);
export type Question = z.infer<typeof questionSchema>;

/** Which questions a kind of problem can have. */
export const fitsKind = (kind: ProblemKind, question: Question | undefined): boolean => kind === (question ? kindOf(question) : 'code');
export const kindOf = ({ type }: Pick<Question, 'type'>): Exclude<ProblemKind, 'code'> => type === 'page' ? 'page' : type === 'written' || type === 'design' ? 'written' : 'choice';

/** What users see before they answer. The options are in an order of their own for each user. `day` is there if it changes every day. */
export type ShownQuestion =
    | { type: 'options'; hasSeveral: boolean; options: { id: string; text: string }[]; day?: string }
    | { type: 'number'; unit: string; day?: string }
    | { type: 'written' }
    | { type: 'design'; estimates: { text: string; unit: string }[] }
    /** Users can read the tests, since their browser runs them. The version changes with the tests */
    | { type: 'page'; library: 'none' | 'react'; files: PageFiles; setup: string; tests: PageTest[]; version: string };

const step = z.string().max(MAX_STEP_LENGTH).optional();

export const answerSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('options'), ids: z.array(z.string().max(40)).min(1, 'Choose an option').max(MAX_OPTIONS) }),
    z.object({ type: z.literal('number'), value: z.number() }),
    z.object({ type: z.literal('written'), text: z.string().trim().min(1, 'Write an answer').max(MAX_ANSWER_LENGTH) }),
    z.object({
        type: z.literal('design'),
        /** What was written in each step */
        texts: z.object({ requirements: step, api: step, data: step, deepDives: step, tradeOffs: step }),
        /** In the order of the question. Null for those without an answer */
        estimates: z.array(z.number().nullable()).max(MAX_ESTIMATES),
        /** The shapes on the board, as JSON of Excalidraw. Only its owner ever gets to see it */
        drawing: z.string().max(MAX_DRAWING_LENGTH, 'This drawing is too big to be saved').optional()
    }),
    z.object({
        type: z.literal('page'),
        files: pageFilesSchema,
        /** Which tests passed in the browser, in their order. Nobody checks it, so pages bring no coins and aren't in contests */
        passed: z.array(z.boolean()).min(1).max(MAX_PAGE_TESTS),
        version: z.string().max(40)
    })
]);
export type Answer = z.infer<typeof answerSchema>;
export type DesignAnswer = Extract<Answer, { type: 'design' }>;
/** Whether there is anything in it. */
export const isEmptyDesign = ({ texts, estimates, drawing }: DesignAnswer): boolean =>
    !drawing && estimates.every(value => value === null) && Object.values(texts).every(text => !text?.trim());

/** What users see once they have answered. */
export type QuestionReview = {
    /** Markdown: why it is so, or a model answer */
    explanation: string;
    /** Of the right options */
    rightIds?: string[];
    number?: { answer: number; tolerance: number; unit: string };
    /** Of a design */
    estimates?: { answer: number; tolerance: number }[];
    /** Of a page */
    solution?: PageFiles;
};

/** Body of POST /api/v1/attempts. `day` is the one of the question, if it has one: it can be past midnight by now. */
export const createAttemptSchema = z.object({
    problemId: objectId,
    answer: answerSchema.refine(answer => answer.type !== 'design' || !isEmptyDesign(answer), 'Write or draw something first'),
    day: day.optional(),
    /** Of an interview about system design. This answer ends it */
    interviewId: objectId.optional()
});
export type CreateAttempt = z.infer<typeof createAttemptSchema>;
/** The numbers of the points that are ticked, from 0. Also the body of PUT /api/v1/my-problems/:id/checklist, for a problem with code. */
export const saveChecklistSchema = z.object({ ticked: z.array(z.number().int().min(0).max(MAX_CHECKLIST - 1)).max(MAX_CHECKLIST) });

export type AttemptSummary = {
    id: string; problemId: string; createdAt: string;
    /** Missing for written answers, which nobody judges */
    isRight?: boolean;
    /** Whether the user has seen the right answer */
    isRevealed: boolean;
    /** If it was in a timed test */
    assessmentId?: string;
    /** How many points of the checklist are ticked */
    ticked?: number; points?: number;
};
export type Attempt = AttemptSummary & {
    answer: Answer;
    /** What was asked, if the question changes every day */
    asked?: { description: string; question: ShownQuestion };
    /** Only once it is revealed */
    review?: QuestionReview;
    checklist?: { text: string; isTicked: boolean }[];
    /** Of a design: which estimates are close enough. Null for those without an answer */
    estimates?: (boolean | null)[];
    /** Whether the problem counts as solved with this answer. Not on the day on which the user saw the right one */
    isSolve: boolean;
};

export const MAX_ASSESSMENT_QUESTIONS = 50;
export const MAX_ASSESSMENT_MINUTES = 180;

/** Marks for a right answer, and how many a wrong one takes away. No answer changes nothing. */
export const markingSchema = z.object({
    right: z.number().int().min(1).max(10),
    wrong: z.number().min(0).max(10).multipleOf(0.25)
}).refine(({ right, wrong }) => wrong <= right, 'A wrong answer can\'t cost more than a right one gives');
export type Marking = z.infer<typeof markingSchema>;

export const startAssessmentSchema = z.object({
    count: z.number().int().min(1).max(MAX_ASSESSMENT_QUESTIONS),
    minutes: z.number().int().min(1).max(MAX_ASSESSMENT_MINUTES),
    marking: markingSchema.default({ right: 1, wrong: 0 }),
    /** Without these, any questions */
    tag: z.string().trim().min(1).max(50).optional(),
    difficulty: z.enum(DIFFICULTIES).optional(),
    listId: objectId.optional()
});
export type StartAssessment = z.input<typeof startAssessmentSchema>;
/** Without an answer, the old one is removed. */
export const saveAnswerSchema = z.object({
    problemId: objectId,
    answer: answerSchema.nullable(),
    /** To come back to it */
    isFlagged: z.boolean().default(false)
});
export type SaveAnswer = z.input<typeof saveAnswerSchema>;

export type AssessmentScore = { marks: number; maxMarks: number; right: number; wrong: number; skipped: number };
/** `isRight` is missing for questions without an answer. */
export function scoreAssessment(results: { isRight?: boolean }[], marking: Marking): AssessmentScore {
    const right = results.filter(({ isRight }) => isRight === true).length;
    const wrong = results.filter(({ isRight }) => isRight === false).length;
    return { marks: right * marking.right - wrong * marking.wrong, maxMarks: results.length * marking.right, right, wrong, skipped: results.length - right - wrong };
}

export type AssessmentSummary = {
    id: string; minutes: number; marking: Marking; tag?: string; difficulty?: Difficulty; listTitle?: string;
    /** The loop it is a round of */
    loopRunId?: string;
    startedAt: string;
    /** When it ended, or when its time is over */
    endsAt: string; isRunning: boolean; questionCount: number;
    /** Once it is over */
    score?: AssessmentScore;
};
export type AssessmentQuestion = {
    problemId: string; title: string; slug?: string; difficulty: Difficulty; description: string; question: ShownQuestion;
    answer?: Answer; isFlagged: boolean;
    /** Once it is over. The review is of the question as it is now */
    isRight?: boolean; review?: QuestionReview;
};
export type Assessment = AssessmentSummary & {
    /** Of the server, because the clock of the browser can be wrong */
    now: string;
    questions: AssessmentQuestion[];
};

// Between the submission service, which has the answers, and the problem service, which has the keys

export const showQuestionsSchema = z.object({ userId: z.string().min(1).max(100), ids: z.array(objectId).min(1).max(MAX_ASSESSMENT_QUESTIONS), hasReview: z.boolean().default(false), /** Today, if it is missing */ day: day.optional() });
export const checkAnswersSchema = z.object({
    userId: z.string().min(1).max(100),
    answers: z.array(z.object({ problemId: objectId, answer: answerSchema })).min(1).max(MAX_ASSESSMENT_QUESTIONS),
    day: day.optional()
});
export const checkedAnswersSchema = z.array(z.object({
    problemId: objectId,
    kind: z.enum(['choice', 'written', 'page']),
    /** The answer is one of a question that was changed since the user saw it */
    isOutdated: z.boolean(),
    isRight: z.boolean().optional(),
    checklist: z.array(text).optional(),
    estimates: z.array(z.boolean().nullable()).optional()
}));
export type CheckedAnswer = z.infer<typeof checkedAnswersSchema>[number];
export const pickQuestionsSchema = startAssessmentSchema.pick({ count: true, tag: true, difficulty: true, listId: true }).extend({
    userId: z.string().min(1).max(100),
    /** Only taken if there are too few others */
    solved: z.array(z.string()).max(10000),
    /** Never taken, such as those that were picked for another tag */
    exclude: z.array(objectId).max(MAX_ASSESSMENT_QUESTIONS).optional()
});
export type PickQuestions = z.infer<typeof pickQuestionsSchema>;
export const pickedQuestionsSchema = z.object({ ids: z.array(objectId), listTitle: z.string().optional() });
