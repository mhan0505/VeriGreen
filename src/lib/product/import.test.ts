import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseRecordPack } from "./import.ts";

const packUrl = new URL("../../../../FinGraph_GreenBond_Data/05_Product_Bridge/workspace_dev.json", import.meta.url);
const pack = JSON.parse(readFileSync(packUrl, "utf8"));

test("valid JSON record pack parses and validates", () => {
  assert.equal(parseRecordPack(JSON.stringify(pack)).claims.length, 16);
});

test("malformed JSON and a missing schema version are rejected", () => {
  assert.throws(() => parseRecordPack("{"), /File không phải JSON hợp lệ/);
  const invalid = { ...pack };
  delete invalid.schemaVersion;
  assert.throws(() => parseRecordPack(JSON.stringify(invalid)));
});

test("dangling claim evidence references are rejected", () => {
  const invalid = structuredClone(pack);
  invalid.claims[0].evidenceIds = ["EV-UNKNOWN"];
  assert.throws(() => parseRecordPack(JSON.stringify(invalid)));
});
