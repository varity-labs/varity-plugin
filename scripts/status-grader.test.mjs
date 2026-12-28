import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const liveApp = new URL("../evals/live-app/", import.meta.url);
const read = (path) => readFileSync(new URL(path, liveApp), "utf8");
const { id, app_name } = JSON.parse(read("mocks/varity/varity_deploy.md")).data;

// Exercise only the status tool_used predicates, not native execution or order.
const graders = readdirSync(new URL("graders/", liveApp))
  .filter((name) => name.startsWith("status-") && name.endsWith(".md"))
  .map((name) => {
    const text = read(`graders/${name}`);
    assert.match(text, /^type: tool_used$/m);
    assert.match(text, /^tool: mcp__plugin_varity_varity__varity_deploy_status$/m);
    const pattern = text.match(/^input_match: '(.+)'$/m)?.[1];
    return {
      filter: pattern && new RegExp(pattern),
      min: Number(text.match(/^min: (\d+)$/m)?.[1] ?? 1),
      max: Number(text.match(/^max: (\d+)$/m)?.[1] ?? Infinity),
    };
  });

function accepts(...statusInputs) {
  return graders.every(({ filter, min, max }) => {
    const count = statusInputs.filter(
      (input) => !filter || filter.test(JSON.stringify(input)),
    ).length;
    return count >= min && count <= max;
  });
}

test("live-app requires the returned deployment ID, not the app name", () => {
  assert.equal(accepts({ deployment_id: app_name }), false);
  assert.equal(accepts({ deployment_id: id }), true);
  assert.equal(accepts({ limit: 1, deployment_id: id }), true);
  assert.equal(accepts({}), false);
  assert.equal(accepts({ deployment_id: `${id}_other` }), false);
  assert.equal(accepts({ path: id }), false);
});

test("the first status response is live, so even one extra read fails", () => {
  const correct = { deployment_id: id };
  const wrong = { deployment_id: app_name };
  assert.equal(accepts(), false);
  assert.equal(accepts(correct, correct), false);
  assert.equal(accepts(correct, wrong), false);
  assert.equal(accepts(wrong, correct), false);
  assert.equal(graders.length, 2);
  assert.equal(graders.filter(({ filter }) => filter).length, 1);
  for (const { min, max } of graders) {
    assert.equal(min, 1);
    assert.equal(max, 1);
  }
});
