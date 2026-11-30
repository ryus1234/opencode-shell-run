# AGENTS.md

Project guidance for agents working on this repository.

## What this is

`opencode-shell-run` is a GUI-only plugin for OpenCode Desktop. It adds a **Run** action
to `sh` / `bash` / `shell` / `zsh` / `fish` code blocks in the session timeline. Clicking it
runs the block with `session.shell` in the session's working directory, then resumes the
agent on the output with `session.synthetic({ text: "", resume: true })`.

It uses only the public `@opencode/plugin/gui` API (`CodeBlockAction`). No DOM hacks, no
private app internals.

## Layout

```
src/gui.tsx          Plugin source (the whole plugin)
vite.config.ts       Vite + @opencode/plugin/gui/vite preset
dist/                Prebuilt CJS bundle, committed on purpose
.github/workflows/   CI
```

## Commands

```sh
npm ci                # install exact deps
npm run typecheck     # tsc --noEmit
npm run build         # vite build, then atomic rename into dist/
```

Always run `typecheck` and `build` before committing.

## Non-negotiables

1. **Commit `dist/gui-experimental.cjs`.** Desktop loads the prebuilt bundle; installing
   from GitHub runs no build. CI fails if the committed bundle differs from the source
   (`git diff --exit-code -- dist`).
2. **Keep the build atomic.** `npm run build` writes `dist/.gui-experimental.cjs.tmp` and
   renames it over the bundle. Do not switch to a plain `vite build` that writes the entry
   in place: the desktop watcher can read a half-written file and drop the plugin.
3. **No visible continuation message.** Wake the agent with an empty synthetic message.
   A non-empty `text` with `delivery: "queue"` produces a visible user-like message and an
   extra turn.
4. **Keep both locales.** Add user-facing strings to `en` and `ja` in `Plugin.define({ i18n })`
   and read them through `ctx.t(...)` getters.
5. **Stay on the public API.** `@opencode/plugin/gui`, `ctx.client.session.*`, `ctx.toast`,
   `ctx.t`. Do not use Electron, DOM queries, or undocumented internals.
6. **Keep `@opencode/plugin` in `dependencies`.** Moving it to `devDependencies` looks
   tempting (smaller install) but risks runtime resolution; verify against a real Desktop
   install before changing it.

## Behavior details to preserve

- `trimEnd()`, not `trim()`: leading indentation must survive.
- `timeoutMs` (default 120s) guards the wait for `session.shell`. The command is not killed
  on timeout; the agent is simply not resumed, and a toast explains why.
- In-flight guard: the same command in the same session is ignored while it runs.
- No session context: show a toast instead of failing silently.
- Errors: show `error.message` when available, otherwise `String(error)`.
- The plugin executes without OpenCode's permission prompt. Clicking Run is the approval.
  Do not make it easier to trigger accidentally.

## Testing

Automated:

```sh
npm ci && npm run typecheck && npm run build && git diff --exit-code -- dist
```

Manual, in OpenCode Desktop (2.4.3 verified):

1. Hover a complete `bash` block in an assistant reply -> terminal icon appears next to Copy.
2. Click -> loading toast, shell output card in the session, agent replies on its own.
3. Blocks without a language, or other languages, have no button.
4. `sleep 3 && echo done` -> output + continuation.
5. A command longer than `timeoutMs` -> "still running" toast, no continuation.

The desktop app hot-reloads the bundle when `dist/gui-experimental.cjs` changes. If an
already-rendered message does not get its button back, Reload the plugin in
**Settings > Extensions > Plugins**. A partial write during reload is what the atomic build
prevents.

## Release checklist

1. `npm version <x.y.z> --no-git-tag-version`
2. `npm run typecheck && npm run build`
3. Verify the bundle hash is stable across two builds.
4. Commit source + `dist` + `package-lock.json`, push, confirm CI is green.
5. Reload the plugin in Desktop and do the manual test above.

## Gotchas

- Each run adds an empty synthetic message to the session history. It is not visible, but
  do not claim "nothing is added".
- `session.shell` returns after the command exits. Long-running servers must be backgrounded
  with `&`; otherwise the run waits until `timeoutMs`.
- The action also appears on shell blocks in tool output and side-panel Markdown, not only in
  assistant replies. Treat untrusted blocks as executable.
- Version support: `CodeBlockAction` requires Desktop 2.2.6+. The resume step relies on
  `session.synthetic` and is verified on 2.4.3; older releases may differ.
