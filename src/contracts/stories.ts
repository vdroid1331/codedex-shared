// Stories from the life of a user, for interviews about behavior. Only their owner ever sees them.
import { z } from 'zod';

/** In the order of the STAR form, and what somebody took from it. */
export const STORY_PARTS = ['situation', 'task', 'action', 'result', 'learned'] as const;
export type StoryPart = (typeof STORY_PARTS)[number];
export const STORY_PART_NAMES: Record<StoryPart, string> = { situation: 'Situation', task: 'Task', action: 'Action', result: 'Result', learned: 'What I learned' };
export const MAX_STORY_PART_LENGTH = 3000;
/** For one user */
export const MAX_STORIES = 200;
export const MAX_STORY_QUESTIONS = 30;

const part = z.string().trim().max(MAX_STORY_PART_LENGTH).default('');

/** Body of POST /api/v1/stories and PUT /api/v1/stories/:id */
export const saveStorySchema = z.object({
    title: z.string().trim().min(1, 'Give it a title').max(100),
    situation: part, task: part, action: part, result: part, learned: part,
    /** The questions that it answers */
    problemIds: z.array(z.string().regex(/^[0-9a-f]{24}$/)).max(MAX_STORY_QUESTIONS, `A story can have at most ${MAX_STORY_QUESTIONS} questions`).default([])
        .transform(ids => [...new Set(ids)])
});
export type SaveStory = z.input<typeof saveStorySchema>;

export type Story = z.output<typeof saveStorySchema> & { id: string; updatedAt: string };
export type StorySummary = Pick<Story, 'id' | 'title' | 'updatedAt' | 'problemIds'> & {
    /** The beginning */
    preview: string;
    /** Parts without any text */
    missing: StoryPart[];
};

export const missingIn = (story: Partial<Record<StoryPart, string>>): StoryPart[] => STORY_PARTS.filter(part => !story[part]?.trim());

/** As one text, for an answer to a question and for the AI. Only has the parts with something in them. */
export const storyToText = (story: Partial<Record<StoryPart, string>>): string =>
    STORY_PARTS.filter(part => story[part]?.trim()).map(part => `${STORY_PART_NAMES[part]}: ${story[part]!.trim()}`).join('\n\n');
