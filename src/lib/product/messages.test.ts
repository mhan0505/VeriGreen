import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { locales, translate } from "../../components/product/messages.ts";

test("all literal interface strings used by the workspace have VI and ZH translations", () => {
  const source = [
    readFileSync(new URL("../../components/product/desk.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../../components/product/passage-helper.tsx", import.meta.url), "utf8"),
  ].join("\n");
  const keys = new Set([...source.matchAll(/\bt\("([^"]+)"\)/g)].map((match) => match[1]));
  assert.ok(keys.size > 300, "expected the workspace to call t() for its interface strings");
  // Chinese must never fall back to the English string; Vietnamese may keep a
  // loanword such as "Agent" when that is the intended wording.
  const missing = [...keys].filter((key) => !translate("vi", key) || translate("zh", key) === key);
  assert.deepEqual(missing, []);
});

test("pretty labels and status values localize through translate without English leakage", () => {
  assert.equal(locales.vi, "Tiếng Việt");
  assert.equal(locales.zh, "繁體中文（香港）");
  assert.equal(translate("vi", "Rejected"), "bị từ chối");
  assert.equal(translate("zh", "Rejected"), "已拒絕");
  assert.equal(translate("vi", "Supported"), "Được bằng chứng hỗ trợ");
  assert.notEqual(translate("vi", "review covers"), "review covers");
  // User source text that is not an interface label must pass through unchanged.
  assert.equal(translate("vi", "The 2023 Green Bond was fully allocated."), "The 2023 Green Bond was fully allocated.");
});
