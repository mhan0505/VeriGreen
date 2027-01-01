import type { Claim, ClaimReview, Evidence, ProductDocument, Workspace } from "./contracts.ts";
import {
  fold,
  evidenceQuestion,
  financingSide,
  hasDay,
  metricTopic,
  reportingDay,
} from "./evidence-qa-query.ts";
import { decimalChange, reconcileClaim, valueAppearsIn } from "./reconcile.ts";
import { latestReview, normalizeQuote } from "./workspace.ts";

export type EvidenceHit = {
  claim: Claim;
  document: Pick<ProductDocument, "id" | "title" | "publicationDate">;
  citations: Evidence[];
  decision?: ClaimReview["decision"];
  allocationBond?: string;
  day?: string;
  showValue: boolean;
};

function group(c: Claim) {
  return JSON.stringify([c.issuerId, c.bondId, c.scope, c.scopeDescription, c.basis]);
}

// For quotes with multiple bond columns, require a unique printed amount and
// check the tranche label against the selected bond. Never add adjacent cells.
function rightColumn(c: Claim, quote: string, bond: string) {
  const columns = [
    ...normalizeQuote(quote).matchAll(
      /\b(\d{4}) (?:green )?bond:\s*(?:[A-Z]+\$?|\$)\s*([\d,.]+)/gi,
    ),
  ];
  if (!columns.length) return true;
  const matching = columns.filter((m) => decimalChange(m[2], c.valueRaw)?.delta === "0");
  return (
    matching.length === 1 &&
    new RegExp(`(?:${matching[0][1]} (?:green )?bond|(?:green )?bond ${matching[0][1]})`, "i").test(
      bond,
    )
  );
}

function grounded(c: Claim, quotes: string[], pages: string[], bond: string) {
  const value = c.valueRaw.trim();
  if (!value || c.extractionUncertainty || !quotes.some((quote) => valueAppearsIn(value, quote)))
    return false;
  if (reconcileClaim(c, quotes, pages).some((issue) => issue.severity === "REVIEW")) return false;
  if (!quotes.every((quote) => rightColumn(c, quote, bond))) return false;
  if (c.unit === "%") {
    // Match the percentage itself, not a date or amount elsewhere in a table.
    const percentages = quotes.flatMap((q) => [
      ...normalizeQuote(q).matchAll(/([+−-]?[\d,.]+)\s*%/g),
    ]);
    if (percentages.length !== 1 || decimalChange(percentages[0][1], value)?.delta !== "0")
      return false;
  }
  if (metricTopic(c) === "split") {
    if (c.unit !== "%" || c.basis !== "REPORTED_ACTUAL") return false;
    const side = financingSide(c.metricName || c.text);
    if (!side || side !== financingSide(quotes.join(" "))) return false;
  }
  if (
    metricTopic(c) === "allocation" &&
    quotes.some((q) => /earmark/i.test(q)) &&
    !/earmark/i.test(value)
  )
    return false;
  return true;
}

function comparison(rows: EvidenceHit[]) {
  if (rows.length !== 2) return;
  const [a, b] = rows;
  const left = a.claim;
  const right = b.claim;
  if (
    !a.day ||
    !b.day ||
    a.day >= b.day ||
    !a.showValue ||
    !b.showValue ||
    group(left) !== group(right) ||
    !left.metricName ||
    left.metricName !== right.metricName ||
    !left.unit ||
    left.unit !== right.unit ||
    left.unit === "%" ||
    !["REPORTED_ACTUAL", "ESTIMATE"].includes(left.basis) ||
    left.scope === "UNKNOWN" ||
    !a.document.publicationDate ||
    !b.document.publicationDate ||
    a.document.publicationDate >= b.document.publicationDate
  )
    return;
  const change = decimalChange(left.valueRaw, right.valueRaw);
  if (change) return { from: a, to: b, start: a.day, end: b.day, ...change };
}

// Treat explicitly named issuers and currency units as constraints. Never use
// the denomination in the bond title to convert the reported allocation.
function issuerFilter(question: string, workspace: Workspace) {
  const text = fold(question);
  const names = new Set(
    text.match(/\b(?:clp|mtr|hsbc|tesla|apple|aahk)\b|airport authority|機管局|港鐵|中電/g) ?? [],
  );
  for (const match of question.matchAll(/\b[A-Z]{2,10}\b/g)) {
    if (
      !/^(?:FY|HK|HKD|USD|US|CNY|EUR|RMB|GBP|JPY|AUD|GHG|SPO|PDF|ISIN|ESG|SLL|CO|THE|IN|VS|FOR|AND|TO|OF|FROM|WHY|WHAT|HOW|DID|BOND|GREEN|COMPARE|ALLOCATION|TWO)$/.test(
        match[0],
      )
    )
      names.add(fold(match[0]));
  }
  const explicit = text.match(/\b(?:for|issuer|cua|cho) (?:the )?([a-z][a-z0-9-]*)\b/)?.[1];
  if (
    explicit &&
    !/^(?:the|ra|duyet|t\d+|[bcd]\d+|trai|nam|ky|du|von|bao|cac|green|bonds?|both|fiscal|periods?|project|terminal|allocation|financing|refinancing|fy\d*|last|latest|this|march|airport|review|human|me)$/.test(
      explicit,
    )
  )
    names.add(explicit);
  for (const issuer of workspace.issuers) {
    const name = fold(issuer.legalName);
    if (name.length >= 3 && text.includes(name)) names.add(name);
  }
  const aliases: Record<string, string> = {
    aahk: "airport authority",
    機管局: "airport authority",
    港鐵: "mtr",
    中電: "clp",
  };
  return new Set(
    workspace.issuers
      .filter((i) => {
        const legal = fold(i.legalName);
        return [...names].every((n) =>
          [n, aliases[n]].some(
            (name) =>
              name &&
              (` ${legal} `.includes(` ${name} `) ||
                (legal.includes(name) && /[\u3400-\u9fff]/.test(name))),
          ),
        );
      })
      .map((i) => i.id),
  );
}

function currencies(text: string): string[] {
  return (
    fold(text)
      .replaceAll("hk$", "hkd")
      .replaceAll("us$", "usd")
      .replaceAll("rmb", "cny")
      .match(/\b(?:usd|hkd|eur|cny|gbp|jpy|aud|cad|sgd|vnd)\b/g) ?? []
  );
}

/** `claims` is the entire permitted search corpus. Return only the cited spans,
 * never a document's other pages, analysis, or free-form review reasons. */
export function answerEvidence(workspace: Workspace, claims: Claim[], question: string) {
  const query = evidenceQuestion(question);
  const text = fold(question);
  const issuers = issuerFilter(question, workspace);
  const units = currencies(text);
  const isins = text.match(/\b[a-z]{2}[a-z0-9]{9}\d\b/g) ?? [];
  const docs = new Map(workspace.documents.map((d) => [d.id, d]));
  const evidence = new Map(workspace.evidence.map((e) => [e.id, e]));
  const bonds = new Map(workspace.bonds.map((b) => [b.id, b]));
  const hits: EvidenceHit[] = [];
  const context: (EvidenceHit & { day: string })[] = [];
  for (const c of claims) {
    if (
      !issuers.has(c.issuerId) ||
      /\b\d{5}\b|(?:hkex|stock code|ma co phieu)\s*:?\s*\d/.test(text)
    )
      continue;
    if (units.some((unit) => !currencies(c.unit).includes(unit))) continue;
    const doc = docs.get(c.documentId);
    const bond = c.bondId ? bonds.get(c.bondId) : undefined;
    if (isins.some((isin) => !bond?.isin?.toLowerCase().includes(isin))) continue;
    if (
      !doc ||
      doc.issuerId !== c.issuerId ||
      !c.evidenceIds.length ||
      ((c.scope === "BOND" || c.bondId) && bond?.issuerId !== c.issuerId)
    )
      continue;
    const citations = c.evidenceIds
      .map((id) => evidence.get(id))
      .filter((e): e is Evidence => !!e && e.documentId === doc.id && !!e.quote.trim());
    if (citations.length !== c.evidenceIds.length) continue;
    const quotes = citations.map((e) => e.quote);
    const decision = latestReview(workspace, c)?.decision;
    if (query.pending && decision) continue;
    if (!query.inScope(c, doc, bond?.name ?? "")) continue;
    const match = query.matches(c, doc, quotes);
    const status =
      query.wantsSplit &&
      c.scope === "BOND" &&
      c.basis === "REPORTED_ACTUAL" &&
      metricTopic(c) === "allocation";
    if (!match && !status) continue;
    const pages = citations.map((e) => doc.pages.find((p) => p.number === e.page));
    if (pages.some((p, i) => !p || !normalizeQuote(p.text).includes(normalizeQuote(quotes[i]))))
      continue;
    const texts = pages.map((p) => p!.text);
    const date = reportingDay(c);
    const day =
      date &&
      texts.some((text) => hasDay(text, date)) &&
      (!doc.publicationDate || date <= doc.publicationDate)
        ? date
        : undefined;
    if (query.dates.length && date && !day) continue;
    const showValue =
      (!decision || decision === "SUPPORTED") &&
      !pages.some((p) => p?.ocr?.needsReview) &&
      ((!date && !c.eventDate && !query.wantsSplit) || !!day) &&
      grounded(c, quotes, texts, bond?.name ?? "");
    const hit: EvidenceHit = {
      claim: c,
      citations,
      day,
      decision,
      showValue,
      allocationBond: metricTopic(c) === "project" ? bond?.name : undefined,
      document: { id: doc.id, title: doc.title, publicationDate: doc.publicationDate },
    };
    if (match) hits.push(hit);
    else if (status && day && showValue && quotes.some((q) => hasDay(q, day)))
      context.push({ ...hit, day });
  }

  // Status is only a dated reference for a gap. It never supplies a percentage.
  const keyOf = (h: EvidenceHit) =>
    query.wantsSplit && h.claim.scope === "BOND" ? h.claim.bondId : group(h.claim);
  const latest = new Map<string | null, EvidenceHit>();
  for (const hit of [...hits, ...context]) {
    const key = keyOf(hit);
    if (hit.day && hit.day > (latest.get(key)?.day ?? "")) latest.set(key, hit);
  }
  const gaps = context.filter(
    (h) =>
      (query.dates.length || latest.get(keyOf(h))?.day === h.day) &&
      !hits.some((r) => r.showValue && keyOf(r) === keyOf(h) && r.day === h.day),
  );
  const rows = hits
    .filter((h) => !query.latest || (!!h.day && latest.get(keyOf(h))?.day === h.day))
    .sort((a, b) => (a.day ?? "").localeCompare(b.day ?? ""));
  const series = new Map<string, EvidenceHit[]>();
  for (const row of rows) {
    const key = row.claim.metricName;
    const items = series.get(key) ?? [];
    items.push(row);
    series.set(key, items);
  }
  const changes =
    query.pending ||
    query.dates.length > 2 ||
    new Set(query.issues).size > 1 ||
    new Set(query.projects).size > 1
      ? []
      : [...series.values()].flatMap((items) => {
          const change = comparison(items);
          return change ? [change] : [];
        });
  return {
    rows,
    changes,
    gaps,
    insufficient: query.compare && !changes.length && !query.wantsSplit,
  };
}
