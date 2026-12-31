import type { ReportAnalysisInput, ReportFindingInput } from "./report.ts";

const citation = /\[Doc:\s*([^\]\n]+?),\s*p\.\s*(\d+(?:\s*,\s*p\.\s*\d+)*)\]/g;
const pageKey = (title: string, page: number) =>
  `${title.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase()}::${page}`;

// Compare exact decimal strings. Number() rounds large values, and stripping
// arbitrary commas, signs or percentages can change the meaning of a figure.
function figures(text: string) {
  const tokens = text.normalize("NFKC").replaceAll("−", "-")
    // A unit or project identifier (CO2e, T2, B001) cannot support a quantity.
    .match(/\b(?:CO2e?|[BCT]\d+)\b|\d{4}-\d{2}-\d{2}|[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*%)?/gi) ?? [];
  return tokens.map((token) => token.replace(/[,\s]/g, "").replace(/(\.\d*?)0+(?=%?$)/, "$1").replace(/\.(?=%?$)/, ""));
}

const factualVerb = /\b(?:allocat(?:ed|es)|report(?:ed|s)|stating|stated|states|disclos(?:ed|es)|record(?:ed|s)|achiev(?:ed|es)|committ(?:ed|es)|estimat(?:ed|es)|project(?:ed|s)|target(?:ed|s)|financ(?:ed|es)|earn(?:ed|s)|reduc(?:ed|es)|increas(?:ed|es)|emit(?:ted|s)|generat(?:ed|es)|sav(?:ed|es))\b/i;

/** Return a repair hint for the first offending sentence. Page/title digits,
 * graph calculations and free-form review reasons never authorize prose figures. */
export function groundingProblem(text: string, claims: ReportFindingInput[], analysis?: ReportAnalysisInput, summaryOnly = false) {
  const pages = new Map<string, Set<string>>();
  const scopes = new Map<string, Set<string>>();
  const refs = new Set<string>();
  for (const claim of claims) {
    refs.add(claim.claimId);
    for (const item of claim.evidence) {
      if (item.evidenceId) refs.add(item.evidenceId);
      const key = pageKey(item.documentTitle, item.page);
      const numbers = pages.get(key) ?? new Set<string>();
      for (const token of figures(item.quote)) numbers.add(token);
      pages.set(key, numbers);
      const scope = scopes.get(key) ?? new Set<string>();
      for (const token of figures(claim.scopeDescription)) scope.add(token);
      scopes.set(key, scope);
    }
  }
  for (const row of analysis?.findings ?? []) {
    refs.add(row.findingId);
    refs.add(row.rule);
  }

  // Protect periods in titles and p. references during sentence splitting.
  const citations: string[][] = [];
  let invalid = "";
  if (/[\u0000\u0001]/.test(text)) return "Invalid control character in report.";
  const prose = text.replace(citation, (raw, title: string, list: string) => {
    const keys = (list.match(/\d+/g) ?? []).map((page) => pageKey(title, Number(page)));
    if (keys.some((key) => !pages.has(key))) invalid = raw;
    citations.push(keys);
    return `\u0000${citations.length - 1}\u0001`;
  });
  if (claims.length && !citations.length) return "The report contains no source citations.";
  if (invalid) return `The report cites a source that was not supplied: ${invalid}`;
  if (/[[(]\s*doc\s*:/i.test(prose)) return "The report uses a non-canonical citation.";
  for (const line of prose.split(/\r?\n/)) {
    const body = line.replace(/^\s*(?:[-*+]\s+|\d{1,2}[.)]\s+)/, "");
    for (const part of body.split(/(?<=[。！？!?])|(?<!\d)\.(?=\s|$)|(?<=\d)\.(?!\d)|\|/)) {
      const keys = new Set<string>();
      const sentence = part.replace(/\u0000(\d+)\u0001/g, (_, index: string) => {
        for (const key of citations[Number(index)]) keys.add(key);
        return " ";
      }).trim();
      if (!sentence) continue;
      const excerpt = sentence.slice(0, 160);
      if (summaryOnly && !keys.size) return `A sentence has no source citation: ${excerpt}`;
      if (!keys.size && factualVerb.test(sentence) && !/^(?:#|(?:this |the )?report makes no |human review:)/i.test(sentence))
        return `A factual sentence has no source citation: ${excerpt}`;
      const tokens = figures(sentence.replace(/\b[A-Za-z][\w-]*\b/g, (word) => refs.has(word) ? "" : word));
      if (!tokens.length) continue;
      // Older reports allowed a caution about a year in a single-source
      // uncertainty note. New summaries always require an explicit citation.
      if (!keys.size && pages.size === 1 && /^- \*\*Extraction Uncertainty:\*\*/.test(line) &&
          /^Do not treat /i.test(sentence) && tokens.every((token) => /^\d{4}$/.test(token))) {
        keys.add(citations[0][0]);
      }
      if (!keys.size) return `A sentence with a figure has no source citation: ${excerpt}`;
      const scope = !summaryOnly && /\(supplied scope\)/i.test(sentence);
      for (const token of tokens) {
        if (![...keys].some((key) => pages.get(key)?.has(token) || (scope && scopes.get(key)?.has(token))))
          return `The report states a figure or date that was not supplied by the cited evidence: ${token}.`;
      }
    }
  }
}
