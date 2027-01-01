// What the admin panel and the services behind it send each other.
import { z } from 'zod';

import { DIFFICULTIES, type Language, LANGUAGES, MAX_CODE_LENGTH, PROBLEM_KINDS, type ProblemKind, type SubmissionStatus, type Verdict, VERDICTS } from './constants.js';
import { companySchema } from './interviews.js';
import { fitsKind, MAX_CHECKLIST, questionSchema } from './questions.js';
import { checkerSchema, limitsSchema, solutionPositionSchema, testCaseSchema } from './schemas.js';

/**
 * Only published problems are in the list for users. Archived ones can still be read, because submissions refer to them.
 * Reserved ones are ready, but only seen in contests. They are published when their contest ends.
 */
export const PROBLEM_STATUSES = ['draft', 'review', 'reserved', 'published', 'archived'] as const;
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];

const code = z.string().max(MAX_CODE_LENGTH);
const uniqueLanguages = (items: { language: Language }[]) => new Set(items.map(({ language }) => language)).size === items.length;

const NODE_TYPES = ['ListNode', 'TreeNode'] as const;
const PLAIN_TYPES = ['int', 'long', 'double', 'bool', 'char', 'string'] as const;
/** Of arguments and answers. Each language has its own name for them. */
export const VALUE_TYPES = [
    ...PLAIN_TYPES, ...NODE_TYPES,
    ...[...PLAIN_TYPES, ...NODE_TYPES].map(type => `${type}[]` as const),
    ...PLAIN_TYPES.map(type => `${type}[][]` as const)
] as const;
export type ValueType = (typeof VALUE_TYPES)[number];
/** The order of these is the same in every language. */
export const SORTABLE_TYPES: readonly ValueType[] = ['int[]', 'long[]', 'string[]'];

/** Words that mean something in one of the languages, or that the code around the solution needs */
const TAKEN = new Set(`
abstract alignas alignof and any arguments as asm assert async auto await bool boolean break byte case catch chan char class concept const
constexpr continue debugger declare def default defer del delete do double elif else enum eval except explicit export exports extends extern
fallthrough false final finally float for friend from func function global go goto if implements import in inline instanceof int interface is lambda let
linux long main map module mutable namespace native new nil noexcept nonlocal not null nullptr number operator or package pass private process protected
public raise range register require requires restrict return returnColumnSizes returnSize select self short signed sizeof static string struct super switch symbol synchronized template
this throw throws transient true try type typedef typeid typename typeof undefined union unix unsigned using var virtual void volatile
while with xor yield`.trim().split(/\s+/));
/** In Go, a function can't be named like a package, and would replace what is built in. Parameters may be. */
const TAKEN_BY_GO = new Set('any append bits bufio byte bytes cap cmp copy errors fmt heap init len list make maps math max min os panic rand slices sort strconv strings unicode'.split(' '));
const identifier = z.string().max(40).regex(/^[a-z][A-Za-z0-9]*$/, 'Names start with a small letter, and have only letters and digits')
    .refine(name => !TAKEN.has(name), 'This name has a meaning in one of the languages');

/** The method that users write. The code around it can be made from this, in every language. */
export const signatureSchema = z.object({
    name: identifier,
    params: z.array(z.object({ name: identifier, type: z.enum(VALUE_TYPES) })).min(1, 'Add a parameter').max(10),
    returns: z.enum(VALUE_TYPES),
    /** For answers in any order. They are sorted before they are printed */
    sortAnswer: z.boolean().default(false)
}).superRefine(({ name, params, returns, sortAnswer }, context) => {
    if(TAKEN_BY_GO.has(name)) context.addIssue({ code: 'custom', path: ['name'], message: 'This name has a meaning in Go' });
    const names = [name, ...params.map(param => param.name)];
    if(new Set(names).size < names.length) context.addIssue({ code: 'custom', path: ['params'], message: 'Give everything a different name' });
    if(sortAnswer && !SORTABLE_TYPES.includes(returns)) {
        context.addIssue({ code: 'custom', path: ['sortAnswer'], message: `Only ${SORTABLE_TYPES.join(', ')} can be sorted` });
    }
});
export type Signature = z.infer<typeof signatureSchema>;
export const generateCodeSchema = z.object({ signature: signatureSchema });

/** Everything a setter writes about a problem, except its tests. */
export const problemContentSchema = z.object({
    /** It can't be changed later */
    kind: z.enum(PROBLEM_KINDS).default('code'),
    title: z.string().trim().min(1, 'Write a title').max(200),
    /** The others would be taken for routes */
    slug: z.string().max(200).regex(/^(?!(?:companies|ping|tags)$)[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use small letters, digits and single dashes'),
    difficulty: z.enum(DIFFICULTIES),
    tags: z.array(z.string().trim().min(1).max(50)).max(20),
    /** Who asks it in interviews. Only shown to users with premium */
    companies: z.array(companySchema).max(50).default([]),
    description: z.string().max(100000).refine(text => text.trim(), 'Write a statement'),
    /** For questions, this is the explanation or the model answer, which users only see after they have answered */
    editorial: z.string().max(100000).default(''),
    /** For code: what a good design has, and tests can't see. Users tick it themselves, below the editorial */
    checklist: z.array(z.string().max(300)).max(MAX_CHECKLIST, `There can be at most ${MAX_CHECKLIST} points`).default([]),
    /** Instead of tests and code, for all kinds but `code` */
    question: questionSchema.optional(),
    checker: checkerSchema.default({ type: 'exact' }),
    limits: limitsSchema.default({}),
    signature: signatureSchema.optional(),
    /** The code around the solution, and what users start with */
    codeStubs: z.array(z.object({
        language: z.enum(LANGUAGES), startSnippet: code.default(''), userSnippet: code.default(''), endSnippet: code.default('')
    })).refine(uniqueLanguages, 'Each language can only be there once'),
    /** Reference solutions. Users never see them */
    solutions: z.array(z.object({ language: z.enum(LANGUAGES), code: code.min(1) })).refine(uniqueLanguages, 'Each language can only be there once')
}).refine(({ kind, question }) => fitsKind(kind, question), { path: ['question'], message: 'This doesn\'t fit the kind of problem' });
export type ProblemContent = z.infer<typeof problemContentSchema>;
export type CodeStub = ProblemContent['codeStubs'][number];

/** The version that was open while editing. If there is a newer one by now, the change is refused. */
const baseVersion = z.number().int().min(1);

const { title, slug, difficulty, tags, companies, description, editorial } = problemContentSchema.shape;
/** What a problem can start with. The code around the solution is made from the signature. */
export const problemDraftSchema = z.object({ difficulty, tags, description, editorial, signature: signatureSchema, /** In Python */ solution: code.min(1) });
export type ProblemDraft = z.infer<typeof problemDraftSchema>;

/**
 * Python code that makes the input of one test. If the problem has a signature, it calls test(...) once with the
 * arguments of the method. Otherwise it prints the input.
 */
export const testGeneratorSchema = z.object({
    /** What this test is for, such as "The largest input" */
    purpose: z.string().trim().min(1).max(200),
    code: z.string().min(1).max(5000)
});
export type TestGenerator = z.infer<typeof testGeneratorSchema>;
export const MAX_GENERATORS = 20;

/** Bodies of the requests below /api/v1/admin/problems */
export const createProblemSchema = z.object({ title, kind: problemContentSchema.shape.kind, draft: problemDraftSchema.optional() })
    .refine(({ kind, draft }) => kind === 'code' || !draft, 'Drafts are only for problems with code');

/** One question in a file. The files that come with CodeDex look the same. */
export const importedQuestionSchema = z.object({
    title, slug: slug.optional(), difficulty, tags: tags.default([]), companies, description, editorial,
    question: questionSchema
}).strict();
export type ImportedQuestion = z.input<typeof importedQuestionSchema>;
export const MAX_IMPORTED = 200;
/** Questions with a title that is there already are left out. */
export const importQuestionsSchema = z.object({
    questions: z.array(importedQuestionSchema).min(1, 'There are no questions').max(MAX_IMPORTED, `At most ${MAX_IMPORTED} questions at once`),
    /** Those that lack nothing, if the user may do that */
    isPublished: z.boolean().default(false)
});
export type ImportQuestions = z.input<typeof importQuestionsSchema>;
export type ImportResult = { created: number; published: number; skipped: string[]; /** Drafts that still lack something */ incomplete: { id: string; title: string; missing: string[] }[] };
export const saveProblemSchema = z.object({ baseVersion, content: problemContentSchema });
export const saveTestSchema = z.object({ baseVersion, test: testCaseSchema });
export const moveTestSchema = z.object({ baseVersion, to: z.number().int().min(0) });
export const restoreVersionSchema = z.object({ baseVersion, version: z.number().int().min(1) });
export const changeStatusSchema = z.object({ baseVersion, status: z.enum(PROBLEM_STATUSES) });
export const generateOutputsSchema = z.object({ baseVersion, language: z.enum(LANGUAGES) });
/** The expected outputs come from the reference solution in this language. */
export const generateTestsSchema = generateOutputsSchema.extend({
    generators: z.array(testGeneratorSchema.extend({ isSample: z.boolean().default(false) })).min(1).max(MAX_GENERATORS)
});

/** Bytes of all tests of a problem together. MongoDB can't keep more than 16 MB in one place. */
export const MAX_TESTS_BYTES = 10 * 1024 * 1024;
export const MAX_TESTS = 500;

/** Reference solutions, from the problem service to the evaluator. */
export const VALIDATION_QUEUE = 'ValidationQueue';
export const VALIDATION_JOB = 'ValidationJob';

export const VALIDATION_KINDS = ['check', 'outputs', 'tests'] as const;
export type ValidationKind = (typeof VALIDATION_KINDS)[number];

/** A job in VALIDATION_QUEUE. The evaluator fetches the rest, and sends the result back over REST. */
export const validationJobSchema = z.object({
    validationId: z.string().min(1),
    problemId: z.string().min(1),
    version: z.number().int().min(1),
    language: z.enum(LANGUAGES),
    /**
     * `check` compares what the solution prints with the expected outputs, `outputs` takes it as the expected outputs.
     * `tests` first runs the generators, and then the solution on the inputs they made
     */
    kind: z.enum(VALIDATION_KINDS),
    requestId: z.string().optional()
});
export type ValidationJobData = z.infer<typeof validationJobSchema>;

/** What the evaluator needs to run a reference solution. */
export const validationDataSchema = z.object({
    code: z.string(),
    solutionPosition: solutionPositionSchema,
    testCases: z.array(testCaseSchema),
    checker: checkerSchema,
    limits: limitsSchema,
    /** For `tests`: a Python program that prints the input of the test whose number it reads, from 0 */
    generator: z.object({ code: z.string(), count: z.number().int().min(1).max(MAX_GENERATORS) }).optional()
});
export type ValidationData = z.infer<typeof validationDataSchema>;

export const validationResultSchema = z.object({
    validationId: z.string().min(1),
    language: z.enum(LANGUAGES),
    kind: z.enum(VALIDATION_KINDS),
    verdict: z.enum(VERDICTS),
    passed: z.number().int().min(0),
    total: z.number().int().min(0),
    timeMs: z.number().min(0),
    message: z.string(),
    /** One for each test, if that was asked for and nothing went wrong */
    outputs: z.array(z.string()).optional(),
    /** One for each generator, if that was asked for and the solution compiles */
    tests: z.array(z.union([
        z.object({ input: z.string(), output: z.string() }),
        z.object({ /** Why there is no test */ error: z.string() })
    ])).optional()
});
export type ValidationResult = z.infer<typeof validationResultSchema>;

/** How far the reference solutions of a version got. Languages without a verdict are still running. */
export type ProblemValidation = {
    id: string;
    kind: ValidationKind;
    startedAt: string;
    results: { language: Language; verdict?: Verdict; passed?: number; total?: number; timeMs?: number; message?: string }[];
};

export type AdminProblemSummary = {
    id: string; number?: number; title: string; slug?: string; difficulty: string; kind?: ProblemKind; status: ProblemStatus; authorId?: string; updatedAt?: string;
    /** Users don't see the latest version yet */
    hasChanges: boolean;
};
export type AdminProblem = {
    id: string; status: ProblemStatus; authorId?: string; version: number; publishedVersion?: number;
    content: ProblemContent;
    tests: { count: number; samples: number; bytes: number };
    validation?: ProblemValidation;
    /** What has to be done before this version can be published. Empty if nothing */
    missing: string[];
};
/** Texts are cut off after 300 characters in lists. */
export type AdminTest = { index: number; input: string; output: string; inputLength: number; outputLength: number; isSample: boolean };
export type ProblemVersion = { version: number; actorId: string; action: string; createdAt: string; isPublished: boolean };
/** `hash` changes with the tests, which are too large to compare in the browser. */
export type ProblemVersionDetails = { version: number; content: ProblemContent; tests: AdminProblem['tests'] & { hash: string } };

/** Entries can only be added, by services before they change something. */
export const auditEntrySchema = z.object({
    actorId: z.string().min(1).max(100),
    action: z.string().min(1).max(100),
    /** Such as problem:660ecfa815eb22decb3f592c */
    target: z.string().min(1).max(200),
    before: z.unknown().optional(),
    after: z.unknown().optional(),
    ip: z.string().max(100).optional()
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;
export type AuditLogRow = AuditEntry & { id: string; at: string; actorName?: string };

/** What users may do right now. */
export const siteSettingsSchema = z.object({
    /** Shown on every page. Empty for none */
    announcement: z.string().trim().max(300),
    /** Only admins can submit, run or sign up. Everyone can still read */
    maintenance: z.boolean(),
    registration: z.boolean(),
    submissions: z.boolean(),
    runs: z.boolean(),
    /** Feedback from an AI model. Settings from before version 1.12 don't have it */
    ai: z.boolean().default(true),
    /** Those the judge takes */
    languages: z.array(z.enum(LANGUAGES))
});
export type SiteSettings = z.infer<typeof siteSettingsSchema>;
export const DEFAULT_SETTINGS: SiteSettings = {
    announcement: '', maintenance: false, registration: true, submissions: true, runs: true, ai: true, languages: [...LANGUAGES]
};
/** Languages belong to the judge, so they have a permission and a request of their own. */
export const saveSettingsSchema = siteSettingsSchema.omit({ languages: true });
export const saveLanguagesSchema = siteSettingsSchema.pick({ languages: true });

export type AdminUser = {
    id: string; username: string; email: string; roles: string[]; createdAt: string; twoFactor: boolean;
    suspension?: { reason: string; until?: string };
};
export type AdminUserDetails = AdminUser & { sessions: number; providers: string[] };

/** Which submissions to judge again. At least the problem or one submission. */
export const rejudgeSchema = z.object({
    problemId: z.string().regex(/^[0-9a-f]{24}$/),
    status: z.enum(VERDICTS).optional(),
    language: z.enum(LANGUAGES).optional(),
    /** The count that was shown. If more match by now, nothing happens */
    expected: z.number().int().min(1)
});
export type Rejudge = z.infer<typeof rejudgeSchema>;
export type RejudgeBatch = {
    /** With `submissionId`, only that one is judged again */
    id: string; problemId: string; submissionId?: string; status?: Verdict; language?: Language; actorId: string; createdAt: string;
    total: number; done: number; changed: number; failed: number;
};
export type AdminSubmission = {
    submissionId: string; userId: string; problemId: string; language: Language; status: SubmissionStatus;
    passed?: number; total?: number; timeMs?: number; createdAt: string; isRejudging: boolean;
};

export type QueueInfo = { name: string; paused: boolean; waiting: number; active: number; delayed: number; failed: number };
export type FailedJob = { id: string; name: string; error: string; attempts: number; failedAt?: string; data: string };

/** Evaluators write this to Redis every few seconds, under WORKER_KEY and their name. The key runs out when they stop. */
export const WORKER_KEY = 'judge:worker:';
export const workerInfoSchema = z.object({
    name: z.string(), startedAt: z.string(), concurrency: z.number(), active: z.number(), memoryMb: z.number(), docker: z.boolean()
});
export type WorkerInfo = z.infer<typeof workerInfoSchema>;

export type AdminStats = {
    /** The last 24 hours, oldest first, also those without submissions */
    perHour: { hour: string; count: number }[];
    /** Of the last 24 hours */
    verdicts: Partial<Record<Verdict, number>>;
    activeUsers: { day: number; week: number };
    /** From submitting to the verdict, for 95 of 100 submissions. Missing without any */
    p95Ms?: number;
    /** Waiting for the judge right now */
    waiting: number;
};
