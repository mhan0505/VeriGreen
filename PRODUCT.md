# VeriGreen

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Financial and ESG analysts prepare the working file: identify the instrument, collect disclosures, inspect citations and record decisions. Credit risk analysts monitor changes, assess their relevance and decide what requires follow-up. Asset managers, auditors and compliance teams need to reconstruct the reasoning from the exported record. These are user needs, not account types or permissions.

## Product Purpose

Help an analyst answer three questions: What changed in the disclosure? Which passage supports the answer? What still requires human judgement? A reviewer should be able to reopen the exact page and explain the decision, including why the evidence was insufficient.

## Positioning

Evidence-first, AI-assisted, human-controlled monitoring for sustainable finance. Green bond disclosure review is the primary workflow for banks and ESG funds. Sustainability-linked loans (SLL) and ESG disclosures extend the coverage. HKEX and HKMA supply external information. The challenge scenario is Monitoring and Risk Alerts.

## Operating Context

The analyst moves between issuer reports, a review queue, dated comparisons and an evidence pack. A change in allocation can merit a question even when both reported amounts are accurate. A revised emissions estimate remains an estimate. Neither an alert nor silence establishes compliance, misconduct or greenwashing.

## Capabilities and Constraints

- The standalone application stores records in the current browser. Clearing site data can remove them. The records export excludes uploaded PDF bytes. Use public documents in the demo. Distinguish local storage from the inputs sent for each remote operation.
- Deterministic rules propose findings. Models may extract candidates, choose bounded tools or rank eligible citations. A person records a decision and its reason. Review remains possible without a model key.
- Preserve original files, citations, decisions, snapshots, preferences and published replay fixtures. A new interface must offer the same working actions or keep the existing entry points. New statuses require a reproducible rule and a defined source of data.
- Shared accounts, authorisation by job title, cross-device sync, continuous background execution and certified audit retention are outside the standalone baseline.

## Brand Commitments

Retain VeriGreen's financial editorial identity, the T2 Concourse example, the original attributed illustration and direct links to both reports. Use precise language about the claim, evidence, cutoff and uncertainty.

## Evidence on Hand

[AAHK workspace](public/pilot/workspace.dev.json) · [Independent 2026 follow-up](docs/T2_UPDATE.md) · [HKEX lookup limits](docs/HKEX.md) · [Recorded browser checks](screenshots/product-production-qa.json). These demonstrate specific cases. No customer endorsement, measured time saving or general accuracy is implied.

## Product Principles

1. Put the source, its date and the next decision within reach of each other.
2. Keep extraction provenance, quotation matching, human assessment and freshness independent.
3. Show the monitoring outcome first. Make the agent's objective, consent, limits and execution history inspectable.
4. Preserve the distinction between activity, changes to evidence and review decisions.
5. Give an honest recovery path for missing, unavailable, stale or unsaved data.

## Accessibility & Inclusion

Support English, Vietnamese and Traditional Chinese for Hong Kong, keyboard operation, small screens, reduced motion and light/dark themes. Keep source passages verbatim and label statuses in words. See the [Phase 1 specification](docs/ux/README.md) for the proposed interaction and acceptance criteria.
