# opencode-shell-run

A GUI plugin for OpenCode Desktop that adds a **Run button** to shell code blocks in chat.
Run `bash` / `sh` / `zsh` / `shell` / `fish` blocks from an assistant reply directly in the
session's working directory, then let the agent continue on the output.

This is close to the ▶ button on shell code blocks in Claude Code / Claude Desktop.

- Hover a code block and a terminal icon appears next to Copy
- Click it to run the command with `session.shell`; the output stays in the conversation
- When the command exits, the agent wakes up, reads the output, and **continues on its own**
  (no visible message is added to the chat)
- A loading toast shows progress, and clicking the same command twice while it runs is ignored

## Requirements

- `CodeBlockAction` requires OpenCode Desktop 2.2.6 or later
- Tested with OpenCode Desktop 2.4.3 on Linux. The resume step uses `session.synthetic`
  with `resume`; older releases may not support it

## Install

### From GitHub

```sh
opencode plugin add github:ryus1234/opencode-shell-run
```

Or add it to `~/.config/opencode/opencode.json`:

```jsonc
{
  "plugins": ["opencode-shell-run"]
}
```

### From a local directory

```jsonc
{
  "plugins": ["/home/you/opencode-shell-run"]
}
```

After installing, restart OpenCode Desktop or press **Reload** for the plugin in
**Settings > Extensions > Plugins**.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `timeoutMs` | `120000` | How long to wait for the command before telling you it is still running. The command is not killed. |

```jsonc
{
  "plugins": [
    { "package": "opencode-shell-run", "options": { "timeoutMs": 300000 } }
  ]
}
```

## Usage

1. Hover a `bash` (or similar) code block in an assistant reply
2. Click the terminal icon to the left of Copy
3. The output is added to the conversation and the agent reviews it and continues

A loading toast shows the command while it runs. Running the same command again before it
finishes is ignored.

```
┌─────────────────────────────┐
│ $ echo hello         >_ Copy │
│ hello                        │
└─────────────────────────────┘
```

## How it works

```ts
await ctx.client.session.shell({ sessionID, command })
await ctx.client.session.synthetic({ sessionID, text: "", resume: true })
```

1. `session.shell` runs the command, waits for it to exit, and leaves the output in the session
2. `session.synthetic` with empty text and `resume: true` wakes the agent without adding a
   visible message (it does add an empty synthetic message to the session history)
3. The agent reads the shell output and decides what to do next

## Limitations

- **No permission prompt.** Unlike the agent's own `bash` tool, this plugin executes the
  block through `session.shell` without asking for approval. Clicking Run is the approval,
  so do not click it on code you do not trust. The button also appears on shell blocks in
  tool output and side-panel Markdown, not only in assistant replies
- **No TTY.** Interactive commands such as `sudo` password prompts, `vim`, or interactive
  `ssh` sessions do not work
- **Long-running commands.** The run waits for the command to exit (up to `timeoutMs`). For
  a dev server or anything that does not exit, use `&` to background it; otherwise the agent
  does not continue
- Only `sh` / `bash` / `shell` / `zsh` / `fish` blocks get the button (blocks without a
  language are ignored)
- The button appears only after the closing fence of the block (not while it is streaming)
- Letting the agent continue consumes model tokens as usual
- Right after rebuilding the plugin, already-rendered older messages may not get the button
  back. Reload, or check with a new message

## Build

`dist/gui-experimental.cjs` is **committed**. Desktop loads this prebuilt CommonJS bundle,
so installing from GitHub needs no build step.

To build from source:

```sh
npm install
npm run build
```

`npm run build` writes to a temporary file and then renames it into place, so Desktop never
reads a partially written bundle. CI checks that the committed bundle matches the source.

## License

MIT
