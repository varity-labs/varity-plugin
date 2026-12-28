# Varity plugin

Deploy apps and AI agents to production from your AI editor, with the cost shown before you deploy.

## Check your setup and cost

The full plugin includes the Varity server and the deployment skill. **Skill only** gives your agent instructions but still needs the server.

Check your editor's plugin and tool settings. If Varity is listed but its tools are missing, enable or fix the existing plugin or server instead of adding another. If neither is listed, [choose one installation method](#install). Reload your editor after any changes.

Open your project and ask your agent:

> Check my Varity setup and account, then estimate what this project would cost. Don't deploy anything.

`varity_doctor` checks your setup; if you're not connected, ask your agent to run `varity_login` to sign in.

- For browser sign-in, follow the prompt or open the link on the same computer that runs the Varity server.
- Only if you also see a short code can you open the link on another device. Confirm only a code you requested.
- If sign-in is still `pending` after you confirm, ask your agent to run `varity_login` again to finish the same sign-in.
- If browser sign-in is unavailable, follow the [deploy key instructions](#requirements). Never paste a key into chat.

Static site prices depend on how many sites your account already runs. If there's no account price, ask for another estimate after signing in and review it before approving a deployment.

## Install

Use Node.js 22.11 or later. Installing the plugin does not sign you in.

**Claude Code**

```bash
claude plugin marketplace add varity-labs/varity-plugin
claude plugin install varity@varity-plugin
```

**Gemini CLI**

Run `gemini extensions list` first. If `varity` is installed, check its source, version and ref or release tag. Don't install a second copy or assume an update switches a release to `main`. If you want to switch, back up your local settings before removing the old extension.

For a new install, specify `main`. Without it, Gemini CLI can pick an older GitHub release. If Gemini offers to use `git clone` instead, continue only after checking that you trust the repository below and its `main` branch.

```bash
gemini extensions install https://github.com/varity-labs/varity-plugin --ref main
```

Restart Gemini CLI and run `gemini extensions list` again. Check that `varity` is enabled, shows `Ref: main` and matches the version in [gemini-extension.json](https://github.com/varity-labs/varity-plugin/blob/main/gemini-extension.json). Then [check your setup and cost](#check-your-setup-and-cost) without deploying.

**Other clients**

For VS Code and Kiro, use the repository URL `https://github.com/varity-labs/varity-plugin`.

- [VS Code](https://code.visualstudio.com/docs/agent-customization/agent-plugins): In the Command Palette, run **Chat: Install Plugin from Source** and paste the repository URL.
- [Kiro](https://kiro.dev/docs/powers/installation/): Open **Powers → Add Custom Power → Import power from a repository URL** (before 1.4.236: **Import power from GitHub**). Paste the repository root URL, not the standalone skill path, and select **Install**.
- [GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-finding-installing): If your organization's policy allows it, add `varity-labs/varity-plugin` as a marketplace, then install `varity` from it.
- [Codex CLI](https://learn.chatgpt.com/docs/plugins.md): Configure the `varity-labs/varity-plugin` marketplace, open `/plugins`, install `varity@varity-plugin` and start a new session. These steps are for the CLI, not the IDE extension.
- [Cursor](https://docs.grok.com/build/agents-window/plugins.md): If your team doesn't provide the plugin through its marketplace, use the server-only setup below.

**Skill only:** add the `deploy-with-varity` skill to any agent that reads Agent Skills.

```bash
npx skills add varity-labs/varity-plugin --skill deploy-with-varity
```

**Server only or with the standalone skill:** if the plugin and server are both absent, add this to your editor's MCP settings.

```json
{
  "mcpServers": {
    "varity": {
      "command": "npx",
      "args": ["-y", "@varity-labs/mcp@2.3.30"]
    }
  }
}
```

## Requirements

- Node.js 22.11 or later
- A Varity account for deployment.
- If browser sign-in is unavailable or you're running CI or scripts, create a deploy key in the [developer portal](https://developer.store.varity.so/dashboard/settings?tab=api-keys) (Settings, Deploy keys). Set `VARITY_DEPLOY_KEY` in the server's MCP settings (`env`) or in the shell that launches your editor or agent, then restart the editor or agent. The server uses `VARITY_DEPLOY_KEY` first, then the sign-in file `~/.varitykit/config.json`, then the legacy `VARITY_API_KEY`. Keep the key out of the chat.
- The Varity CLI (`pipx install varitykit`) only for `varity_migrate` and to name Redis or object storage, and optionally to sign in

## What's included

| Part | What it does |
|---|---|
| `mcp.json`, `.mcp.json`, `gemini-extension.json` | Start the [Varity MCP server](https://github.com/varity-labs/varity-mcp) (`npx -y @varity-labs/mcp@2.3.30`) with tools for sign-in, deploys, status with build errors, logs, app settings from a `.env` file, custom domains, open-source app and AI agent templates, CPU virtual machines, and cost estimates |
| `skills/deploy-with-varity` | Tells the agent when and how to deploy with Varity |
| `skills/deploy`, `skills/status`, `skills/env`, `skills/logs` | Commands you run yourself in Claude Code: `/varity:deploy`, `/varity:status`, `/varity:env <project folder> <SETTING_NAME ...>` (names only; values stay in `.env`), `/varity:logs <app>` |
| `plugin.json`, `.claude-plugin`, `.cursor-plugin` | Plugin manifests: `plugin.json` for Agent Plugins clients such as Codex, GitHub Copilot CLI, VS Code and Kiro, `.claude-plugin` for Claude Code, `.cursor-plugin` for Cursor |

## Data handling

- **Personal data:** the plugin stores no personal data. The MCP server reads your Varity key from `VARITY_DEPLOY_KEY` (or `VARITY_API_KEY`) or the sign-in file `~/.varitykit/config.json` and sends it only to the Varity API.
- **What is sent where:**
  - The Varity API at https://varity.app receives deploy, status, logs, pricing and balance requests.
  - `varity_set_env` reads only the setting names you list from the project's `.env` file and sends their values only to the Varity API; values never appear in the chat or in the tool's output.
  - Docs search reads https://docs.varity.so.
  - Build, dev server, dependency install and browser tools run on your machine.
  - `varity_create_repo` uses your own GitHub credentials against GitHub.
  - `varity_migrate` clones the GitHub repository you name into a temporary directory.
  - `varity_deploy_status` sends one HTTP request to each listed app's own URL to check that it responds.
  - The MCP server sends no telemetry unless you set the OpenTelemetry `OTEL_EXPORTER_OTLP_*` variables or `BETTERSTACK_MCP_DSN` yourself.
- **Retention:** see the [Varity privacy policy](https://www.varity.so/privacy/).
- **Intended users:** not intended for people under 18.

## Links

- Website: https://varity.so
- Docs: https://docs.varity.so
- Templates: https://varity.so/templates
- Support: support@varity.so or https://www.varity.so/contact/
- Privacy policy: https://www.varity.so/privacy/
- Terms of service: https://www.varity.so/terms/

## License

MIT
