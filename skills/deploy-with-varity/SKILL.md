---
name: deploy-with-varity
description: Deploy the current project, an AI agent, or an open-source app template to production on Varity using the Varity MCP tools. Use when the user wants to set an app's settings or secrets on Varity, asks to deploy, host, ship, or put an app online, asks what hosting will cost, asks why a Varity deployment failed, or asks to change or fix something on an app that is already live on Varity.
license: MIT
compatibility: Needs the Varity MCP server (npx -y @varity-labs/mcp@2.3.30, Node.js 22.11 or later), network access to varity.app, and a Varity account (varity_login connects it).
metadata:
  source: https://github.com/varity-labs/varity-plugin/tree/main/skills/deploy-with-varity
---

# Deploy with Varity

Varity is the Orchestration Cloud: one place to run apps, AI agents, and virtual machines, with the cost shown before anything is deployed. This skill uses the tools from the `varity` MCP server, which the Varity plugin installs.

## When to use

- The user wants to deploy or host the project in the current workspace.
- The user wants to run an open-source app (for example Open WebUI, Langflow, Uptime Kuma, Metabase) without managing servers.
- The user asks how much hosting an app will cost.
- The user asks to change or fix something on an app that is already live on Varity.

## If the Varity tools are missing

If `varity_doctor` is available, go straight to step 1, even if the user is signed out.

Otherwise, ask the user to check the editor's MCP settings:

- If `varity` is listed, ask them to enable or fix that server.
- If it's absent, ask them to use Node.js 22.11 or later and add a stdio server named `varity` with launch command `npx -y @varity-labs/mcp@2.3.30` in the editor, not in a shell.

Ask the user to reload the editor. Continue only when `varity_doctor` appears in the tool list.

## Workflow

1. **Check the setup.** Call `varity_doctor` to confirm the environment is ready. If Varity is not connected yet, call `varity_login` before you describe how signing in works, and pass on what it says. If it returns `pending`, pass its message on and call `varity_login` again. If it says browser sign-in isn't available, connect with a deploy key instead: the user creates one in the Varity developer portal at https://developer.store.varity.so/dashboard/settings?tab=api-keys (Settings, Deploy keys), adds it as `VARITY_DEPLOY_KEY` in this editor's MCP server settings (`env`), and then restarts the editor or AI assistant so the server picks it up. Keep keys out of the chat: the user adds the key to the MCP settings, not to a message. If the Portal asks for a payment method before it creates a deploy key, tell the user they can still put an app online without a card through Chat and Build: https://developer.store.varity.so/dashboard/ai-gateway?tab=chat&mode=build. Say that no key is needed only after `varity_login` has connected.
   `varity_doctor` reports the Varity CLI as a warning only: the CLI is needed only for `varity_migrate` and to name Redis or object storage, so a missing CLI does not block any other deploy.

   **Changing an app that is already live.** When the user asks to change or fix something on an app that is already live on Varity, and there is no project folder and no repository on this computer, call `varity_deploy_status` with `deployment_id` set to the app name to get its deployment id, then open the app's own page at https://developer.store.varity.so/dashboard/deployment?id=<the id> and choose **Edit in Build**. Give the user that page link. The page shows **Edit in Build** only for an app whose code Varity keeps, such as one made in Chat and Build; if the user does not see it there, the change is made in the source the app was deployed from, so ask the user where that is. The same app updates at the same address, and billing continues. The plain Chat and Build link starts a new app, so it is not the change route. Follow this route instead of the deploy steps below.
2. **Show the cost first.** Call `varity_cost_calculator` for the app and tell the user the cost, then wait until the user agrees before deploying. Apps are quoted as a monthly maximum; virtual machines bill by the hour until they are deleted, also while they are shut down. If no account price is stated, connect and ask for the price again before deploying. For a template that needs settings, name the settings it will read from the `.env` file in the same question.
   For a virtual machine, if `varity_machines_create` lists a `confirm` argument, call it without `confirm`: it states the hourly price, the minimum charge and the balance hold, and creates nothing until the user agrees. If it has no `confirm` argument, it creates the machine at once, so first give the hourly price from `varity_machines_list` with `include_profiles` and wait until the user agrees.
3. **Deploy.** Ask about the cost once. After the user agreed, pass `confirm: true` to `varity_deploy`, `varity_deploy_template`, `varity_deploy_agent` or `varity_machines_create` if that tool lists a `confirm` argument; if it does not, leave `confirm` out, because the tool refuses an argument it does not list. If a tool answers `confirmation_required`, nothing was created: show the user the price it states, and call it again with `confirm: true` only if they agree. `confirm` is for the cost of something new. Replacing an app that is already live needs its own yes first; then pass `confirm_replace: true` if `varity_deploy` lists that argument.
   - Code in the workspace: call `varity_deploy` with `path` set to the absolute project folder. Follow the tool's saved-file and deployment result, then call `varity_deploy_status` with its returned id. Describe a saved copy only when `varity_deploy` reports it; repeat the excluded secret-file names, never their contents.
     - If `varity_deploy` answers `UPLOAD_UNAVAILABLE` or `source_repository_unreadable`, say in plain words that nothing was deployed or charged, and lead with Varity's Chat and Build in the Varity developer portal, always as the first option: https://developer.store.varity.so/dashboard/ai-gateway?tab=chat&mode=build. There the user describes the app, and Varity builds it and publishes it to a live address, with no GitHub needed; it writes a new app from the description and does not use the files on this computer.
     - After that, for developers, offer a ready-made open-source app template or a prebuilt container image the user already publishes.
     - Pass on what the tool actually saved or refused; a saved copy does not establish a broader privacy guarantee.
     - Bring up GitHub only if the user asks: until then, do not offer GitHub or a public repository as a way forward and do not say Varity needs GitHub. If the user asks, `varity_create_repo` can create a repository and push the code. Pass `visibility: "public"`, because the tool creates a private repository by default, and confirm first that the user agrees to make the code public, and that anyone will be able to see it. Then call `varity_deploy` with the project path or `repo_url`.
   - A prebuilt container image: call `varity_deploy` with `image`.
   - An open-source app: call `varity_list_templates`, then `varity_template_info`, then `varity_deploy_template`.
   - An AI agent template: call `varity_list_agents`, then `varity_agent_info`, then `varity_deploy_agent`.
4. **Confirm it is live.** Call `varity_deploy_status`. When an app is live, end with one plain result line: the live URL, the monthly maximum from step 2, and how to stop billing. For example, with the amount from step 2: "Your app is live at https://todo-api.varity.app. It costs at most $9.00 a month (the monthly maximum). To stop billing, ask me to delete it." For a virtual machine, say instead that it bills by the hour until it is deleted. If the build fails, `varity_deploy_status` returns the last lines of the build error in `build_error.lines`: explain in plain words what they say, quote only those lines, and fix the cause in the code. For a folder saved by Varity, fix the local files and call `varity_deploy` again with the same absolute `path` and `app_name`. For a deployment from an explicit Git repository, commit and push the fix, then call `varity_deploy` with the same `repo_url` and `app_name`. `varity_redeploy` does not pick up new commits; it restarts the last successful release. For errors from an app that is already running, call `varity_deploy_logs` for its runtime logs.
5. **Manage it later.** To ship new code, use the same folder or explicit repository source as in step 4, but never `varity_deploy` for an app with Redis, object storage or a database added with `--service`: see "What is supported". Use `varity_redeploy` to reapply the saved configuration and `varity_delete_deployment` to stop the app and its billing. For settings and secrets such as API keys, have the user put them in the project's `.env` file, then call `varity_set_env` with the app, the project folder and the setting names only, plus `confirm: true` once the user agreed; it reads the values on this computer, so a value never goes through the chat. Refer to a secret by its setting name only, also when the user typed its value into the chat; if they did, suggest rotating it without quoting it. Before calling `varity_set_env`, tell the user that the app restarts and explain the possible additional balance hold described by `varity_set_env`, with the amount when the tool states one, and wait until the user agrees to both; agreeing to the restart alone is not enough. Then call it once with `confirm: true` and do not ask again in the chat; an editor that can show its own question may still show one before the values are sent.

## What is supported

- JavaScript and TypeScript: Next.js, React, Vue, Astro, Qwik, Vite, Express, Fastify, NestJS, Koa, Hono, plain Node.
- Python: FastAPI, Django, Flask.
- Static sites (plain HTML).
- Go and most other languages (for example Rust, Ruby, Java, PHP, or .NET): the project needs a Dockerfile, or a ready-made image.
- Prebuilt public container images.
- PostgreSQL, MySQL and MongoDB are attached when the app uses their driver. Redis and object storage are not: `varity_deploy` cannot name them, so use the Varity CLI (`varitykit app deploy` with `--service redis` or `--service minio`; name the database there too) or the Varity dashboard. The CLI cannot upload a folder: it needs a Git repository that Varity can fetch. Ship every later version of such an app the same way, with the same `--service` options. Never update it with `varity_deploy`: the new version would run without those services, and their stored data can be deleted. The same is true for a database that was added with `--service`.
- CPU virtual machines the user can SSH into (`varity_machines_list`, `varity_machines_create`, `varity_machines_delete`).

Varity does not build Go or another unlisted language from the code alone. Before you deploy such a project, check that it has a Dockerfile. If it has none, offer to add one, or to deploy a prebuilt container image with `varity_deploy` and `image`. If the project also has a `package.json` for its frontend, as Laravel does, `varity_deploy` has no setting that makes Varity build the Dockerfile: deploy a prebuilt image, or have the user run `varitykit app deploy --hosting dynamic` with the Varity CLI, which cannot upload a folder and needs a Git repository that Varity can fetch.

## Notes

- Requires Node.js 22.11 or later for the MCP server.
- Docs: https://docs.varity.so
