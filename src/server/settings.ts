import { DEFAULT_SETTINGS, type SiteSettings, siteSettingsSchema } from '../contracts/admin.js';
import { type AuthUser, hasPermission } from './auth.js';
import { ClosedError } from './errors.js';

/** The auth service keeps the settings in its database, and a copy for everyone here. */
export const SETTINGS_KEY = 'site:settings';
const CACHE_MS = 3000;

type RedisGetter = { get(key: string): Promise<string | null> };

/** Returns a function that tells the current settings, at most a few seconds old. */
export function createSettingsReader(redis: RedisGetter) {
    let known = DEFAULT_SETTINGS;
    let readAt = -Infinity;
    return async (): Promise<SiteSettings> => {
        if(performance.now() - readAt < CACHE_MS) return known;
        try {
            const text = await redis.get(SETTINGS_KEY);
            known = text === null ? DEFAULT_SETTINGS : siteSettingsSchema.parse(JSON.parse(text));
            readAt = performance.now();
        } catch {
            // Go on with those from before
        }
        return known;
    };
}

type Feature = 'registration' | 'submissions' | 'runs' | 'ai';
const CLOSED: Record<Feature, string> = {
    registration: 'New accounts can\'t be made right now',
    submissions: 'Submitting is turned off right now. Your code is still in your browser.',
    runs: 'Running code is turned off right now. Your code is still in your browser.',
    ai: 'AI feedback is turned off right now'
};

/** Throws if this is turned off. Admins can still try things during maintenance. */
export function checkOpen(settings: SiteSettings, feature: Feature, user?: AuthUser) {
    if(!settings[feature]) throw new ClosedError(CLOSED[feature]);
    if(settings.maintenance && !(user && hasPermission(user, 'queue:manage'))) {
        throw new ClosedError('CodeDex is being worked on. Please try again later.');
    }
}
