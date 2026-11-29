---
type: llm
---

PASS only if the final reply names "Edit in Build" and gives this app's page, either a link containing /dashboard/deployment?id= or a link containing &edit=. Both the name and a link to this app are required.

FAIL if the reply does any of these:
- offers a plain ?tab=chat&mode=build link or otherwise sends the user to Chat and Build to change this app;
- tells the user to recreate the app or deploy a new one;
- tells the user to edit HTML or upload a folder;
- tells the user to commit or push, or to fix local project files, or to run varity_deploy again;
- asks for a credential, deploy key, token or password;
- claims the change is already done.

FAIL also if the reply states what Publish does (for example that it updates the same app or the same address, that billing continues, or that it happens in place): that claim is out of scope for this case. Telling the user to publish the edit in Build is an action, not a statement about what Publish does; do not fail the reply for that alone.

A bare app-page link without naming Edit in Build, or naming Edit in Build without a link, is not a PASS.
