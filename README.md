# codedex-shared

What the [CodeDex](https://github.com/vdroid1331/codedex-infra) services have in common.

| Import | Contents | Used by |
|---|---|---|
| `codedex-shared/contracts` | Languages, verdicts, queue and event names, permissions, and Zod schemas of forms and of everything services send each other | Services and frontend |
| `codedex-shared/server` | Environment checks, JSON logger with request ids, errors, health checks, Express middleware, and checks of access tokens and service tokens | Services only |

## Install

    npm install https://github.com/vdroid1331/codedex-shared/releases/download/v1.2.0/codedex-shared-1.2.0.tgz

## Who may do what

    const authenticate = createAuthenticator({ keys: `${AUTH_SERVICE_URL}/.well-known/jwks.json`, redis });
    router.post('/', requirePermissions(authenticate, 'problem:create'), addProblem); // sets req.user

It refuses tokens that are wrong, expired or were taken back. If Redis can't tell, it refuses all of them.

Between services, `serviceTokenHeader` makes a token for one minute and one service, and `requireServiceToken` checks it. Both use `INTERNAL_API_KEY`, which itself is never sent.

## Change a contract

Services are never all updated at the same moment, so:

1. Add a new field as optional and release it as a minor version.
2. Update the services that read it, then the ones that send it.
3. Remove the old field last, in a major version.

## Release

    npm version minor
    git push --follow-tags

The tag starts a workflow that tests the package and attaches it to a GitHub release.
