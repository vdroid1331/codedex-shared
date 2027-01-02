# codedex-shared

What the [CodeDex](https://github.com/vdroid1331/codedex-infra) services have in common.

| Import | Contents | Used by |
|---|---|---|
| `codedex-shared/contracts` | Languages and what editors call them, verdicts, queue and event names, permissions, badges, and Zod schemas of forms, of the admin panel, of discussions, of questions, answers, pages, designs, stories and timed tests, of contests, of interviews and loops, of rooms, of AI feedback, of articles, roadmaps and projects, of files and runs of projects, of payments, of coins, of days, of notifications and of everything services send each other | Services and frontend |
| `codedex-shared/server` | Environment checks, JSON logger with request ids that hides secrets, errors, health checks, Express middleware, checks of access tokens and service tokens, the audit log, the site settings and how driver code goes around a solution | Services only |

## Install

    npm install https://github.com/vdroid1331/codedex-shared/releases/download/v1.33.0/codedex-shared-1.33.0.tgz

## Who may do what

    const authenticate = createAuthenticator({ keys: `${AUTH_SERVICE_URL}/.well-known/jwks.json`, redis });
    router.post('/', requirePermissions(authenticate, 'problem:create'), addProblem); // sets req.user

`req.user` has the `id`, the `username` and the `permissions`. It refuses tokens that are wrong, expired or were taken back. If Redis can't tell, it refuses all of them.

Between services, `serviceTokenHeader` makes a token for one minute and one service, and `requireServiceToken` checks it. Both use `INTERNAL_API_KEY`, which itself is never sent.

## Secrets and logs

Each line of `createLogger` goes through `hideSecrets` first. It takes out the values of environment variables that end with `KEY`, `SECRET`, `PASSWORD` or `TOKEN`, passwords in addresses, access tokens and codes in a query. Scripts print without a logger, so they call `hideSecretsInOutput()` at the start.

## What admins do

- `createAuditor` sends an entry to the auth service **before** a change. If that fails, the change must not happen.
- `createSettingsReader` reads the site settings from Redis, and `checkOpen` refuses what is turned off or closed for maintenance.

## Days

A day is the same for everyone, and goes from midnight to midnight in India. `toDay()` says which one it is, and `startOfDay` when it began. Everything that counts days uses them: the daily problem, visits, coins, streaks and the limit of AI requests. Only the limits of Google and OpenAI follow their own days.

## Change a contract

Services are never all updated at the same moment, so:

1. Add a new field as optional and release it as a minor version.
2. Update the services that read it, then the ones that send it.
3. Remove the old field last, in a major version.

## Add a language

Put it into `LANGUAGES` and `LANGUAGE_INFO`, and into `TABLE_LANGUAGES` if it is for problems about tables, into `SCRIPT_LANGUAGES` if it is for problems about files, or into `TENSOR_LANGUAGES` if it is for machine learning. All others are `METHOD_LANGUAGES`, whose solutions are methods with driver code around them. TypeScript then complains wherever something is missing. The README of the evaluator has the other steps.

## Release

    npm version minor
    git push --follow-tags

The tag starts a workflow that tests the package and attaches it to a GitHub release.
