// Premium, which is paid in advance and doesn't renew by itself.
import { z } from 'zod';

export const PLAN_IDS = ['monthly', 'yearly'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type Plan = {
    id: PlanId; name: string; months: number;
    /** In the smallest unit, such as paise */
    amount: number; currency: string;
};
export const PLANS: readonly Plan[] = [
    { id: 'monthly', name: 'One month', months: 1, amount: 49900, currency: 'INR' },
    { id: 'yearly', name: 'One year', months: 12, amount: 399900, currency: 'INR' }
];

export const checkoutSchema = z.object({ plan: z.enum(PLAN_IDS) });

export const ORDER_STATUSES = ['open', 'paid', 'failed', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Order = { id: string; plan: PlanId; amount: number; currency: string; status: OrderStatus; createdAt: string; paidAt?: string };

/** `isOpen` is false without a payment provider. `isTest` means that no money moves. */
export type Billing = { isOpen: boolean; isTest: boolean; plans: readonly Plan[] };
