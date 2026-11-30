import { CodeBlockAction, Plugin } from "@opencode/plugin/gui"

const DEFAULT_TIMEOUT_MS = 2 * 60 * 1000
const running = new Set<string>()

class TimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError()), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function preview(command: string) {
  const line = command.split("\n", 1)[0] ?? command
  return line.length > 72 ? `${line.slice(0, 72)}…` : line
}

export default Plugin.define({
  i18n: {
    en: {
      run: "Run",
      "run.failed": "Failed to run command",
      "run.running": "Running command…",
      "run.busy": "This command is already running",
      "run.noSession": "Open a session to run this command",
      "run.timeout": "The command is still running",
      "run.timeout.body":
        "Its output will appear in the session when it finishes, but the agent will not continue automatically. Long-running commands are better run in the background with &.",
    },
    ja: {
      run: "実行",
      "run.failed": "コマンドの実行に失敗しました",
      "run.running": "コマンドを実行中…",
      "run.busy": "このコマンドは実行中です",
      "run.noSession": "このコマンドを実行するにはセッションを開いてください",
      "run.timeout": "コマンドはまだ実行中です",
      "run.timeout.body":
        "終了すると出力はセッションに残りますが、エージェントは自動で続行しません。長時間動くコマンドは & を付けてバックグラウンドで実行してください。",
    },
  },
  setup(ctx) {
    const configured = (ctx.options as { timeoutMs?: unknown } | undefined)?.timeoutMs
    const timeoutMs =
      typeof configured === "number" && Number.isFinite(configured) && configured > 0
        ? configured
        : DEFAULT_TIMEOUT_MS

    ctx.add(CodeBlockAction, {
      id: "run",
      languages: ["sh", "bash", "shell", "zsh", "fish"],
      icon: "terminal",
      get title() {
        return ctx.t("run")
      },
      run: async (input) => {
        const session = input.session
        if (!session) {
          ctx.toast.show({ title: ctx.t("run.noSession"), variant: "error" })
          return
        }

        const command = input.code.trimEnd()
        if (!command.trim()) return

        const key = `${session.id}\n${command}`
        if (running.has(key)) {
          ctx.toast.show({ title: ctx.t("run.busy") })
          return
        }
        running.add(key)

        const toast = ctx.toast.show({
          title: ctx.t("run.running"),
          description: preview(command),
          variant: "loading",
          persistent: true,
        })

        try {
          // Runs the exact command in the session's working directory and
          // resolves after it exits, leaving the output in the session.
          await withTimeout(ctx.client.session.shell({ sessionID: session.id, command }), timeoutMs)
          toast.dismiss()

          try {
            // Wake the agent on that output without adding a visible message,
            // so it reviews the result and continues like Claude Code.
            await ctx.client.session.synthetic({ sessionID: session.id, text: "", resume: true })
          } catch {
            // Fallback in case an empty synthetic text is rejected.
            await ctx.client.session.synthetic({
              sessionID: session.id,
              text: "Review the shell output above and continue.",
              resume: true,
            })
          }
        } catch (error) {
          toast.dismiss()
          if (error instanceof TimeoutError) {
            ctx.toast.show({
              title: ctx.t("run.timeout"),
              description: ctx.t("run.timeout.body"),
            })
          } else {
            ctx.toast.show({
              title: ctx.t("run.failed"),
              description: message(error),
              variant: "error",
            })
          }
        } finally {
          running.delete(key)
        }
      },
    })
  },
})
