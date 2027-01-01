# AAHK T2 Concourse · 2026 follow-up

On the empty review screen, expand **AAHK 2026** below **Open 3 PDFs** and **SLL & ESG**. The default view includes the 28 August release. Switch to 27 August to see what was available the day before. Return to release day to inspect both pages and copy the draft question with its two PDF links. If the browser denies clipboard access, select the complete text in the read-only field.

The card parses two included page-10 English texts with a deterministic text extractor (`src/lib/product/t2-extract.ts`). The page texts are fixtures extracted from the linked PDFs; nothing is fetched at runtime. `t2-update-case.ts` filters by the report package release day, then compares the completion years, allocation dates and amounts. Each record carries its provenance (method, page, digest), and extraction fails explicitly if a required field is missing. The draft uses the resulting years. The card uses local React state only. It does not import documents, run the Agent, contact a provider, send a question, change a decision or write to workspace storage. Opening an external source requires internet access. No new PDF is bundled.

## Reading the evidence

The two English **Sustainable Finance Transactions Annual Report** tables identify the project as **T2 Concourse**. The excerpts below retain the source wording with whitespace normalized. The first status is shortened in the card; the ellipsis signals omitted text.

| AAHK source | Completion date | Project status | Bond proceeds allocated (as of 31 March 2025) |
| --- | --- | --- | --- |
| [2024/25, p. 10](https://www.hongkongairport.com/iwov-resources/file/sustainability/environment/sustainable-finance/AAHK_Sustainable_Finance_Transactions_Annual_Report_202425_ENG.pdf#page=10) | 2025 | In progress – Foundation works were completed. The superstructure works continued in tandem with the fit-out and building services works | 2023 Green Bond: HK$6,177 million |
| [2025/26, p. 10](https://www.hongkongairport.com/iwov-resources/file/sustainability/environment/sustainable-finance/AAHK_Sustainable_Finance_Transactions_Annual_Report_202526_ENG.pdf#page=10) | 2027 | In progress | 2023 Green Bond: HK$6,177 million |

The table year moves forward by two years. Neither row establishes the actual completion date, cause of the revision, subsequent cash flows or a breach. Both reports list “45,000 MWh total annual energy savings” under “Estimated key environmental impacts”. Footnote 7 cautions that the figures may change with further modelling. The draft asks when actual savings will be measured and reported. The home example's HK$126 million increase compares **different** dates (31 March 2024 and 31 March 2025).

The [2025/26 report, p. 8](https://www.hongkongairport.com/iwov-resources/file/sustainability/environment/sustainable-finance/AAHK_Sustainable_Finance_Transactions_Annual_Report_202526_ENG.pdf#page=8) states: “For details on new funding versus refinancing for Eligible Projects, see previous SFTs Annual Reports.” This passage does not give the split at 31 March 2025. R4 remains open; the issuer may have provided further information elsewhere.

## Date basis and verification

`REPORT_PACKAGE_RELEASE` uses inclusive Hong Kong calendar days. Both announcements link to the full Sustainability Reports. The table was checked in each full report and in each standalone PDF. Standalone posting dates are unverified. The initial 4/1/0 saved finding counts and all three DEV cutoffs remain separate from this case.

| Package | Announcement | Matching T2 table in full PDF |
| --- | --- | --- |
| 2024/25 | [29 August 2025, 11:30 HKT](https://www.hongkongairport.com/en/media-centre/press-release/2025/pr_1809) | [PDF p. 152](https://www.hongkongairport.com/iwov-resources/file/sustainability/sustainability-report/AA_Sustainability_Report_202425_ENG.pdf#page=152) |
| 2025/26 | [28 August 2026, 15:00 HKT](https://www.hongkongairport.com/en/media-centre/press-release/2026/pr_1885) | [Appendix VI, PDF p. 171](https://www.hongkongairport.com/iwov-resources/file/sustainability/sustainability-report/AA_Sustainability_Report_202526_ENG.pdf#page=171) |

SHA-256 of the official PDFs checked during implementation, in the same order as the tables:

```text
2024/25 standalone  a0f39eb7cfcd1c2ae1496838b651194f3ffb99c92e9c609af508ac7cdcc247db
2025/26 standalone  04adcab5860a15e7cc6eed57820cee4404b56fd6dc2bf31c2bdc6235979cf290
2024/25 full        2334defd88cbc0518c670bd6915fd38e2a320cf5d609bbb86e09a0ffc40a5dfb
2025/26 full        e7b82f5db8a65362a49a9ed2dd73e5a9f07d64f41064f69522b0a7439a279d33
```

The page links use PDF viewer fragments; viewers that ignore them require manual navigation to the labelled page. The application does not re-fetch or validate external files at runtime.

## Focused checks

`node --experimental-strip-types --test src/lib/product/t2-extract.test.ts src/components/product/t2-update.test.ts` checks page-10 extraction, whitespace handling, explicit failures, the date boundary, records, computed differences, draft languages and source URLs offline.

- Scope checks to `[data-t2-update]`. `[data-t2-toggle]` starts with `aria-expanded="false"` and controls the disclosure.
- `[data-t2-as-of="2026-08-27"]` selects one `[data-t2-report]`, one source link and no draft. `[data-t2-as-of="2026-08-28"]` restores two reports, five source links and the draft. The selected button has `aria-pressed="true"`.
- Check `[data-t2-result]`, `[data-t2-draft]` and `[data-t2-copy]` in English, Vietnamese and Traditional Chinese (Hong Kong). Check the clipboard fallback by denying clipboard writes. The prior home links still use `[data-example-year]` exclusively.
