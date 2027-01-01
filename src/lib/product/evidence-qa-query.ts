import type { Claim, ProductDocument } from "./contracts.ts";

// Normalize only the lookup keys. Display strings and evidence remain untouched.
export function fold(text: string) {
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .replace(/\s+/g, " ")
    .trim();
}

const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const pad = (s: string) => s.padStart(2, "0");
const day = (y: string, m: string, d: string) => `${y}-${pad(m)}-${pad(d)}`;

function normalizeDates(text: string) {
  return fold(text)
    .replace(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g, (_, y, m, d) => day(y, m, d))
    .replace(/(\d{1,2}) thang (\d{1,2}) (?:nam )?(\d{4})/g, (_, d, m, y) => day(y, m, d))
    .replace(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g, (_, d, m, y) => day(y, m, d))
    .replace(/\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/g, (_, y, m, d) => day(y, m, d))
    .replace(/\b([a-z]+) (\d{1,2}),? (\d{4})\b/g, (all, month: string, d, y) =>
      months.includes(month.slice(0, 3)) ? `${d} ${month} ${y}` : all,
    )
    .replace(/\b(\d{1,2}) ([a-z]+),? (\d{4})\b/g, (all, d, month: string, y) => {
      const m = months.indexOf(month.slice(0, 3));
      return m < 0 ? all : day(y, String(m + 1), d);
    });
}

// A year in the bond name, a fiscal year and the day of a disclosure are
// different constraints. Publication cutoffs are applied upstream by reportScope.
const bondYear =
  /\b(?:(\d{4}) (?:green )?bonds?|(?:green bonds?|bonds? issued in|trai phieu(?: xanh)?)(?: issued(?: in)?| phat hanh(?: nam)?| nam)? (\d{4}))\b|(\d{4})\s*年?\s*(?:發行的?\s*)?(?:綠色)?債券/g;
const fiscal = /(?:fy\s*)?((?:19|20)\d{2})\s*\/\s*(\d{2}|\d{4})(?!\d)/g;
// Keep the instrument when replacing a period in a follow-up. Rebuild only
// simple topic queries; free-form text, IDs and qualifiers must be edited explicitly.
export function refinePeriod(previous: string, year: string) {
  const q = evidenceQuestion(previous);
  if (q.wanted.size !== 1 || !/^(?:19|20)\d{2}$/.test(year)) return year + " ";
  const text = normalizeDates(previous);
  const issues: string[] = [];
  const cleaned = text
    .replace(bondYear, (match) => {
      issues.push(match);
      return "§";
    })
    .replace(fiscal, " ")
    .replace(/(?<!\d)(?:19|20)\d{2}(?:-\d{2}-\d{2})?(?!\d)/g, " ")
    .replace(/§/g, () => issues.shift() ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return `${cleaned} · ${year}`;
}
function periods(text: string) {
  return (
    normalizeDates(text)
      .replace(fiscal, (_, start, end) => `${start}/${end.slice(-2)}`)
      .match(/(?<!\d)(?:19|20)\d{2}(?:-\d{2}-\d{2}|\/\d{2})?(?!\d)/g) ?? []
  );
}

export function reportingDay(claim: Claim) {
  const dates = periods(claim.reportingPeriod).filter((p) => p.length === 10);
  if (dates.length > 1 || (dates.length && claim.eventDate && dates[0] !== claim.eventDate)) return;
  return dates[0] ?? claim.eventDate ?? undefined;
}

export function hasDay(text: string, date: string) {
  return normalizeDates(text).includes(date);
}

const refinancing = /\bre[- ]?financ|tai (?:cap von|tai tro|vay)|再融資|再貸款/;
const financing =
  /\b(?:new|fresh) (?:financ|funding)|tai tro moi|cap von moi|von moi|新融資|新增融資/;
export function financingSide(text: string) {
  const normalized = fold(text);
  if (refinancing.test(normalized)) return "refinancing";
  if (financing.test(normalized)) return "new";
}
const split =
  /\b(?:split|financing|funding mix|finance mix)|co cau von|ty le (?:tai tro|tai cap von)|融資|資金比例/;
const emissions =
  /emission|\b(?:t?co2e?|ghg|carbon)\b|phat thai|khi thai|giam thai|排放|減碳|減排|碳量|溫室氣體/;
const energy =
  /\b(?:energy|electricity|mwh|kwh)\b|nang luong|tiet kiem dien|dien tiet kiem|節能|能源|電量|節電/;
const allocation = /allocat|earmark|phan bo|danh rieng|分配|分撥|撥款|預留/;
const total =
  /\btotal\b|how much|amount|tong (?:so |von )?|bao nhieu tien|bao nhieu von|總額|合共|總共|多少資金|金額/;
const commitment = /commitment|promise|timing|deadline|cam ket|thoi han|承諾|期限|時限/;
const topics = {
  emissions,
  energy,
  commitment,
  assurance: /assurance|dam bao|鑒證|核證/,
  certificate: /certific|chung nhan|認證|證書/,
  opinion: /opinion|second.party|\bspo\b|y kien|意見|第二方/,
};
const topicNames = Object.keys(topics) as (keyof typeof topics)[];
const projectId = /\bt\s*\d+\b/g;
function projectIds(text: string) {
  return (text.match(projectId) ?? []).map((id) => id.replaceAll(" ", ""));
}

export function metricTopic(c: Claim) {
  const metric = fold(c.metricName || c.text);
  if (financingSide(metric) || (split.test(metric) && c.unit === "%")) return "split";
  const topic = topicNames.find((name) => topics[name].test(metric));
  if (topic) return topic;
  if (allocation.test(metric)) {
    if (c.scope === "PROJECT") return "project";
    if (total.test(metric)) return "total";
    return "allocation";
  }
  return "other";
}

export function evidenceQuestion(question: string) {
  const q = fold(question)
    .replace(/二號客運廊/g, " t2 ")
    .replace(/\bterminal (\d+)\b|第?(\d+)號客運大樓/g, (_, a, b) => `t${a || b}`);
  const issues = [...q.matchAll(bondYear)].map((m) => m[1] || m[2] || m[3]);
  const dates = [...new Set(periods(q.replace(bondYear, "")))];
  const projects = projectIds(q);
  // Never look up a ratio by substring (e.g. 51/49 in 6,051 and 5,498).
  const ratio = /(?<![\d/.,])([1-9]\d?)\s*%?\s*[:/]\s*([1-9]\d?)\s*%?(?![\d/])/u.exec(q);
  const wantsSplit = !!financingSide(q) || split.test(q) || !!ratio;
  const wanted: Set<ReturnType<typeof metricTopic>> = new Set(
    topicNames.filter((name) => topics[name].test(q)),
  );
  if (wantsSplit) wanted.add("split");
  if (!wantsSplit && !wanted.has("commitment")) {
    if (
      projects.length &&
      (!wanted.size || allocation.test(q) || /\band emissions|va phat thai|及排放/.test(q))
    )
      wanted.add("project");
    else if (total.test(q) && (allocation.test(q) || /proceeds|von|資金/.test(q)))
      wanted.add("total");
    else if (allocation.test(q)) wanted.add("allocation");
  }
  const pending =
    /pending|(?:awaiting|needs?|requires?) (?:human )?review|unreviewed|chua (?:duoc )?(?:duyet|ra soat)|(?:can|cho) (?:duyet|ra soat)|[待需未](?:人工)?覆核/.test(
      q,
    );
  const ids = q.match(/\b[bcd]\d{3,}\b/g) ?? [];
  const qualifiers = [
    /\bwater\b|nuoc|用水/,
    /\bwaste\b|chat thai|廢物/,
    /\bsolar\b|mat troi|太陽能/,
    /\bmaturity\b|dao han|到期/,
    /\bcoupon\b|lai suat|票息/,
    /\bscope [123]\b|pham vi [123]|範疇[一二三123]/,
  ].filter((term) => term.test(q));
  const terms =
    q
      .match(/[\p{L}\d]+/gu)
      ?.filter(
        (word) =>
          word.length > 1 &&
          !/^(?:the|what|where|does|did|is|are|was|were|for|in|of|show|me|find|on|and|co|la|gi|ve|cho|biet|nao)$/.test(
            word,
          ),
      ) ?? [];

  function inScope(c: Claim, doc: ProductDocument, bond: string) {
    const name = fold(`${c.scopeDescription} ${c.metricName}`);
    if (!ids.every((id) => [c.id, c.documentId, c.bondId].some((ref) => ref?.toLowerCase() === id)))
      return false;
    if (!qualifiers.every((term) => term.test(fold(c.metricName || c.text)))) return false;
    if (projects.length && !projectIds(name).some((id) => projects.includes(id))) return false;
    if (
      issues.length &&
      !issues.some((y) =>
        fold(bond)
          .match(bondYear)
          ?.some((s) => s.includes(y)),
      )
    )
      return false;
    if (/(?:portfolio|danh muc|投資組合)/.test(q) && c.scope !== "PORTFOLIO") return false;
    if (/(?:bond[- ]level|cap trai phieu|債券層面)/.test(q) && c.scope !== "BOND") return false;
    if (
      /\b(?:measured|actual)\b|thuc do|thuc te|實測|實際/.test(q) &&
      c.basis !== "REPORTED_ACTUAL"
    )
      return false;
    if (/estimat|uoc tinh|估算|預計/.test(q) && c.basis !== "ESTIMATE") return false;
    if (dates.length) {
      const day = reportingDay(c);
      const periodsOfClaim = periods(c.reportingPeriod);
      const years = day ? [day.slice(0, 4)] : periodsOfClaim.filter((p) => p.length === 4);
      if (
        !dates.some((p) =>
          p.includes("/")
            ? [...periodsOfClaim, ...periods(doc.reportingPeriod)].includes(p)
            : p.length === 4
              ? years.includes(p)
              : p === day,
        )
      )
        return false;
    }
    return true;
  }
  function matches(c: Claim, doc: ProductDocument, quotes: string[]) {
    if (ratio) {
      const side = financingSide(c.metricName || c.text);
      return (
        !!side &&
        metricTopic(c) === "split" &&
        c.unit === "%" &&
        Number(c.valueRaw) === Number(ratio[side === "new" ? 1 : 2])
      );
    }
    if (wanted.size) return wanted.has(metricTopic(c));
    if (pending) return true;
    const text = fold(
      [
        c.id,
        c.documentId,
        c.bondId,
        c.metricName,
        c.text,
        c.scopeDescription,
        doc.title,
        ...quotes,
      ].join(" "),
    );
    return terms.length > 0 && terms.every((word) => text.includes(word));
  }
  return {
    matches,
    inScope,
    pending,
    wantsSplit,
    ratio: !!ratio,
    issues,
    projects,
    wanted,
    dates,
    latest: /latest|current|most recent|moi nhat|gan nhat|hien tai|最新|最近|現時/.test(q),
    compare:
      /compar|chang|differ|versus|\bvs\b|how much more|so sanh|thay doi|chenh lech|bien dong|tang bao nhieu|比較|變動|變化|相差/.test(
        q,
      ),
  };
}
