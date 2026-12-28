export const LANGUAGES = ['CPP', 'JAVA', 'PYTHON'] as const;
export type Language = (typeof LANGUAGES)[number];

/** CE is a compile error, IE means the judge itself failed. */
export const VERDICTS = ['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'IE'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const SUBMISSION_STATUSES = ['PENDING', ...VERDICTS] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Submission service to evaluator. */
export const SUBMISSION_QUEUE = 'SubmissionQueue';
export const SUBMISSION_JOB = 'SubmissionJob';

/** Evaluator to submission service. */
export const EVALUATION_QUEUE = 'EvaluationQueue';
export const EVALUATION_JOB = 'EvaluationJob';

/** Redis pub/sub channel for live progress, from the evaluator to the socket service. */
export const PROGRESS_CHANNEL = 'submission:progress';

export const SOCKET_EVENTS = {
    /** Browser to server */
    setUserId: 'setUserId',
    /** Server to browser: a SubmissionProgress */
    progress: 'submissionProgress',
    /** Server to browser: a SubmissionResult */
    result: 'submissionPayloadResponse'
} as const;

/** Carries the key that our services use to call each other. */
export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const REQUEST_ID_HEADER = 'x-request-id';

export const MAX_CODE_LENGTH = 65536;
