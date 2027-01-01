// Projects, which users build in milestones: on their own computer, in the browser, or in the sandbox of the judge.
import { z } from 'zod';

import type { Difficulty } from './constants.js';
import type { ArticleSummary } from './learn.js';
import type { ListedProblem } from './practice.js';
import type { ProjectEnvironment } from './projectRuns.js';
import type { PageTest } from './questions.js';
import type { WorkspaceFiles } from './workspaces.js';

/** In the order of the page. */
export const PROJECT_TRACKS = ['Software engineering', 'Backend', 'Frontend', 'Mobile', 'Data engineering', 'Data analysis', 'Machine learning', 'AI engineering', 'Forward deployed'] as const;
export type ProjectTrack = (typeof PROJECT_TRACKS)[number];

export const PROJECT_KINDS = ['guided', 'browser', 'sandbox'] as const;
/** With "guided", users work on their own computer, and nobody but them can tell what is done. With the others, tests do: in the browser, or in the sandbox of the judge. */
export type ProjectKind = (typeof PROJECT_KINDS)[number];

export type ProjectSummary = {
    kind: ProjectKind;
    slug: string; title: string; summary: string; track: ProjectTrack; level: Difficulty;
    /** About how long it takes */
    hours: number;
    skills: string[];
    milestones: number;
    /** How many milestones are done. Missing for guests */
    done?: number;
};
export type ProjectItem = {
    id: string;
    /** Markdown */
    text: string;
    /** Missing for guests */
    isChecked?: boolean;
};
export type ProjectMilestone = {
    id: string; title: string;
    /** Markdown: the goal, and what matters */
    text: string;
    hints: string[];
    /** It is done when all of them are checked */
    checklist: ProjectItem[];
    articles: ArticleSummary[];
    problems: ListedProblem[];
    /** Of a project that is built here: one for each item of the checklist */
    tests?: PageTest[];
};
export type ProjectLinks = { repoUrl: string; demoUrl: string };
export type ProjectDetails = Omit<ProjectSummary, 'milestones'> & {
    /** Markdown, with diagrams like statements */
    content: string;
    milestones: ProjectMilestone[];
    /** What one starts with, if it is built here. `setup` runs before each test. With `sandbox`, the judge runs it, and `command` starts the program */
    workspace?: { files: WorkspaceFiles; setup: string; sandbox?: { environment: ProjectEnvironment; command: string } };
    /** Of this user. Empty until they add some, and missing for guests */
    links?: ProjectLinks;
    /** The post in which this user shows it */
    postId?: string;
};

const MAX_URL_LENGTH = 300;
/** Only https, and no name or password in it. It is only ever shown as a link, never loaded. */
const isSafeUrl = (value: string) => {
    if(!URL.canParse(value)) return false;
    const { protocol, username, password, hostname } = new URL(value);
    return protocol === 'https:' && !username && !password && hostname.includes('.');
};
const link = z.string().trim().max(MAX_URL_LENGTH).refine(value => value === '' || isSafeUrl(value), 'Write an address that begins with https://');

/** Bodies of PUT /api/v1/projects/:slug/items/:id and /api/v1/projects/:slug/links. */
export const saveItemSchema = z.object({ isChecked: z.boolean() });
export const saveLinksSchema = z.object({ repoUrl: link, demoUrl: link.default('') });
/** The slug of a project. */
export const projectSlug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(100);
