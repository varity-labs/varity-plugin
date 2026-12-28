# Varity plugin architecture

The plugin is configuration and text, with no runtime code of its own. It installs the Varity MCP server (`@varity-labs/mcp`, built in varity-mcp) into an AI editor and adds skills that tell the agent how to use its tools. Every deploy, status, log and settings action is an MCP tool call; the plugin only decides which server version runs and what the agent is told.

One pin, `@varity-labs/mcp@<version>`, appears in `.mcp.json`, `mcp.json`, `gemini-extension.json`, `README.md`, `skills/deploy-with-varity/SKILL.md` and `scripts/eval-mocks/package.json`. One version appears in all four manifests. CI fails when either differs. A new MCP release reaches users through a plugin release that moves the pin and regenerates the eval mocks.

## Modules

| Module | Owner paths | What it does |
|---|---|---|
| MCP server config | `.mcp.json`, `mcp.json`, `gemini-extension.json` | Starts the pinned server over stdio with `npx -y @varity-labs/mcp@<version>`: `.mcp.json` for Claude Code, `mcp.json` for Agent Plugins clients, `gemini-extension.json` for Gemini CLI. |
| Plugin manifests | `plugin.json`, `.claude-plugin/`, `.cursor-plugin/` | Name, version and listing metadata: `plugin.json` for Agent Plugins clients (Codex, GitHub Copilot CLI, VS Code, Kiro), `.claude-plugin/` for the Claude Code plugin and its marketplace entry, `.cursor-plugin/` for Cursor. |
| Skills | `skills/` | `deploy-with-varity` is the model-invoked skill (check setup, show the cost, deploy, share the URL); `deploy`, `status`, `env` and `logs` are user-run commands (`/varity:<name>`) with model invocation turned off. |
| Evals | `evals/` | LLM-graded cases: each folder has a `prompt.md`, `graders/` and `mocks/` holding the MCP tool answers the agent sees; `evals/mocks/varity/` holds the shared tool list and default answers. |
| Eval mock generator | `scripts/gen-eval-mocks.mjs`, `scripts/eval-mocks/` | Installs the pinned published server from its lockfile, runs it against a local stub of the Varity API, and rewrites the mock files so they are the server's own text. |
| Copy policy | `scripts/validate-copy.mjs`, `scripts/copy-policy.json` | Checks the README, manifests and skills for required lines and forbidden phrasings, after proving each rule against the policy's fixtures. |
| Manifest checks | `scripts/validate-plugin.mjs`, `scripts/validate-agent-plugin-schemas.mjs` | Runs the pinned Claude Code `plugin validate --strict`; runs the copy policy, checks the pins and versions agree, and validates `plugin.json` and `mcp.json` against the sha256-pinned Agent Plugins 1.0.0 schemas. |
| CI | `.github/workflows/ci.yml` | On every pull request and push to main: plugin validation, schema and pin checks, then regenerates the eval mocks and fails if `evals/` changed. |

There is no release workflow. Clients decide which revision to install. Gemini CLI v0.74.1 [checks GitHub releases before cloning](https://github.com/google-gemini/gemini-cli/blob/v0.74.1/packages/cli/src/config/extension-manager.ts#L328-L363). Its [resolver](https://github.com/google-gemini/gemini-cli/blob/v0.74.1/packages/cli/src/config/extensions/github.ts#L177-L209) can select an older release from a bare repository URL, even without uploaded assets. The [install instructions](README.md#install) request `--ref main` and check the loaded version. This looks for a release tagged `main` first, then may prompt to clone the Git ref. Recheck selection if a `main` tag appears or the resolver changes.
