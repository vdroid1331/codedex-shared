// Rooms in which users write code together. All of this goes through the socket.
import { z } from 'zod';

import { type Language, LANGUAGES, MAX_CODE_LENGTH } from './constants.js';
import { runResultSchema, submissionResultSchema } from './schemas.js';

export const PAIR_EVENTS = {
    /** Browser to server, each with an answer */
    create: 'pair:create',
    join: 'pair:join',
    leave: 'pair:leave',
    /** Closes the room for everyone. Only for who opened it */
    end: 'pair:end',
    /** In both directions. A change to the code, as an update of Yjs */
    update: 'pair:update',
    /** In both directions. Where the cursors are */
    awareness: 'pair:awareness',
    /** In both directions. What somebody ran or submitted */
    result: 'pair:result',
    /** Server to browser */
    members: 'pair:members',
    ended: 'pair:ended'
} as const;

export const MAX_PAIR_MEMBERS = 5;
/** After this long without a change, a room is gone. */
export const PAIR_ROOM_HOURS = 24;
/** Bytes of one update */
export const MAX_PAIR_UPDATE = 256 * 1024;

export const pairRoomIdSchema = z.string().regex(/^[\w-]{22}$/);

export const createPairSchema = z.object({
    problemId: z.string().regex(/^[0-9a-f]{24}$/),
    language: z.enum(LANGUAGES),
    /** What each language starts with */
    code: z.partialRecord(z.enum(LANGUAGES), z.string().max(MAX_CODE_LENGTH))
}).refine(({ code, language }) => code[language] !== undefined, 'There is no code in this language');
export type CreatePair = z.infer<typeof createPairSchema>;

export const joinPairSchema = z.object({
    roomId: pairRoomIdSchema,
    /** Of the document in this browser, to tell whose cursor is whose */
    clientId: z.number().int().min(0).max(0xffffffff)
});

export type PairMember = { userId: string; username: string; clientId: number };
export type PairRoom = { id: string; problemId: string; ownerId: string };
/** `state` has the whole document. */
export type JoinedPair = { room: PairRoom; state: Uint8Array; members: PairMember[] };
/** What the server answers to an event. */
export type PairAnswer<T> = { data: T; error?: undefined } | { data?: undefined; error: string };

/** What everybody in the room gets to see after a run or a submission. */
export const pairResultSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('run'), result: runResultSchema }),
    z.object({ kind: z.literal('submission'), result: submissionResultSchema })
]);
export type PairResult = z.infer<typeof pairResultSchema> & { username: string };

/** Names in the document of a room. */
export const PAIR_DOCUMENT = {
    code: (language: Language) => `code.${language}`,
    /** A map with the `language` that is open */
    room: 'room'
} as const;
