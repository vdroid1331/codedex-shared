// Guided projects, which users build on their own computer, in milestones.
import { z } from 'zod';

import type { Difficulty } from './constants.js';
import type { ArticleSummary } from './learn.js';
import type { ListedProblem } from './practice.js';

/** In the order of the page. */
export const PROJECT_TRACKS = ['Software engineering', 'Backend', 'Frontend', 'Mobile', 'Data engineering', 'Data analysis', 'Machine learning', 'AI engineering', 'Forward deployed'] as const;
export type ProjectTrack = (typeof PROJECT_TRACKS)[number];

export type ProjectSummary = {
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
    /** It is done when all of them are checked. Nobody but the user can tell */
    checklist: ProjectItem[];
    articles: ArticleSummary[];
    problems: ListedProblem[];
};
export type ProjectLinks = { repoUrl: string; demoUrl: string };
export type ProjectDetails = Omit<ProjectSummary, 'milestones'> & {
    /** Markdown, with diagrams like statements */
    content: string;
    milestones: ProjectMilestone[];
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
