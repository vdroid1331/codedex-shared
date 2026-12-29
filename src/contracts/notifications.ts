// What users are told about: comments, moderation, contests and ratings.
import { z } from 'zod';

/** Users decide for each of these where they are told. */
export const NOTIFICATION_TOPICS = ['discussions', 'moderation', 'contests', 'ratings'] as const;
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number];

const id = z.string().regex(/^[0-9a-f]{24}$/);
const text = z.string().max(500);
const inContest = { contestId: id, title: text };

/** The facts only. describeNotification makes a sentence of them. */
export const notificationContentSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('comment'), postId: id, title: text, by: text }),
    /** `title` is that of the post, here and above */
    z.object({ kind: z.literal('reply'), postId: id, title: text, by: text }),
    /** By a moderator, about a post or comment of the user. `about` is how it begins */
    z.object({ kind: z.literal('moderation'), action: z.enum(['hidden', 'shown', 'warned']), type: z.enum(['post', 'comment']), postId: id, about: text }),
    z.object({ kind: z.literal('contest-soon'), ...inContest, startsAt: z.iso.datetime() }),
    z.object({ kind: z.literal('announcement'), ...inContest, text }),
    /** Without a reason, the user is back in the standings */
    z.object({ kind: z.literal('disqualified'), ...inContest, reason: text.optional() }),
    z.object({ kind: z.literal('rating'), ...inContest, rank: z.number().int(), before: z.number().int(), after: z.number().int() })
]);
export type NotificationContent = z.infer<typeof notificationContentSchema>;

const TOPIC_OF: Record<NotificationContent['kind'], NotificationTopic> = {
    comment: 'discussions', reply: 'discussions', moderation: 'moderation',
    'contest-soon': 'contests', announcement: 'contests', disqualified: 'contests', rating: 'ratings'
};
export const topicOf = ({ kind }: NotificationContent) => TOPIC_OF[kind];

/** As a sentence, and the page it is about. The same on the screen and in emails. */
export function describeNotification(content: NotificationContent): { text: string; path: string } {
    const path = 'postId' in content ? `/discuss/${content.postId}` : `/contests/${content.contestId}`;
    switch(content.kind) {
        // It could be anywhere among the best ones
        case 'comment': return { path: `${path}?sort=new`, text: `${content.by} commented on “${content.title}”` };
        case 'reply': return { path, text: `${content.by} replied to you in “${content.title}”` };
        case 'moderation': {
            const verb = { hidden: 'has hidden', shown: 'shows', warned: 'has warned you about' }[content.action];
            return { path, text: `A moderator ${verb} your ${content.type} “${content.about}”${content.action === 'shown' ? ' again' : ''}` };
        }
        case 'contest-soon': return { path, text: `${content.title} starts soon` };
        case 'announcement': return { path, text: `${content.title}: ${content.text}` };
        case 'disqualified': return {
            path,
            text: content.reason ? `You were taken out of the standings of ${content.title}: ${content.reason}` : `You are back in the standings of ${content.title}`
        };
        case 'rating': return { path, text: `Your rating after ${content.title}: ${content.before} → ${content.after}` };
    }
}

/** To the auth service, which saves notifications and sends them on. */
export const NOTIFICATION_QUEUE = 'NotificationQueue';
export const NOTIFICATION_JOB = 'NotificationJob';
export const MAX_RECIPIENTS = 500;
export const notificationJobSchema = z.object({
    /** Of the event. Nobody is told twice about the same one, even if the job runs again */
    key: z.string().min(1).max(200),
    userIds: z.array(z.string().min(1).max(100)).min(1).max(MAX_RECIPIENTS),
    content: notificationContentSchema
});
export type NotificationJob = z.infer<typeof notificationJobSchema>;

export const notificationSchema = z.object({ id: z.string(), content: notificationContentSchema, createdAt: z.string(), isRead: z.boolean() });
export type Notification = z.infer<typeof notificationSchema>;

/** Redis pub/sub channel for new notifications, from the auth service to the socket service. */
export const NOTIFICATION_CHANNEL = 'notification:new';
/** A message on NOTIFICATION_CHANNEL. */
export const notificationMessageSchema = z.object({ userId: z.string().min(1), notification: notificationSchema });
export type NotificationMessage = z.infer<typeof notificationMessageSchema>;

const choice = z.object({ app: z.boolean(), email: z.boolean() });
export const notificationSettingsSchema = z.object({
    discussions: choice,
    // Users have to know what moderators do with their texts
    moderation: choice.extend({ app: z.literal(true) }),
    contests: choice,
    ratings: choice
});
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
/** Emails only for those who want them. */
export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
    discussions: { app: true, email: false },
    moderation: { app: true, email: false },
    contests: { app: true, email: false },
    ratings: { app: true, email: false }
};
