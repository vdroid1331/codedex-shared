// Which day it is. The same for everyone, wherever they are: from midnight to midnight in India.

export const TIME_ZONE = 'Asia/Kolkata';
/** India has no summer time, so this is always right. */
const AHEAD_OF_UTC_MS = 5.5 * 60 * 60 * 1000;

const read = (date: Date | number) => new Date(new Date(date).getTime() + AHEAD_OF_UTC_MS).toISOString();

/** Such as 2026-12-29 */
export const toDay = (date: Date | number = Date.now()) => read(date).slice(0, 10);

/** The midnight with which a day such as 2026-12-29 begins. */
export const startOfDay = (day: string) => new Date(Date.parse(day) - AHEAD_OF_UTC_MS);

/** For texts of services. Such as 2026-12-29 14:05 IST */
export const toTimeText = (date: Date | number) => `${read(date).slice(0, 16).replace('T', ' ')} IST`;
