// The files of a project that is built in the browser.
import { z } from 'zod';

export const MAX_WORKSPACE_FILES = 200;
/** Of one file, and of all together, in characters */
export const MAX_WORKSPACE_FILE = 200_000;
export const MAX_WORKSPACE_LENGTH = 2_000_000;
export const MAX_FILE_PATH = 120;

/** "src/board/Card.jsx": no folder can lead out of the workspace, and a name that starts with a dot isn't possible. */
const PATH = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/;
export const isFilePath = (path: string) => path.length <= MAX_FILE_PATH && PATH.test(path) && !path.split('/').includes('__proto__');

/** The text of each file, by its path. */
export type WorkspaceFiles = Record<string, string>;

/** What is wrong with the files, or undefined. */
export function workspaceProblem(files: WorkspaceFiles) {
    const paths = Object.keys(files);
    const wrong = paths.find(path => !isFilePath(path));
    // A folder and a file can't have the same name, or the ZIP couldn't be opened
    const folders = new Set(paths.flatMap(path => path.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
    return wrong !== undefined ? `"${wrong.slice(0, 50)}" can't be the name of a file`
        : paths.length === 0 ? 'A project needs at least one file'
        : paths.length > MAX_WORKSPACE_FILES ? `A project can have ${MAX_WORKSPACE_FILES} files at most`
        : Object.values(files).some(text => text.length > MAX_WORKSPACE_FILE) ? 'A file is too long'
        : paths.some(path => folders.has(path)) ? 'A file and a folder have the same name'
        : Object.values(files).reduce((sum, text) => sum + text.length, 0) > MAX_WORKSPACE_LENGTH ? 'All files together are too long'
        : undefined;
}

const workspaceFiles = z.record(z.string(), z.string()).superRefine((files, context) => {
    const problem = workspaceProblem(files);
    if(problem) context.addIssue({ code: 'custom', message: problem });
});

/** Body of PUT /api/v1/projects/:slug/workspace. `version` is the one that was changed: 0 if nothing was saved yet. */
export const saveWorkspaceSchema = z.object({ files: workspaceFiles, version: z.number().int().min(0) });
export type SaveWorkspace = z.infer<typeof saveWorkspaceSchema>;
/** Without files, if the user has saved nothing. */
export type SavedWorkspace = { version: number; files?: WorkspaceFiles; savedAt?: string };

/** Body of PUT /api/v1/projects/:slug/milestones/:id/results: which items of its checklist have passed. */
export const saveResultsSchema = z.object({ passed: z.array(z.string().max(50)).max(100) });

/** What GET /api/v1/posts/:id/workspace answers: the files as they were when the post was saved. */
export type ShownWorkspace = { title: string; authorName: string; files: WorkspaceFiles };
