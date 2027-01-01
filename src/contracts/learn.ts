// Articles, and roadmaps that lead through articles, problems and study plans.
import { z } from 'zod';

import { type ListedProblem } from './practice.js';
import { type ProjectSummary } from './projects.js';

/** In the order of the page. */
export const ARTICLE_TOPICS = ['Algorithms', 'Computer science basics', 'System design', 'Software engineering', 'Data', 'Machine learning', 'Language models', 'Web and mobile', 'Interviews'] as const;
export type ArticleTopic = (typeof ARTICLE_TOPICS)[number];

export type ArticleSummary = {
    slug: string; title: string; summary: string; topic: ArticleTopic;
    /** How long it takes to read */
    minutes: number;
    /** Missing for guests */
    isRead?: boolean;
};
export type ArticleDetails = ArticleSummary & {
    /** Markdown, with formulas, charts and diagrams like statements */
    content: string;
    /** Choice questions. Their answers are in the page of each, as for everyone */
    quiz: ListedProblem[];
    /** The next one of the same topic */
    next?: { slug: string; title: string };
    roadmaps: { slug: string; title: string }[];
};

export type RoadmapSummary = {
    slug: string; title: string; summary: string;
    /** Such as "10 weeks" */
    duration: string;
    steps: number;
    /** How many steps are done. Missing for guests */
    done?: number;
};
/** Some problems of a study plan, or of one section of it. */
export type RoadmapPlan = {
    id: string; title: string;
    section?: { name: string; start: number };
    /** How many of its problems are enough for this step */
    goal: number;
    solved?: number;
};
export type RoadmapStep = {
    id: string; title: string;
    /** Markdown: what it is about, and when one is ready to go on */
    text: string;
    /** The ids of the steps before it */
    after: string[];
    articles: ArticleSummary[];
    problems: ListedProblem[];
    projects: ProjectSummary[];
    plans: RoadmapPlan[];
    /** Articles to read, problems to solve and projects to build. `done` and `isDone` are missing for guests */
    total: number;
    done?: number;
    isDone?: boolean;
    /** The user said so, without doing all of it */
    isKnown?: boolean;
};
export type RoadmapDetails = RoadmapSummary & { stages: { title: string; steps: RoadmapStep[] }[] };

/** Bodies of PUT /api/v1/articles/:slug/read and /api/v1/roadmaps/:slug/steps/:id/known. */
export const saveReadSchema = z.object({ isRead: z.boolean() });
export const saveKnownSchema = z.object({ isKnown: z.boolean() });
