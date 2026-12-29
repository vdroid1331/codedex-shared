import { z } from 'zod';

/**
 * What code checks. Roles are bundles of these, stored by the auth service, so never check
 * for a role by its name.
 */
export const PERMISSIONS = [
    'submission:create', 'submission:read:own', 'submission:read:any', 'submission:rejudge',
    'problem:create', 'problem:update:own', 'problem:update:any', 'problem:publish', 'problem:archive',
    'discussion:moderate', 'contest:manage',
    'user:suspend', 'role:assign',
    'queue:manage', 'audit:read', 'settings:manage',
    /** Also for every user who has paid for it, see billing.ts */
    'premium:use',
    /** Send code to an AI model for feedback */
    'ai:use'
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLES = ['user', 'setter', 'moderator', 'admin', 'super-admin'] as const;
export type Role = (typeof ROLES)[number];

export const OAUTH_PROVIDERS = ['google', 'github'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const MIN_PASSWORD_LENGTH = 10;

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter an email address'));
const username = z.string().trim().regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9_-]{1,18})[a-zA-Z0-9]$/, 'Use 3 to 20 letters, digits, - or _, and start and end with a letter or digit');
const newPassword = z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`).max(200);
const token = z.string().min(20).max(200);
/** From an authenticator app, or a recovery code */
const code = z.string().trim().min(6).max(30);

/** Bodies of the POST requests below /api/v1/auth */
export const registerSchema = z.object({ email, username, password: newPassword });
/** The account is only made now. By then, someone else can have taken the username */
export const verifyEmailSchema = z.object({ token, username: username.optional() });
export const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token, password: newPassword });
/** After a login that was answered with a challenge */
export const verifyTwoFactorSchema = z.object({ challenge: token, code });
export const twoFactorCodeSchema = z.object({ code });

/** Bodies of the PUT requests below /api/v1/users/:id */
export const assignRolesSchema = z.object({ roles: z.array(z.enum(ROLES)).min(1).max(ROLES.length) });
export const setStatusSchema = z.object({
    status: z.enum(['active', 'suspended']),
    /** The user sees it when they try to log in */
    reason: z.string().trim().max(500).default(''),
    /** When a suspension ends by itself. Without it, somebody has to end it */
    until: z.iso.datetime().refine(date => new Date(date) > new Date(), 'Choose a time in the future').optional()
});

export const currentUserSchema = z.object({
    id: z.string(),
    email: z.string(),
    username: z.string(),
    roles: z.array(z.string()),
    /** Without those of roles that need two-factor login, until it is on */
    permissions: z.array(z.string()),
    twoFactor: z.boolean(),
    /** A role of this user only works once two-factor login is on */
    needsTwoFactor: z.boolean(),
    hasPassword: z.boolean(),
    /** Until when they have paid. It can be over. Missing for users who never did */
    premiumUntil: z.string().optional()
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

/** Answer to a login or refresh. The refresh token is in a cookie that scripts can't read. */
export const signedInSchema = z.object({
    accessToken: z.string(),
    /** Seconds until the access token runs out */
    expiresIn: z.number(),
    user: currentUserSchema
});
export type SignedIn = z.infer<typeof signedInSchema>;

/** Answer to a login that needs a code too: send it with the challenge to /2fa/verify. */
export type TwoFactorChallenge = { challenge: string };

export type LoginSession = { id: string; userAgent: string; createdAt: string; lastUsedAt: string; current: boolean };
