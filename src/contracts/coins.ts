// Coins, which users earn by practicing and spend in the store. They can't be bought, sent or paid out.
import { z } from 'zod';

const id = z.string().regex(/^[0-9a-f]{24}$/);
/** Of coins, days begin at midnight UTC, like those of the daily problem. */
const day = z.iso.date();

export const COINS = {
    visit: 1,
    /** After 30 days in a row */
    visits: 30,
    daily: 10,
    /** For the daily problem of every day in a month */
    dailyMonth: 50,
    /** For a submission in a rated contest */
    contest: 5,
    /** And more for the first three */
    contestRanks: [200, 100, 50]
} as const;
export const VISITS_IN_A_ROW = 30;
/** With fewer, being among the first three is worth nothing extra. */
export const MIN_RANKED_PARTICIPANTS = 10;

export const PRICES = { 'premium-month': 2000, 'missed-day': 50 } as const;
export type StoreItem = keyof typeof PRICES;
/** How old a missed day can be, and how many a user can fill in each month. */
export const MISSED_DAYS_BACK = 30;
export const MAX_FILLED_DAYS = 3;

/** What coins were earned with, or spent on. Only the facts: coinsFor and describeCoins make the rest of them. */
export const coinReasonSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('visit'), date: day }),
    z.object({ kind: z.literal('visits'), date: day }),
    z.object({ kind: z.literal('daily'), date: day }),
    z.object({ kind: z.literal('daily-month'), month: z.string().regex(/^\d{4}-\d{2}$/) }),
    z.object({ kind: z.literal('contest'), contestId: id, title: z.string().max(500), rank: z.number().int().min(1), participants: z.number().int().min(1) }),
    z.object({ kind: z.literal('premium-month') }),
    z.object({ kind: z.literal('missed-day'), date: day })
]);
export type CoinReason = z.infer<typeof coinReasonSchema>;

/** Below zero for what is bought. */
export function coinsFor(reason: CoinReason): number {
    switch(reason.kind) {
        case 'visit': return COINS.visit;
        case 'visits': return COINS.visits;
        case 'daily': return COINS.daily;
        case 'daily-month': return COINS.dailyMonth;
        case 'contest': return COINS.contest + (reason.participants >= MIN_RANKED_PARTICIPANTS ? COINS.contestRanks[reason.rank - 1] ?? 0 : 0);
        default: return -PRICES[reason.kind];
    }
}

const toDate = (date: string, options: Intl.DateTimeFormatOptions) => new Date(date).toLocaleDateString('en', { ...options, timeZone: 'UTC' });

export function describeCoins(reason: CoinReason): string {
    switch(reason.kind) {
        case 'visit': return 'Daily visit';
        case 'visits': return `${VISITS_IN_A_ROW} days in a row`;
        case 'daily': return `Daily problem of ${toDate(reason.date, { day: 'numeric', month: 'long' })}`;
        case 'daily-month': return `Every daily problem in ${toDate(reason.month, { month: 'long', year: 'numeric' })}`;
        case 'contest': return `${reason.title}, rank ${reason.rank}`;
        case 'premium-month': return 'One month of premium';
        case 'missed-day': return `Filled in ${toDate(reason.date, { day: 'numeric', month: 'long' })}`;
    }
}

export const buyItemSchema = z.discriminatedUnion('item', [
    z.object({ item: z.literal('premium-month') }),
    z.object({ item: z.literal('missed-day'), date: day })
]);
export type BuyItem = z.infer<typeof buyItemSchema>;

export const walletSchema = z.object({
    balance: z.number().int(),
    hasVisitedToday: z.boolean(),
    /** Since the last reward for VISITS_IN_A_ROW */
    visitsInRow: z.number().int(),
    /** How many daily problems the user solved in time this month */
    dailyThisMonth: z.number().int(),
    /** How many missed days can still be filled in this month */
    fillsLeft: z.number().int()
});
export type Wallet = z.infer<typeof walletSchema>;
export type CoinEntry = { id: string; amount: number; reason: CoinReason; at: string };

/** To the auth service, which has the coins. */
export const COIN_QUEUE = 'CoinQueue';
export const COIN_JOB = 'CoinJob';
/** The same reason counts once for each user, even if the job runs again. */
export const coinJobSchema = z.object({
    userId: z.string().min(1).max(100),
    // The others follow from these, or start in the auth service
    reason: coinReasonSchema.refine(({ kind }) => kind === 'daily' || kind === 'contest', 'Other services can only report these')
});
export type CoinJob = z.infer<typeof coinJobSchema>;
