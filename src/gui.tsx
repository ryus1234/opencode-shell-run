import { CodeBlockAction, Plugin } from "@opencode/plugin/gui"

export default Plugin.define({
  i18n: {
    en: { run: "Run", "run.failed": "Failed to run command" },
    ja: { run: "実行", "run.failed": "コマンドの実行に失敗しました" },
  },
  setup(ctx) {
    ctx.add(CodeBlockAction, {
      id: "run",
      languages: ["sh", "bash", "shell", "zsh", "fish"],
      icon: "terminal",
      get title() {
        return ctx.t("run")
      },
      run: async (input) => {
        const session = input.session
        const command = input.code.trim()
        if (!session || !command) return

        try {
          // Runs the exact command in the session's working directory and
          // resolves after it exits, leaving the output in the session.
          await ctx.client.session.shell({ sessionID: session.id, command })

          // Wake the agent on that output without adding a visible message,
          // so it reviews the result and continues like Claude Code.
          await ctx.client.session.synthetic({ sessionID: session.id, text: "", resume: true })
        } catch (error) {
          ctx.toast.show({
            title: ctx.t("run.failed"),
            description: String(error),
            variant: "error",
          })
        }
      },
    })
  },
})
