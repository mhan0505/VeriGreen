import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AnalysisResult, Workspace } from "./contracts.ts";
import { locales, translate, translateFinding, type Locale } from "../../components/product/messages.ts";
import { localizedMetric, localizedValue, shortId } from "../../components/product/local-values.ts";
import { decimalChange } from "./reconcile.ts";

const fixture = (file: string) => JSON.parse(readFileSync(new URL(`../../../public/pilot/${file}.json`, import.meta.url), "utf8"));
const workspace: Workspace = fixture("workspace.dev");
const replay: AnalysisResult = fixture("analysis_result_dev");
const languages = Object.keys(locales) as Locale[];

test("all literal interface strings used by the workspace have VI and ZH translations", () => {
  const source = [
    readFileSync(new URL("../../components/product/desk.tsx", import.meta.url), "utf8"),
    readFileSync(new URL("../../components/product/passage-helper.tsx", import.meta.url), "utf8"),
  ].join("\n");
  const keys = new Set([...source.matchAll(/\b(?:t|setNotice|setError)\(\s*"([^"]+)"/g)].map((match) => match[1]));
  keys.add("Analysis loaded from approved file.");
  assert.ok(keys.size > 300, "expected the workspace to call t() for its interface strings");
  const missing = [...keys].filter((key) => translate("vi", key) === key || translate("zh", key) === key);
  assert.deepEqual(missing, []);
});

test("Vietnamese uses consistent terms for claims, findings, the agent and review status", () => {
  assert.equal(translate("vi", "Replay as-of date (optional)"), "Ngày chốt dữ liệu lịch sử (không bắt buộc)");
  assert.equal(translate("vi", "Monitoring story"), "Diễn biến kiểm chứng");
  assert.equal(translate("vi", "Agent"), "Trợ lý giám sát");
  assert.equal(translate("vi", "Claim"), "Thông tin công bố");
  assert.equal(translate("vi", "Claims ·"), "Thông tin công bố ·");
  assert.equal(translate("vi", "claim"), translate("vi", "claims"));
  assert.equal(translate("vi", "findings"), "phát hiện");
  assert.equal(`${translate("vi", "Status")}: ${translate("vi", "Pending human review")}`, "Trạng thái: Chưa duyệt");
  assert.equal(translate("vi", "Needs review:"), "Cần rà soát:");
  assert.equal(`${translate("vi", "p.")} 6`, "tr. 6");
});

for (const [suffix, ids] of [
  ["_2023-01-15", []],
  ["_2024-09-01", ["F-R4-B001"]],
  ["", ["F-R1-B001", "F-R2-B001", "F-R3-B001", "F-R4-B001"]],
] as const) {
  const result: AnalysisResult = fixture(`analysis_result_dev${suffix}`);
  test(`${result.requestId}: every pinned reason and action is localized in EN, VI and ZH`, () => {
    assert.deepEqual(result.findings.map((row) => row.id), ids);
    for (const locale of languages) {
      for (const finding of result.findings) {
        for (const raw of [finding.reason, finding.nextAction]) {
          const output = translateFinding(locale, raw);
          assert.notEqual(output, raw, `${locale}: ${finding.id}`);
          assert.doesNotMatch(output, /CHUA_DU|CHƯA ĐỦ|NEEDS_REVIEW|\{\d+\}/);
          if (locale === "zh") assert.match(output, /\p{Script=Han}/u);
          if (locale === "en") assert.doesNotMatch(output, /[À-ỹ]/u);
          if (locale === "vi") assert.doesNotMatch(output, /\bclaim\b|fully allocated|HK\$ million/);
        }
        if (finding.id === "F-R4-B001") {
          const action = translateFinding(locale, finding.nextAction);
          assert.match(action, { en: /Ask the issuer for the period-end ratio/, vi: /tổ chức phát hành cung cấp tỷ lệ cuối kỳ/, zh: /向發行人索取期末比例/ }[locale]);
          assert.equal(translateFinding(locale, finding.nextAction.replace("CHUA_DU", "CHƯA ĐỦ")), action);
          const year = suffix ? 2024 : 2025;
          assert.ok(translateFinding(locale, finding.reason).includes(locale === "vi" ? `31/03/${year}` : `${year}-03-31`));
        }
      }
    }
  });
}

test("live R4 supports other bond IDs and dates without changing user text", () => {
  const finding = replay.findings.find((row) => row.id === "F-R4-B001")!;
  const reason = finding.reason.replaceAll("2025-03-31", "2026-09-30").replace("B001", "B017");
  for (const locale of languages) {
    const output = translateFinding(locale, reason);
    assert.notEqual(output, reason);
    assert.match(output, /B017/);
    assert.match(output, locale === "vi" ? /30\/09\/2026/ : /2026-09-30/);
    assert.equal(translateFinding(locale, "Original: Giữ CHUA_DU/NEEDS_REVIEW"), "Original: Giữ CHUA_DU/NEEDS_REVIEW");
  }
});

test("G9 keeps the reported unit scale for each change and the signed percent precision", () => {
  const reason = 'Metric "CO2e" (bond B001) thay đổi từ 903,722,000 kgCO2e (2024) sang 881,474.236 tCO2e (2025): -22,247,764 kgCO2e / -22,247.764 tCO2e (-2.46%). Đây là thông tin thay đổi theo kỳ, không phải mâu thuẫn.';
  assert.match(translateFinding("vi", reason), /-22\.247\.764 kgCO₂e \/ -22\.247,764 tCO₂e \(-2,46%\)/);
  assert.match(translateFinding("zh", reason), /-22,247,764 kgCO₂e \/ -22,247\.764 tCO₂e（-2\.46%）/);
  assert.match(translateFinding("en", reason), /-22,247,764 kgCO2e \/ -22,247\.764 tCO2e \(-2\.46%\)/);
});

test("R2 and R3 show exact localized changes and distinguish estimates from measured performance", () => {
  const [, r2, r3] = replay.findings;
  assert.match(translateFinding("en", r2.reason), /up \+126 \(\+2\.08%\)/);
  assert.match(translateFinding("en", r3.reason), /17,500 → 17,100 tCO2e\/year \(-400, -2\.29%\)/);
  assert.match(translateFinding("vi", r2.reason), /6\.051 → 6\.177 triệu HK\$.*\+126 triệu HK\$ \(\+2,08%\)/);
  assert.match(translateFinding("vi", r3.reason), /17\.500 → 17\.100 tCO₂e\/năm.*-2,29%/);
  assert.match(translateFinding("zh", r2.reason), /\+2\.08%/);
  assert.match(translateFinding("zh", r3.reason), /-2\.29%/);
  for (const locale of languages) {
    const text = `${translateFinding(locale, r3.reason)} ${translateFinding(locale, r3.nextAction)}`;
    assert.match(text, { en: /does not establish a change in measured performance/, vi: /chưa đủ để kết luận hiệu quả thực đo đã thay đổi/, zh: /不足以證明實測成效有所改變/ }[locale]);
    assert.doesNotMatch(text, /improved|declined|thực đo (?:tăng|giảm)|成效(?:上升|下降)/);
  }
  const amended = r2.reason.replace("6,177", "6,178").replace("+126", "+127");
  assert.ok(translateFinding("vi", amended).includes(`+${decimalChange("6051", "6178")!.percent!.replace(".", ",")}%`));
  const factor = r3.reason.replace(" Các claim", " Báo cáo đồng thời ghi hệ số phát thải CLP 0.39 → 0.38. Các claim");
  assert.match(translateFinding("vi", factor), /CLP: 0,39 → 0,38/);
  assert.match(translateFinding("en", factor), /CLP emission factor: 0.39 → 0.38/);
  assert.match(translateFinding("zh", factor), /排放系數：0.39 → 0.38/);
});

test("pinned metric names, values and units localize without mutating evidence or losing digits", () => {
  const snapshot = JSON.stringify(workspace);
  for (const row of workspace.claims) {
    assert.equal(localizedMetric("en", row.metricName), row.metricName);
    for (const locale of ["vi", "zh"] as const) {
      assert.notEqual(localizedMetric(locale, row.metricName), row.metricName);
      assert.doesNotMatch(localizedValue(locale, row), /fully allocated|HK\$ million|\/year|limited|Certificate/);
    }
  }
  assert.equal(localizedValue("vi", workspace.claims[4]), "6.051 triệu HK$");
  assert.equal(localizedValue("zh", workspace.claims[5]), "6,177 百萬港元");
  assert.equal(localizedValue("vi", workspace.claims[7]), "17.500 tCO₂e/năm");
  assert.equal(localizedValue("en", workspace.claims[10]), "51%");
  assert.equal(localizedValue("vi", { valueRaw: "+126", unit: "HK$ million" }), "+126 triệu HK$");
  assert.equal(localizedValue("vi", { valueRaw: "9,007,199,254,740,993.080", unit: "kgCO2e/year" }), "9.007.199.254.740.993,080 kgCO₂e/năm");
  assert.equal(localizedValue("vi", { valueRaw: "12,34", unit: "unknown" }), "12,34 unknown");
  assert.equal(localizedMetric("vi", "Other user metric"), "Other user metric");
  assert.equal(JSON.stringify(workspace), snapshot);
});

test("shortId preserves pinned IDs and shortens only generated UUIDs for display", () => {
  for (const id of ["C006", "B001", "D003", "F-R4-B001", "issuer-custom-identifier-of-any-length"]) assert.equal(shortId(id), id);
  assert.equal(shortId("claim-12345678-1234-4321-8bcd-0123456789ab"), "claim-12345678…89ab");
  assert.equal(shortId("12345678-1234-4321-8bcd-0123456789ab"), "12345678…89ab");
  assert.equal(shortId("F-G9-bond-12345678-1234-4321-8bcd-0123456789ab-1"), "F-G9-bond-12345678…89ab-1");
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
