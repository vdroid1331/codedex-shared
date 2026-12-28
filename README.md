# codedex-shared

What the [CodeDex](https://github.com/vdroid1331/codedex-infra) services have in common.

| Import | Contents | Used by |
|---|---|---|
| `codedex-shared/contracts` | Languages, verdicts, queue and event names, and Zod schemas of everything services send each other | Services and frontend |
| `codedex-shared/server` | Environment checks, JSON logger with request ids, errors, health checks and Express middleware | Services only |

## Install

    npm install https://github.com/vdroid1331/codedex-shared/releases/download/v1.1.0/codedex-shared-1.1.0.tgz

## Change a contract

Services are never all updated at the same moment, so:

1. Add a new field as optional and release it as a minor version.
2. Update the services that read it, then the ones that send it.
3. Remove the old field last, in a major version.

## Release

    npm version minor
    git push --follow-tags

The tag starts a workflow that tests the package and attaches it to a GitHub release.
