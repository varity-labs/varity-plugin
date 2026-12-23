# Varity plugin: agent guide

This repository is the Varity plugin for AI editors. It is configuration and text only: it pins the Varity MCP server (`@varity-labs/mcp`) and ships skills that tell the agent how to use its tools. What each file does is in [ARCHITECTURE.md](ARCHITECTURE.md); how users install it is in [README.md](README.md).

## Validate before you commit

```bash
node scripts/validate-plugin.mjs
node --test scripts/file-budgets.test.mjs
node scripts/validate-agent-plugin-schemas.mjs
```

The first runs the pinned Claude Code `plugin validate --strict`. The budget check enforces `.github/file-budgets.json` (source 500 lines, tests 600, docs 30 KB, this file 150 lines, relative links in this file and ARCHITECTURE.md resolve). The last runs the copy policy (`scripts/validate-copy.mjs`), checks that every MCP pin and every manifest version agree, and validates `plugin.json` and `mcp.json` against the pinned Agent Plugins schemas. CI runs all three on every pull request.

## Rules

- **Pins follow npm latest.** Every `@varity-labs/mcp@<version>` pin names the published npm `latest` of `@varity-labs/mcp`, never an unpublished version. Move all pins together (`.mcp.json`, `mcp.json`, `gemini-extension.json`, `README.md`, `skills/deploy-with-varity/SKILL.md`, `scripts/eval-mocks/package.json`), then run `node scripts/gen-eval-mocks.mjs` and commit the regenerated `evals/`.
- All four manifest versions move together (`plugin.json`, `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `gemini-extension.json`).
- Do not hand-edit eval mocks; regenerate them.
- No `CLAUDE.md` at the repository root: the root is the plugin folder users install, and `plugin validate --strict` fails on a root `CLAUDE.md`. This file is the agent entry point.
- This repository is public: put no credentials, internal hosts or private links in it.
