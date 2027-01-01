/**
 * Deterministic extraction of the T2 Concourse table from the English page 10
 * text of AAHK's Sustainable Finance Transactions Annual Report.
 *
 * This is a text parser, not a model and not live monitoring: the caller
 * supplies the exact page text (included fixture from the linked report).
 * A page that does not pass every rule yields an explicit failure rather than
 * a partial or guessed record.
 */

export type T2PageFields = {
  project: string;
  completionYear: number;
  status: string;
  allocationAsOf: string;
  bond2023HKDm: number;
  bond2022HKDm: number | null;
  matched: {
    project: string;
    completionDate: string;
    status: string;
    allocation: string;
    bond2023: string;
    bond2022: string | null;
  };
  digest: string;
};

export type T2Extraction =
  | { ok: true; value: T2PageFields }
  | { ok: false; reason: "not_t2_project" | "missing_completion" | "missing_status" | "missing_allocation" | "missing_bond" };

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

function normalizePageText(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2000-\u200b\u202f\ufeff]/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n");
}

function digestOf(value: unknown) {
  const json = JSON.stringify(value);
  let left = 0x811c9dc5;
  let right = 5381;
  for (let index = 0; index < json.length; index++) {
    const code = json.charCodeAt(index);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right, 33) ^ code;
  }
  return `${json.length}:${left >>> 0}:${right >>> 0}`;
}

function parseIsoDay(day: string, monthName: string, year: string): string | null {
  const month = MONTHS.indexOf(monthName.toLowerCase());
  const dayNumber = Number(day);
  if (month < 0 || dayNumber < 1 || dayNumber > 31) return null;
  const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(check.valueOf()) || check.toISOString().slice(0, 10) !== iso ? null : iso;
}

export function extractT2Page(rawText: string): T2Extraction {
  const text = normalizePageText(rawText);
  const projectMatch = /Project name\s*\n\s*(T2 Concourse)\s*\n/i.exec(text);
  if (!projectMatch) return { ok: false, reason: "not_t2_project" };

  const completionMatch = /Completion date\s*\n\s*(20\d{2})\b/.exec(text);
  if (!completionMatch) return { ok: false, reason: "missing_completion" };

  const statusMatch = /Project status\s*\n([\s\S]*?)\nGreen building\b/.exec(text);
  const status = statusMatch?.[1].replace(/\s+/g, " ").trim() ?? "";
  if (!status) return { ok: false, reason: "missing_status" };

  const allocationMatch = /Bond proceeds allocated\s*\n?\s*\(as of ([0-9]{1,2}) ([A-Z][a-z]+) (20\d{2})\)/.exec(text);
  const allocationAsOf = allocationMatch
    ? parseIsoDay(allocationMatch[1], allocationMatch[2], allocationMatch[3])
    : null;
  if (!allocationMatch || !allocationAsOf) return { ok: false, reason: "missing_allocation" };

  const bond2023Match = /2023 Green Bond:\s*HK\$\s*([\d,]+)\s*million/i.exec(text);
  const bond2023 = bond2023Match ? Number(bond2023Match[1].replace(/,/g, "")) : Number.NaN;
  if (!bond2023Match || !Number.isFinite(bond2023) || bond2023 <= 0) return { ok: false, reason: "missing_bond" };

  const bond2022Match = /2022 Green Bond:\s*HK\$\s*([\d,]+)\s*million/i.exec(text);
  const bond2022 = bond2022Match ? Number(bond2022Match[1].replace(/,/g, "")) : Number.NaN;

  const fields = {
    project: projectMatch[1],
    completionYear: Number(completionMatch[1]),
    status,
    allocationAsOf,
    bond2023HKDm: bond2023,
    bond2022HKDm: Number.isFinite(bond2022) && bond2022 > 0 ? bond2022 : null,
  };
  const matched = {
    project: projectMatch[0],
    completionDate: completionMatch[0],
    status: statusMatch![0].trim(),
    allocation: allocationMatch[0].trim(),
    bond2023: bond2023Match[0].trim(),
    bond2022: bond2022Match ? bond2022Match[0].trim() : null,
  };
  return { ok: true, value: { ...fields, matched, digest: digestOf(fields) } };
}
