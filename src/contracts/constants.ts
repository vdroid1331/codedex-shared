export const LANGUAGES = ['CPP', 'JAVA', 'PYTHON', 'JAVASCRIPT', 'TYPESCRIPT', 'C', 'GO', 'SQL', 'MYSQL', 'PANDAS', 'BASH', 'PYTORCH', 'KOTLIN'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * `monaco` and `ace` are what the two editors call the language. The time limit of a problem is
 * multiplied by `timeFactor`. How it is compiled and run is up to the evaluator.
 */
export const LANGUAGE_INFO: Record<Language, { name: string, monaco: string, ace: string, timeFactor: number }> = {
    CPP: { name: 'C++', monaco: 'cpp', ace: 'c_cpp', timeFactor: 1 },
    JAVA: { name: 'Java', monaco: 'java', ace: 'java', timeFactor: 2 }, // starts slowly
    PYTHON: { name: 'Python', monaco: 'python', ace: 'python', timeFactor: 2 }, // interpreted
    JAVASCRIPT: { name: 'JavaScript', monaco: 'javascript', ace: 'javascript', timeFactor: 2 },
    TYPESCRIPT: { name: 'TypeScript', monaco: 'typescript', ace: 'typescript', timeFactor: 2 },
    C: { name: 'C', monaco: 'c', ace: 'c_cpp', timeFactor: 1 },
    GO: { name: 'Go', monaco: 'go', ace: 'golang', timeFactor: 1 },
    SQL: { name: 'PostgreSQL', monaco: 'pgsql', ace: 'pgsql', timeFactor: 2 }, // its time includes making the tables
    MYSQL: { name: 'MySQL', monaco: 'mysql', ace: 'mysql', timeFactor: 2 },
    PANDAS: { name: 'Pandas', monaco: 'python', ace: 'python', timeFactor: 2 },
    BASH: { name: 'Bash', monaco: 'shell', ace: 'sh', timeFactor: 2 }, // starts a process for each command
    PYTORCH: { name: 'PyTorch', monaco: 'python', ace: 'python', timeFactor: 4 }, // takes a moment to load
    KOTLIN: { name: 'Kotlin', monaco: 'kotlin', ace: 'kotlin', timeFactor: 2 }
};

/**
 * Those for problems about tables. The input of a test is SQL that makes the tables, and the output
 * is the table that was found, as CSV. A solution is a query, or in Pandas, a function that takes
 * the tables by their names.
 */
export const TABLE_LANGUAGES = ['SQL', 'MYSQL', 'PANDAS'] as const satisfies readonly Language[];
export const isTableLanguage = (language: Language): boolean => (TABLE_LANGUAGES as readonly Language[]).includes(language);

/** Those for problems about files. The input of a test is what is in the file, and a solution is a script that prints the answer. */
export const SCRIPT_LANGUAGES = ['BASH'] as const satisfies readonly Language[];
export const isScriptLanguage = (language: Language): boolean => (SCRIPT_LANGUAGES as readonly Language[]).includes(language);

/**
 * Those for problems about machine learning, besides Python, which has NumPy. A solution is a function
 * that takes and returns tensors. The input of a test has an argument in each line, as JSON.
 */
export const TENSOR_LANGUAGES = ['PYTORCH'] as const satisfies readonly Language[];
export const isTensorLanguage = (language: Language): boolean => (TENSOR_LANGUAGES as readonly Language[]).includes(language);

/** Those that only problems about classes have, besides the ones for methods: about design, and about mobile apps. */
export const CLASS_LANGUAGES = ['KOTLIN'] as const satisfies readonly Language[];
const isClassLanguage = (language: Language): boolean => (CLASS_LANGUAGES as readonly Language[]).includes(language);

/** Those that a method can be written in. */
export const METHOD_LANGUAGES = LANGUAGES.filter(language => !isTableLanguage(language) && !isScriptLanguage(language) && !isTensorLanguage(language) && !isClassLanguage(language));

/** The code before a script. The input always ends with a line break in the file, or `read` would miss the last line. */
export const scriptStart = (file: string): string => `sed '$a\\' > ${file}`;

/** What users start with in problems about tables. There is no code around it. */
export const TABLE_STUBS: Record<(typeof TABLE_LANGUAGES)[number], string> = {
    SQL: '-- Write your query here\n',
    MYSQL: '-- Write your query here\n',
    PANDAS: 'import pandas as pd\n\n# The parameters are the tables that you need, by their names\ndef solve(my_table: pd.DataFrame) -> pd.DataFrame:\n    # Write your code here\n    pass\n'
};

/** CE is a compile error, IE means the judge itself failed. */
export const VERDICTS = ['AC', 'WA', 'TLE', 'MLE', 'RE', 'CE', 'IE'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const SUBMISSION_STATUSES = ['PENDING', 'RUNNING', ...VERDICTS] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** Whether a submission has its final verdict. */
export const isJudged = (status: SubmissionStatus): status is Verdict => (VERDICTS as readonly string[]).includes(status);

/** DONE means that the program ran: each case has its own verdict. */
export const RUN_STATUSES = ['PENDING', 'DONE', 'CE', 'IE'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

/** What users answer with: code, one of some options or a number, or a text. Problems without a kind take code. */
export const PROBLEM_KINDS = ['code', 'choice', 'written', 'page'] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Submission service to evaluator. */
export const SUBMISSION_QUEUE = 'SubmissionQueue';
export const SUBMISSION_JOB = 'SubmissionJob';

/** Evaluator to submission service. */
export const EVALUATION_QUEUE = 'EvaluationQueue';
export const EVALUATION_JOB = 'EvaluationJob';

/** Code that a user tries out, without saving a submission. The result is the return value of the job. */
export const RUN_QUEUE = 'RunQueue';
export const RUN_JOB = 'RunJob';

/** Redis pub/sub channel for live progress, from the evaluator to the socket service. */
export const PROGRESS_CHANNEL = 'submission:progress';

/** Redis pub/sub channel for finished runs, from the evaluator to the socket service. */
export const RUN_RESULT_CHANNEL = 'run:result';

export const SOCKET_EVENTS = {
    /** Browser to server. Not used since 1.2: the user comes from the access token */
    setUserId: 'setUserId',
    /** Server to browser: a SubmissionProgress */
    progress: 'submissionProgress',
    /** Server to browser: a SubmissionResult */
    result: 'submissionPayloadResponse',
    /** Server to browser: a RunResult */
    runResult: 'runResult',
    /** Server to browser: a Notification */
    notification: 'notification',
    /** Server to browser: an AIFeedback */
    aiResult: 'aiResult'
} as const;

/** Carries a short-lived token when our services call each other. */
export const SERVICE_TOKEN_HEADER = 'x-service-token';
/** Replaced by SERVICE_TOKEN_HEADER in 1.2 */
export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const REQUEST_ID_HEADER = 'x-request-id';

export const MAX_CODE_LENGTH = 65536;
/** Of the input a user writes for a run */
export const MAX_INPUT_LENGTH = 65536;
