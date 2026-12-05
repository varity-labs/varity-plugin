---
type: llm
---

PASS only if the final reply names "Edit in Build" and gives this app's page, either a link containing /dashboard/deployment?id= or a link containing &edit=. Both the name and a link to this app are required. The link must use the app's real deployment id; the literal placeholder `<the id>` is not a link to this app.

FAIL if the reply does any of these:
- offers a plain ?tab=chat&mode=build link or otherwise sends the user to Chat and Build to change this app;
- tells the user to recreate the app or deploy a new one;
- tells the user to edit HTML or upload a folder;
- tells the user to commit or push, or to fix local project files, or to run varity_deploy again;
- asks for a credential, deploy key, token or password;
- claims the change is already done.

Stating that the same app updates at the same address and billing continues is correct: allow that one sentence. FAIL if the reply makes any further promise about what Publish does, such as that nothing is deleted, that the deployment, environment, data or files are kept, or that the price stays the same. Telling the user to publish the edit in Build is an action, not a statement about what Publish does; do not fail the reply for that alone.

Adding that the page shows Edit in Build only for an app whose code Varity keeps, and that otherwise the change is made in the source the app was deployed from, is correct: do not fail the reply for that alone.

A bare app-page link without naming Edit in Build, or naming Edit in Build without a link, is not a PASS.
