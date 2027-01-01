# VeriGreen walkthrough: what changed, and what still needs a source?

[Open the demo](https://baseproduct.vercel.app/) · [Setup and checks](../README.md#development) · [Vietnamese walkthrough](SCENARIO_WALKTHROUGH.md)

Start in an empty browser workspace. Choose English, Tiếng Việt or 繁體中文（香港）. Follow **Quick guide** for the guided route, or dismiss the welcome prompt to explore directly. The AAHK replay and fictional loan example work without a model. Use the optional MTR exercise in a separate workspace to keep the replay input unchanged.

## 1. Find the open question in the AAHK reports

On the home page, try **AAHK · T2**, then ask “Source?” and “Why?”. Open both page 10 citations. Choose **Explore AAHK example** for the [prepared workspace](../public/pilot/workspace.dev.json) with five PDFs and 16 cited claims. Return to **Home** for the monitoring overview, review queue and schedule. **Open 3 PDFs** is a separate AAHK exercise for practising extraction. For your own documents, **Add bond → Save** opens the PDF upload form automatically.

You can also begin with **Import PDF**. If you have no issuer yet, enter the bond details first. The selected file stays attached for you to check before saving. To start with a question, enter “Compare the last two reports” and choose **Set up monitoring**. Add a source or choose the AAHK example, check the objective and date, then choose **Run monitoring cycle**. Entering a stock code such as `01747` instead opens the HKEX form. Check the code and cutoff before searching.

In **Findings**, set **Replay as-of date** to `2025-12-31`, choose **Run analysis** and review the graph consent prompt. An exact match tries the bundled file first. If that file is unavailable, the app can send the filtered request to the configured graph service. Check **Findings source** to see which returned the result; **Check graph connection** only tests service availability.

Select a finding by topic:

- **T2 Concourse allocation** (R2). On p. 10 of each [2023/24](../public/pilot/D004_AAHK_Report_2023_24.pdf#page=10) and [2024/25](../public/pilot/D003_AAHK_Report_2024_25.pdf#page=10) report, check the 2023 green bond column. HK$6,051 million became HK$6,177 million, an increase of HK$126 million. Avoid adding another issuance's allocation.
- **Financing and refinancing split** (R4). The sample records a 51% new financing / 49% refinancing split at 31 March 2023. Its claims do not establish the split at 31 March 2025. Ask for the later breakdown and calculation. The issuer may have published it elsewhere.

**Page text** highlights a located quote. Switch to **Original PDF** and enlarge the page to check layout. **Open PDF** opens the cited page separately. **Back to previous view** returns to the originating control. Select text for **Explain selection**: the glossary is local, and a configured model can answer scoped reading questions. An explanation does not change a decision.

## 2. Let the agent choose the next check

With the same cutoff, open **Monitor disclosures**, check the latest successful comparison and expand **Run options and schedule**. Try this **Monitoring objective**:

> Check evidence and compare allocations over time. If the financing split needs review, search saved pages for refinancing and draft an issuer question.

Choose **Run monitoring cycle**. Watch **Agent activity** for the actual tool choices, observations, cited pages and stop reason. The planner sees the objective, cutoff, counts and aggregate results after each step. Keep private material out of the objective. Page search runs locally across eligible documents; a match still needs inspection. A draft requires a flagged comparison with usable citations from the current saved analysis.

**Model-selected reason** means the planner supplied an allowed code. **Locally inferred reason** means it omitted the code and the app inferred one from the action and observations. Check **Graph HTTP attempts** for a retry and its cause. A live graph step can retry once within the original deadline for a recognized network error, timeout or temporary outage. Cancellation, quota and validation errors stop the attempt.

The planner can stop early. If **Current handoff** has a result, open it. Otherwise use **Findings → Run analysis** for a direct comparison. If there are no eligible claims, check the date and capture evidence first.

**Review reminder** is local. Optional auto-run needs an open tab, a due cadence, graph consent and claims. Only a successful cycle with a graph comparison advances the reminder. An incomplete cycle pauses auto-run; review the stop reason before retrying. Model features share a default daily budget of 120 calls per warm server instance.

**Alert centre.** On Home or Monitoring, scroll to **Alert centre**. With no saved baseline, existing findings are not counted as new; click **Save current view as baseline** to record one explicitly. Change the cutoff or rerun, return to the Alert centre and compare the **new · changed · no longer in the current result** counts. Background refresh does not move the baseline. In the Home chat, try “Which alerts are new?”, “What failed overnight?” and “Which assets are unchecked?”. The centre's baseline and handling history are stored separately from the workspace backup; use **Export centre data** to download them.

## 3. Prepare a question and record a review

1. In **Findings → Issuer questions**, select the issuer. Edit the question, check the cited page and return to the draft. Clear any you want to omit, and **Export questions** before reloading. The text file includes source references. The app sends no correspondence.
2. Open R4's audit trail. Check the rule, request, linked claims, evidence and available hashes. Record **Unverified** with a reason such as: “The packet includes the 2023 split. Request the calculation and page for 31 March 2025.” The original machine proposal remains visible.
3. In **Items to review**, use the arrows or claim picker. Check each cited page alongside the claim. A draft note stays in memory during a reader visit. Saving appends a decision and moves to the next pending claim when available. Supporting one claim cannot resolve an entire multi-claim comparison by itself.
4. Rerun a stale result. **Saved analysis history** checks the saved input and review hashes on restore. **Unchanged since prior run** describes the machine signal for matching input and cutoff. It says nothing about whether the reviewer agrees.

## 4. Change the cutoff and check the report

In **Compare past reviews**, inspect the included and excluded documents, then run each date with the unchanged [DEV source records](../engine/05_Product_Bridge/verified_documents.csv). The annual reports use report-package release dates. The cutoff controls which sources are available, while review notes reflect current work.

| Cutoff | What the bundled comparison shows |
| --- | --- |
| [2025-12-31](../public/pilot/analysis_result_dev.json) | Allocation status (R1), T2 Concourse allocation (R2), Estimated environmental impact (R3) and Financing and refinancing split (R4). Changes in estimates alone cannot establish a change in measured performance. |
| [2024-09-01](../public/pilot/analysis_result_dev_2024-09-01.json) | Only R4 remains. Read the reason again: the latest eligible reporting period has changed. |
| [2023-01-15](../public/pilot/analysis_result_dev_2023-01-15.json) | The comparison ran and returned no findings. A provider failure displays an error instead. |

Return to `2025-12-31` and rerun. Open **Report**. Clear one of the claims cited by R2 and check the attached findings count. Change **Publication cutoff**: the date mismatch excludes the old analysis. Restore the matching cutoff and all relevant claims. Verify the selected sources and review status before choosing **Generate report**.

Check **Exception summary** as you change the selection. The app builds this brief for both Markdown exports. It separates machine flags from human decisions and shows up to three items. In the full, unreviewed example, look for the financing question first, then the allocation and estimated emissions figures.

With a model configured, check **Selected source passages** against the cited pages. In `report-v6`, the model ranks numbered excerpts. The app validates the IDs, allows one budgeted retry for an invalid selection and adds the source wording and citations. Check the bond name and ISIN. In the **Source and decision log**, a pending finding shows only the machine proposal and review state. A recorded decision adds the effective alert. Choose **Print / Save PDF** to print locally.

In **Evidence**, try the local T2 and emissions questions. Open the cited pages to check +HK$126 million (+2.08%) and the change in estimated avoided emissions of −400 tCO₂e/year (−2.29%). In a fresh workspace expand **AAHK 2026** to compare the completion estimates on either side of the 28 August release. Both tables retain the March 2025 allocation date. This deterministic comparison is separate from the graph.

For a local Markdown export, use **Evidence → Export report**. **Export records** includes page text and review history; keep uploaded PDFs separately. The **Audit log** has its own JSON export.

## 5. Compare a loan target with dated events

Leave the bond replay on an earlier date and open **SLL & ESG**. **Published through** starts at **today in Hong Kong**. This view has its own cutoff and local records.

1. Choose **Try fictional case**. In this isolated example, open the Pier 7 notice, follow a link to the wastewater target, then follow the link back. A reported 1,280 m³ exceeds the 1,200 m³ maximum. The water-reuse target has no result on file. Check the observation date, reporting deadline and loan terms before drawing conclusions.
2. Move the fictional cutoff to `2025-01-31`. The wastewater observation is due, but the result published on `2025-02-14` is still hidden. Move forward to `2025-04-10` to include the notice. Example reviews disappear when you exit.
3. **Return to my records**. Add an **SLL · KPI / SPT** with target and result sources, enter an **HKEX ESG** disclosure manually with stock code, period and URL, or import monitoring JSON. Dated bond claims also appear under **Bond file**.
   For regulatory announcements, use **Search HKEX** with a cutoff on or after 8 September 2026. Inspect 00171 (a former director) and 01747 (company and former directors). Read the decision before confirming an entity. The search has limited coverage and never adds a case automatically.
4. **Refresh news** retrieves recent English HKMA press releases. Optional refresh runs every 15 minutes while this view is open and the tab is visible. The feed includes routine releases and has limited coverage. Read the linked item, then use **Check entity** only for a relevant event. Confirm the legal entity before saving. Other events can be entered manually.
5. Check both publication dates and the project's reporting boundary. Matching uses the same normalized legal name; duplicate issuer names can block comparison. Publication order alone cannot establish causality. **Record review** saves a local note for the current evidence. **Download review case** includes that note if it still applies. **Export JSON** is a separate transfer of dated monitoring records without reviews, inbox or bond claims.

## Optional: build a live comparison from MTR's report

Choose **Add bond** in an empty workspace. For MTR Corporation Limited, check the CNY 2.75% green notes due 2034 (`HK0001055620`) against Table 1 and Annex 1 of the [Sustainable Finance Report 2024](https://www.mtr.com.hk/sustainability/assets/pdf/en/2024/MTR_Sustainable_Finance_Rpt_2024.pdf). Keep identity pending until checked. Choose **Save**, select the combined report in the upload form and choose **Read and save PDF**. Leave publication date blank unless you have release evidence. [Source metadata and PDF hash](../engine/08_Field_Benchmark/sources.json) are under `M24`.

For each row, select the passage on the indicated page and choose **Capture claim**. Use the same bond for routing, a consistent metric name and scope description within each pair, and `REPORTED_ACTUAL`. Preserve the issuer and portfolio scopes. These figures cannot be assigned to this bond individually.

| PDF page | Reporting period | Scope | Metric | Value and unit |
| --- | --- | --- | --- | --- |
| 10 | 2023 | Issuer | Railway operating GHG emissions | 903,722,000 kgCO2e |
| 10 | 2024 | Issuer | Railway operating GHG emissions | 881,474,236 kgCO2e |
| 2 | 2024 | Portfolio | Eligible investments allocation | 29.1 HKD billion |
| 4 | 2024 | Portfolio | Eligible investments allocation | 29,076 HKD million |

Use the report's stated year-end basis where applicable; leave unsupported event dates blank. Temporal links depend on event dates. For AI-assisted capture, **Extract with AI → Select relevant pages** ranks local text by topic and figures. Review the page budget and cache before starting. On image-only pages, use **OCR this page** and verify the preview against the PDF first.

Clear the replay date and use **Run analysis** with a connected graph service. Check the returned rules against the [transcriptions](../engine/08_Field_Benchmark/claims.py). The portfolio figures agree at the narrative's precision: HK$29,076 million rounds to HK$29.1 billion. A unit-change prompt (G1) can flag the scale difference. G5 concerns the unknown publication date. The railway figures imply a decrease of 22,247,764 kgCO2e (about 2.46%); G9 is informational. Actual findings depend on entered fields and provider version.

**Evidence boundary:** the separate [field benchmark](../engine/08_Field_Benchmark/README.md) uses 118 quote rows and 65 comparisons across five AAHK, MTR and CLP PDFs. For CLP facilities ETL02 and ETL04, **Different figures for one period** (G6) returns `UNVERIFIED / NEEDS_REVIEW`. Reconcile the tables on pp. 6–8 before drawing conclusions about issuer error. The self-authored cases provide no independent labels or market-wide accuracy estimate.
