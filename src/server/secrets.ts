const HIDDEN = '[hidden]';

/** What secrets look like, wherever they come from. */
const PATTERNS: [pattern: RegExp, replacement: string][] = [
    [/([a-z][a-z\d+.-]*:\/\/)[^\s:/@"']*:[^\s/@"']+@/gi, `$1${HIDDEN}@`], // mongodb+srv://user:password@host
    [/\b(Bearer|Basic)\s+[\w.~+/=-]{8,}/gi, `$1 ${HIDDEN}`],
    [/\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*/g, HIDDEN], // an access token
    [/([?&#](?:access_token|token|code|key|secret|password)=)[^&\s"'\\#]+/gi, `$1${HIDDEN}`]
];
const SECRET_NAME = /(KEY|SECRET|PASSWORD|TOKEN)$/;
const MIN_LENGTH = 12; // shorter ones could also be ordinary words

let known: { count: number, values: string[] } | undefined;

/** The secrets of this process: keys by their name, and the passwords in addresses. */
function ownSecrets(): string[] {
    const names = Object.keys(process.env);
    if(known?.count === names.length) return known.values;
    const values = names.flatMap(name => {
        const value = process.env[name] ?? '';
        const password = value.match(/:\/\/[^\s:/@]*:([^\s/@]+)@/)?.[1];
        return [...(SECRET_NAME.test(name) ? [value] : []), ...(password ? [password, decode(password)] : [])];
    }).filter(value => value.length >= MIN_LENGTH);
    // Logs are JSON, where some characters look different. Long ones first, as one can be a part of another
    const all = new Set(values.flatMap(value => [value, JSON.stringify(value).slice(1, -1)]));
    known = { count: names.length, values: [...all].sort((a, b) => b.length - a.length) };
    return known.values;
}

function decode(text: string) {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

/** Takes passwords, keys and tokens out of a text, such as a line of a log. */
export function hideSecrets(text: string): string {
    const withoutOwn = ownSecrets().reduce((rest, secret) => rest.replaceAll(secret, HIDDEN), text);
    return PATTERNS.reduce((rest, [pattern, replacement]) => rest.replace(pattern, replacement), withoutOwn);
}

/** For scripts, which print without a logger: from now on, nothing they write has secrets in it. */
export function hideSecretsInOutput(streams: NodeJS.WriteStream[] = [process.stdout, process.stderr]) {
    for(const stream of streams) {
        const write = stream.write.bind(stream) as (chunk: string | Uint8Array, ...rest: unknown[]) => boolean;
        stream.write = ((chunk: string | Uint8Array, ...rest: unknown[]) => write(typeof chunk === 'string' ? hideSecrets(chunk) : chunk, ...rest)) as typeof stream.write;
    }
}
