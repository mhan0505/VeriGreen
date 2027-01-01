# VeriGreen graph runtime — hand-built evaluation report

> **Disclaimer:** Hand-built evaluation suite — not an accuracy claim on real-world or issuer data. Most cases are synthetic; the real_data_mtr family is hand-labelled from verified quotes of the real MTR Sustainable Finance Report 2024 (see demo_claims_candidates.md). Figures describe this suite only.

Generated: 2027-01-01T07:26:50+00:00 · Transport: in-process FastAPI TestClient (`GET /health`, `POST /analyze`) · Engine: verigreen-graph 1.2.2 · Contract: sentinel-analysis-v1

## Headline

| Metric | Result | Target |
| --- | --- | --- |
| Cases passed / total | 41 / 41 (100.0%) | 100% |
| Precision (finding level) | 1.0000 (46 / 46) | — |
| Recall (finding level) | 1.0000 (46 / 46) | — |
| F1 (finding level) | 1.0000 | — |
| False YES alerts | 0 | 0 |
| Evidence trace coverage | 100.0% (48 / 48 findings) | 100% |
| Schema violations caught | 9 / 9 (100.0%) | 100% |
| Determinism: repeated runs identical | yes (2 repeated-request checks, 0 mismatches) | yes |

Finding-level confusion matrix: TP=46, FP=0, FN=0 across 33 analysis runs. Findings with an empty evidenceIds list: 1 (one G4 gap probe; see Anomalies).

## Definitions

- **findingMatching:** Each predicted finding from every analysis run is matched one-to-one to an expected finding by rule id prefix (R1-R4, G1-G9) and exact claim-id set (plus exact finding id where the contract fixes it); unmatched predictions are false positives and unmatched expectations are false negatives.
- **precisionRecallF1:** Precision = TP/(TP+FP), Recall = TP/(TP+FN), F1 = 2PR/(P+R), measured at finding level over all analysis runs. Synthetic suite figures only.
- **falseYesAlerts:** Predicted findings with alertDecision YES that do not match an expected finding whose expected alertDecision is YES (target 0).
- **evidenceTraceCoverage:** Share of predicted findings whose claimIds all exist in the request workspace, whose evidenceIds all exist in the workspace, and where every evidenceId is listed on at least one cited claim (target 100%).
- **schemaViolationsCaught:** Invalid payloads rejected with a 4xx HTTP status divided by all invalid payloads sent (target 100%).
- **determinism:** Repeated identical HTTP requests (same JSON body: 3x on the rich live workspace, 2x on the mixed replay workspace) returning byte-identical response bodies (target: identical).
- **expectedFindings:** Expectations are derived from the pipeline rule logic (R1-R4 in run_rules.py, G1-G9 in generic_rules.py) and the sentinel-analysis-v1 contract; the report is regenerated from the actual run results each time this script executes.

## Results by family

| Family | Passed | Failed | Total |
| --- | --- | --- | --- |
| domain_findings | 5 | 0 | 5 |
| generic_findings | 5 | 0 | 5 |
| negative_no_finding | 3 | 0 | 3 |
| replay_determinism | 2 | 0 | 2 |
| multi_bond_isolation | 3 | 0 | 3 |
| unknown_pub_date_replay | 2 | 0 | 2 |
| metric_normalization | 3 | 0 | 3 |
| server_quote_verification | 2 | 0 | 2 |
| commitment_gap | 2 | 0 | 2 |
| real_data_mtr | 2 | 0 | 2 |
| schema_violations | 9 | 0 | 9 |
| contract_echo | 2 | 0 | 2 |
| gap_probes | 1 | 0 | 1 |

## Cases

| # | Case | Family | Expected | Actual | Pass |
| --- | --- | --- | --- | --- | --- |
| 1 | `r2_increase_6051_to_6177` | domain_findings | live: R2×1 | live: R2×1 | PASS |
| 2 | `r2_decrease_needs_review` | domain_findings | live: R2×1 | live: R2×1 | PASS |
| 3 | `r1_allocation_status_change` | domain_findings | live: R1×1 | live: R1×1 | PASS |
| 4 | `r3_emissions_drop_flat_energy` | domain_findings | live: R3×1 | live: R3×1, G9×1 | PASS |
| 5 | `r4_missing_latest_financing_ratio` | domain_findings | live: R4×1 | live: R4×1 | PASS |
| 6 | `g1_unit_change` | generic_findings | live: G1×1 | live: G1×1 | PASS |
| 7 | `g2_scope_change` | generic_findings | live: G2×1 | live: G2×1 | PASS |
| 8 | `g3_basis_change` | generic_findings | live: G3×1 | live: G3×1 | PASS |
| 9 | `g6_same_period_contradiction` | generic_findings | live: G6×1 | live: G6×1 | PASS |
| 10 | `rich_workspace_live_fires_G1_G2_G3_G5_G6` | generic_findings | rich-live: G1×1, G2×1, G3×1, G5×1, G6×1 | rich-live: G1×1, G2×1, G3×1, G5×1, G6×1 | PASS |
| 11 | `r2_same_value_two_periods_no_finding` | negative_no_finding | live: none | live: none | PASS |
| 12 | `unrelated_metric_change_no_findings` | negative_no_finding | live: none | live: none | PASS |
| 13 | `identical_same_period_duplicates_no_g6` | negative_no_finding | live: none | live: none | PASS |
| 14 | `replay_id_skips_generic_keeps_domain` | replay_determinism | live-mixed: R2×1, G6×1; replay-mixed: R2×1 (2x identical) | live-mixed: R2×1, G6×1; replay-mixed: R2×1, identical | PASS |
| 15 | `repeated_live_requests_byte_identical` | replay_determinism | rich-live-3x: G1×1, G2×1, G3×1, G5×1, G6×1 (3x identical) | rich-live-3x: G1×1, G2×1, G3×1, G5×1, G6×1, identical | PASS |
| 16 | `same_metric_period_two_bonds_no_g6` | multi_bond_isolation | two-bonds-same-period: none | two-bonds-same-period: none | PASS |
| 17 | `per_bond_r2_chains_not_merged` | multi_bond_isolation | two-bonds-r2: R2×2 | two-bonds-r2: R2×2 | PASS |
| 18 | `per_bond_g1_chains_own_claims` | multi_bond_isolation | two-bonds-g1: G1×2 | two-bonds-g1: G1×2 | PASS |
| 19 | `undated_claims_only_in_g5_finding` | unknown_pub_date_replay | undated-with-dated: G5×1 | undated-with-dated: G5×1 | PASS |
| 20 | `historical_replay_dated_r2_and_undated_g5_separate` | unknown_pub_date_replay | historical-replay: R2×1, G5×1 | historical-replay: R2×1, G5×1 | PASS |
| 21 | `fuzzy_metric_spellings_join_one_chain_g1` | metric_normalization | live: G1×1 | live: G1×1 | PASS |
| 22 | `word_order_variant_g6_still_fires` | metric_normalization | live: G6×1 | live: G6×1 | PASS |
| 23 | `distinct_metrics_never_merge` | metric_normalization | live: none | live: none | PASS |
| 24 | `quote_not_on_page_fires_g7` | server_quote_verification | live: G7×1 | live: G7×1 | PASS |
| 25 | `clean_quotes_no_g7` | server_quote_verification | live: G1×1 | live: G1×1 | PASS |
| 26 | `commitment_gap_fires_g8_not_g6` | commitment_gap | live: G3×1, G8×1 | live: G3×1, G8×1 | PASS |
| 27 | `commitment_met_no_g8` | commitment_gap | live: G3×1 | live: G3×1 | PASS |
| 28 | `mtr_real_page10_claims_g5_only` | real_data_mtr | live: G5×1 | live: G5×1, G9×1 | PASS |
| 29 | `mtr_real_rounding_pair_g1_g5_no_false_g6` | real_data_mtr | live: G1×1, G5×1 | live: G1×1, G5×1 | PASS |
| 30 | `missing_evidence_reference` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 31 | `unsupported_contract_version` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 32 | `invalid_json_body` | schema_violations | HTTP 400/422 rejected | HTTP 422 | PASS |
| 33 | `non_dict_json_body` | schema_violations | HTTP 400/422 rejected | HTTP 422 | PASS |
| 34 | `unknown_bond_reference` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 35 | `unknown_document_reference` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 36 | `duplicate_claim_id` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 37 | `invalid_scope_enum` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 38 | `invalid_event_type_enum` | schema_violations | HTTP 422 rejected | HTTP 422 | PASS |
| 39 | `contract_echo_rich_live` | contract_echo | rich-contract-live: G1×1, G2×1, G3×1, G5×1, G6×1 | rich-contract-live: G1×1, G2×1, G3×1, G5×1, G6×1 | PASS |
| 40 | `contract_echo_replay_domain_finding` | contract_echo | replay-contract: R2×1 | replay-contract: R2×1 | PASS |
| 41 | `g4_reachable_via_empty_evidence_ids` | gap_probes | g4-empty-evidence: G4×1 | g4-empty-evidence: G4×1 | PASS |

## Failures

No failing cases.

## Informational validation probes (not counted as cases)

| Probe | HTTP | Findings | Observation |
| --- | --- | --- | --- |
| `missing_evidenceIds_field` | 422 | none | Claim omits the required evidenceIds key (client schema requires it); the service catches the KeyError path and answers 422 instead of 500. |
| `evidence_quote_not_on_page` | 200 | R2×1, G7×1 | Evidence quote does not occur on the cited document page; since engine 1.2.0 the service re-checks quotes itself and reports the mismatch as a G7 finding. |

## Anomalies and notes

- G4 (missing-evidence) is defensive/unreachable on schema-valid workspaces: the client validateWorkspace requires every claim to carry at least one evidenceId, so a client-valid payload cannot reach G4. The service's build_graph does not enforce that min(1) rule: case 'g4_reachable_via_empty_evidence_ids' posted a claim with evidenceIds: [] and received HTTP 200 with findings [{"id": "F-G4-B-EVAL-1-1", "status": "UNVERIFIED", "alertDecision": "NEEDS_REVIEW", "evidenceIds": []}]. G4 is therefore reachable only through payloads that the client schema rejects.
- Server validation note: a claim missing the required evidenceIds key returns HTTP 422 (the KeyError path in build_graph is caught and mapped to a 422 invalid-request response, never a 500).
- Quote verification is enforced server-side since engine 1.2.0 (rule G7): the quote-not-on-page probe returned HTTP 200 with findings ['G7', 'R2']. It still fires only for payloads that bypass the client's validateWorkspace, which rejects such workspaces before the request is sent.
- asOfDate is carried in the request but the engine does not filter documents by it; exclusion of undated documents from historical replay is a client-side step (createAnalysisRequest). The service flags undated-document claims with G5 (alert NEEDS_REVIEW) when they are present in the submitted workspace.
