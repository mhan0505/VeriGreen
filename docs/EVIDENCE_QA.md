# Ask about the evidence

On Home, ask **“Any new alerts?”**, **“Có gì mới?”** or **“今日有甚麼新警示？”**. The answer describes the selected bond scope and comparison time in Hong Kong, separating YES alerts, items needing review and changes in the reports. With no valid comparison, alert counts are unknown. A viewing baseline can be saved explicitly in the Alert centre. It is stored separately in this browser and is not part of the workspace export. With a comparable saved baseline the answer separates findings that are new, changed or no longer in the current result since that Hong Kong day; without one, or when the scope has changed, new alerts stay unknown. There is still no automatic overnight news scan. **“What should I review first?”** links to a YES alert first, then to a finding needing review if there is no YES alert. The review queue counts claims separately.

**“Any overdue KPIs?”** checks saved loan targets as of today in Hong Kong. A missing observation and a reported value outside target are different. Confirm contractual reporting deadlines in the loan terms. Open **SLL & ESG** to inspect the records and its own date filter.

On **Home** or **Overview**, ask “T2?” and select allocation or avoided emissions. In an empty workspace the T2 example reads the bundled public data without importing it. With saved records, choose an instrument when prompted. **Edit scope** returns the question to the input. Use **Findings** to change the publication cutoff. A follow-up re-runs the last evidence query against eligible records. A new workspace, review or incompatible selection requires a new question. The question stays in memory for this visit.

Try “Source?” / “Nguồn đâu?” / “出處呢？” after comparing T2 in 2024 and 2025. At a cutoff of 29 August 2025, D004 and D003 each supply a page 10 quotation. The HK$126 million difference is +2.08% relative to 2024. At 28 August only D004 qualifies. “Why?” separates the arithmetic from the missing explanation. “Draft it” displays an unsent question. PDF uses the browser print dialog. No conversational turn records a decision, contacts an issuer or runs the planner.

This is a rule-based aid for common phrases. Confirm issuer, tranche, metric, period and units on the page. Unfamiliar names, abbreviations and compound questions may not be recognised. Split a complex question into separate checks. The 2026 T2 construction example has its own publication cutoff and does not extend the five-document allocation sample.

Open **Evidence → Ask about the evidence**. Choose a suggested question, or type a metric, search phrase or reporting date and press Enter. Select a document title and page to reopen its original passage. Each result shows the scope, basis, current human review status and publication date where available. Quotes stay in the source language.

The panel runs in the browser without a model, key, network request or saved question history. It searches captured claims and their citations. A missing result only describes this selection. The issuer may have other disclosures.

| English | Tiếng Việt | 繁體中文（香港） |
| --- | --- | --- |
| Financing split on 31 March 2025? | Tỷ lệ tài trợ mới và tái tài trợ ngày 31/03/2025? | 2025年3月31日新融資和再融資各佔多少？ |
| How did T2 allocation change? | Vốn phân bổ cho T2 thay đổi thế nào? | T2 的資金分配有何變化？ |
| Compare avoided emissions | So sánh lượng phát thải tránh được | 比較避免的排放量 |
| What's pending human review? | Thông tin nào đang chờ rà soát? | 哪些陳述待人工覆核？ |

## Scope and safeguards

- Pass `workspace`, `claims={scope.selected}`, `locale` (`en`, `vi`, `zh`) and `onOpen` to the named `EvidenceQA` component. `reportScope` applies the publication cutoff, active bond, filters and selection upstream. The component recomputes results when those inputs change. For a claim with multiple citations, `onOpen` receives a copy with the clicked evidence ID as its only `evidenceIds` entry.
- A date in a question filters reporting dates. A bare year searches the reporting day’s year; a fiscal year such as `2023/24` searches the stated period. A year identifying a green bond filters the tranche. Questions do not change the workspace publication cutoff. For historical replay, set the cutoff in the desk first.
- The search recognizes common disclosure terms in all three languages and supports Vietnamese without tone marks. Other terms use literal keyword matching across selected claims, document titles and quotes. Prefer one metric at a time. The search cannot establish causality or answer arbitrary questions about an entire PDF.
- For financing, the latest dated allocation statement can point to a gap. Only a cited percentage can supply a share. A general split question can also show earlier shares under their own dates. An explicit date or latest-period request never substitutes a previous ratio. The tool never infers a complementary share.
- Each quotation must match its own page after the same Unicode and whitespace normalization used at import. Numeric answers use reconciliation, and multiple labelled bond columns require a matching amount and bond year. Ambiguity, questionable OCR or an adverse claim review can leave only the passage for inspection. Review labels reflect current claim-level decisions. Finding decisions and free-form review reasons do not supply answers.
- A change requires exactly two compatible numeric observations with the same metric, issuer, bond, scope, scope description, basis and unit, and increasing reporting and publication dates. The difference uses exact decimal arithmetic. Percentage shares are excluded. An estimate cannot establish measured performance.

## Checks

Run `node --experimental-strip-types --test src/lib/product/evidence-qa.test.ts src/lib/product/conversation.test.ts` from the product root. The tests exercise scoped replay, languages, original citations, review isolation, mixed tranches, incompatible endpoints and high-precision custom values.

Browser selectors: `[data-evidence-qa] > summary`, `[data-qa-question]`, `[data-qa-submit]`, `[data-qa-example="split"]`, `[data-qa-example="project"]`, `[data-qa-example="emissions"]`, `[data-qa-answer]`, `[data-qa-gap]`, `[data-qa-missing]`, `[data-qa-change]`, `[data-qa-hit]`, `[data-qa-source]`, `[data-qa-quote]`, `[data-qa-open]`. Source and hit attributes carry claim IDs; open buttons carry evidence IDs. Examples depend on the current selection.
