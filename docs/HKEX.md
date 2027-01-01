# Manual HKEX lookup

In **SLL & ESG**, choose **Published through**, enter a stock code and select **Search HKEX**. A lookup runs only on submission. Changing the date clears the lookup; search again for that date. The fictional case has no live lookup. HKMA refresh and its optional schedule remain separate.

The headings, names and decision passages come from the English HKEX pages. The surrounding interface is available in English, Vietnamese and Traditional Chinese (Hong Kong). The subject labels are provisional. Review the linked original for context, later developments and appeals. Stock codes can be reassigned. Neither a match nor a missing result establishes credit quality, a breach, misuse of proceeds or a problem with a particular green bond.

## Review and storage

The last successful lookup is available on Home during this visit. Reopen it without another request. Changing the monitoring cutoff invalidates the result. The bond comparison date is independent. A failed refresh can show the earlier result with its timestamp and an error. Check the official link before acting.

The result separates the regulatory event, excerpt quality, instrument relevance and suggested next review. “Historical” means at least 31 days between the publication date and check time. This display threshold is a product convention. It carries no regulatory significance. The PDF action opens a local print view.

- The lookup reads objects of supported censure, criticism and statement clauses in the decision block. It distinguishes named people from the organisation in a role description, and processes separately listed subjects in either order. Unsupported structures, multiple codes and unrecognised lists can yield **Undetermined**. A listing cancellation may have no disciplinary decision passage.
- **Check entity** is available only for one corporate subject independently matched to the coded headline. Individual-only and undetermined results cannot be linked as company events. The editor starts with a blank legal name and unchecked confirmation. Enter the exact company name, confirm the original source and save. Changing the name clears confirmation. The existing case and whitespace normalisation applies; aliases, parents and subsidiaries are not substituted.
- Searches do not create monitoring records. A confirmed event retains the headline, date, URL, code, corporate scope and an excerpt in `source` (350 characters including the label; `…` marks truncation). The lookup displays up to 2,400 characters and 20 identified subjects. Check the original for the full list. An incomplete decision passage in the lookup cannot create a company link.
- **Source retrieved** refers to the service fetching an article or HKMA feed. A cached response keeps that time. **Recorded** refers to saving the confirmed event locally. Both display in HKT. The index retrieval and completion of a search are separate from article retrieval. An unsuccessful HKMA refresh leaves the previous links visible and suspends linking until a successful refresh.
- Monitoring JSON v2 separates the official source and ID from the method of entry. Event `provenance` includes the confirmed entity, linking basis, excerpt status and both timestamps when available. Reimport requires confirmation, marks the method as `import`, sets a new `recordedAt` and preserves `originalRecordedAt` when known. Imported metadata is supplied by the file; verify the linked source yourself. The local key remains `verigreen.monitoring.v1`. Older records and reviews can be opened without rewriting them or inventing missing times.
- Publication date is inclusive. The server applies the earlier of the requested cutoff and the current Hong Kong day to the response. Only an outside-date indicator is returned for later items. A historical search uses the current public index and page contents; it cannot reconstruct an earlier version of a page.

## Source and limits

`GET /api/hkex?code=01747&cutoff=2026-09-08` accepts 1–5 decimal digits (positive), plus an optional ISO calendar day. The server submits the unpadded numeric keyword to the [HKEX Regulatory Announcements index](https://www.hkex.com.hk/News/Regulatory-Announcements?sc_lang=en). No local names, records, credentials or dates are sent to HKEX. The code and cutoff appear in the app request URL and may be present in hosting access logs.

The server checks the echoed keyword, examines up to 20 rows on the first results page, matches the explicit stock code in the linked title and verifies up to five newest matching detail pages **before** filtering by date. Older or differently indexed notices can be missed. Every returned article must have an allowed dated path on `https://www.hkex.com.hk`, a matching headline and a matching publication date. Links are revalidated in the browser. HTML changes, blocked requests and unsupported English phrasing can limit the results. No fallback examples are injected.

The response distinguishes `partial` (limits or failed checks), `outside` (later items hidden), and an empty result. Invalid input returns 400; inaccessible or unrecognisable index pages return 503. Requests reject redirects, omit credentials, enforce a shared 12-second deadline and limit each HTML body to 1 MB. Each process coalesces concurrent searches for the same code, allows six different searches in flight and caches up to 64 public batches for five minutes (30 seconds when a detail failed). Client responses use `no-store`; the browser times out after 18 seconds.

For a connection reset or premature socket closure, the server discards the response and retries the same public URL once after 350 ms, within the original 12-second deadline. HTTP denials, rate limits and malformed pages are never retried. An unavailable source cannot create a company link.

## Reproducible checks

Run `node --experimental-strip-types --test src/lib/product/hkex.test.ts src/lib/product/monitoring.test.ts src/lib/product/signals.test.ts` for offline tests with synthetic HKEX markup. Live checks on 2027-01-01 included these development cases. They are examples, with no estimate of accuracy or completeness on other announcements.

| Code  | Official source                                                                                      | Observed result                                                                                                         |
| ----- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 00171 | [6 July 2026](https://www.hkex.com.hk/News/Regulatory-Announcements/2026/260706news?sc_lang=en)      | Individual only, former director Mr Wang Ping; company linking unavailable.                                             |
| 01747 | [8 September 2026](https://www.hkex.com.hk/News/Regulatory-Announcements/2026/260908news?sc_lang=en) | Home Control International Limited, Mr Gao Yu and Mr Chan Kwok King Kingsley; hidden through 7 September.               |
| 00789 | [11 December 2019](https://www.hkex.com.hk/News/Regulatory-Announcements/2019/191211news?sc_lang=en) | Company only; the notice expressly limits the sanctions to the company.                                                 |
| 08211 | [11 March 2026](https://www.hkex.com.hk/News/Regulatory-Announcements/2026/2603112news?sc_lang=en)   | Listing cancellation; disciplinary subjects undetermined. Two separate June decisions were also returned for this code. |
