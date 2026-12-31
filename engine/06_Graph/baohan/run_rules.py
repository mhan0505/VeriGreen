#!/usr/bin/env python3
"""Rule engine B3: graph (sentinel-graph-v1) -> AnalysisResult (sentinel-analysis-v1).

Python 3 standard library only. Rules R1 -> R4 are implemented in the order and
with the conditions/reasons fixed in FinGraph_GreenBond_Data/06_Graph/README.md
section 4.1. No claim, evidence or bond ID is hardcoded: claims are selected by
metricName / scope / eventType / eventDate and chains are read from the
SAME_METRIC_NEXT edges. Evidence is read from the EVIDENCE_FOR edges.

Usage:
    python run_rules.py --graph ../minhanh/graph_dev.json --out analysis_result_dev.json
"""

from __future__ import annotations

import argparse
import json
import sys
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Iterable

GRAPH_SCHEMA = "sentinel-graph-v1"
ANALYSIS_CONTRACT = "sentinel-analysis-v1"

# Metric names used as selectors by the spec (not claim IDs).
METRIC_ALLOCATION_STATUS = "Allocation status"
METRIC_TOTAL_PROCEEDS = "Total proceeds allocated"
METRIC_PROCEEDS_ALLOCATED = "Proceeds allocated"
METRIC_PROCEEDS_EARMARKED = "Proceeds earmarked"
METRIC_T2_ALLOCATION = "Bond proceeds allocated to T2 Concourse"
METRIC_ENERGY = "Estimated annual energy savings"
METRIC_EMISSIONS = "Estimated annual avoided emissions"
METRIC_EMISSION_FACTOR = "Emission factor (CLP grid)"

EVENT_PROCEEDS_ALLOCATION = "PROCEEDS_ALLOCATION"


# ---------------------------------------------------------------------------
# Small helpers (numbers, text, IDs)
# ---------------------------------------------------------------------------

def normalize_text(value: Any) -> str:
    """Lower-case + collapse whitespace, as required for R1's comparison."""
    return " ".join(str(value if value is not None else "").lower().split())


def normalize_space(value: Any) -> str:
    return " ".join(str(value if value is not None else "").split())


def parse_num(value: Any) -> Decimal | None:
    """Read a number out of valueRaw, dropping thousands separators."""
    if value is None:
        return None
    text = str(value).strip().replace(",", "").replace(" ", "")
    if not text:
        return None
    try:
        return Decimal(text)
    except (InvalidOperation, ValueError):
        return None


def format_decimal(value: Decimal) -> str:
    """Thousands separators, no unnecessary trailing zeros (6051 -> 6,051)."""
    if value == value.to_integral_value():
        return f"{int(value):,}"
    text = format(value.normalize(), "f")
    negative = text.startswith("-")
    if negative:
        text = text[1:]
    whole, _, frac = text.partition(".")
    result = f"{int(whole):,}"
    if frac:
        result += "." + frac
    return ("-" if negative else "") + result


def format_value(raw: Any) -> str:
    """Format valueRaw like the source: commas for numbers, text untouched."""
    number = parse_num(raw)
    if number is not None:
        return format_decimal(number)
    return normalize_space(raw)


def format_signed(value: Decimal) -> str:
    """+126 / -400 style, used in R2/R3 reasons."""
    text = format_decimal(value)
    if value > 0:
        return "+" + text
    return text


def quantize_pct(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def dedupe(items: Iterable[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            result.append(item)
    return result


def same_value(raw_a: Any, raw_b: Any) -> bool:
    a, b = parse_num(raw_a), parse_num(raw_b)
    if a is not None and b is not None:
        return a == b
    return normalize_text(raw_a) == normalize_text(raw_b)


# ---------------------------------------------------------------------------
# Graph index
# ---------------------------------------------------------------------------

class Graph:
    """Read-only index over the graph JSON."""

    def __init__(self, data: dict[str, Any]) -> None:
        self.data = data
        self.nodes: list[dict[str, Any]] = list(data.get("nodes") or [])
        self.edges: list[dict[str, Any]] = list(data.get("edges") or [])

        self.claims: dict[str, dict[str, Any]] = {
            n["id"]: n for n in self.nodes if n.get("type") == "Claim" and "id" in n
        }
        self.evidence: dict[str, dict[str, Any]] = {
            n["id"]: n for n in self.nodes if n.get("type") == "Evidence" and "id" in n
        }
        self.bonds: list[str] = [
            n["id"] for n in self.nodes if n.get("type") == "Bond" and "id" in n
        ]

        # EVIDENCE_FOR: Evidence -> Claim. Keep graph order, drop dangling refs.
        self._evidence_by_claim: dict[str, list[str]] = {}
        # SAME_METRIC_NEXT: Claim -> Claim.
        self._next_edges: list[dict[str, Any]] = []
        for edge in self.edges:
            edge_type = edge.get("type")
            if edge_type == "EVIDENCE_FOR":
                src, dst = edge.get("from"), edge.get("to")
                if src in self.evidence and dst in self.claims:
                    self._evidence_by_claim.setdefault(dst, []).append(src)
            elif edge_type == "SAME_METRIC_NEXT":
                src, dst = edge.get("from"), edge.get("to")
                if src in self.claims and dst in self.claims:
                    self._next_edges.append(edge)

    # -- claim selectors ---------------------------------------------------
    def claim_sort_key(self, claim: dict[str, Any]) -> tuple[str, str, str]:
        return (
            str(claim.get("eventDate") or ""),
            str(claim.get("reportingPeriod") or ""),
            str(claim.get("id") or ""),
        )

    def claims_matching(
        self,
        metric: str,
        bond_id: str | None = None,
        scope: str | None = None,
    ) -> list[dict[str, Any]]:
        result = [
            claim
            for claim in self.claims.values()
            if claim.get("metricName") == metric
            and (bond_id is None or claim.get("bondId") == bond_id)
            and (scope is None or claim.get("scope") == scope)
        ]
        return sorted(result, key=self.claim_sort_key)

    # -- chains ------------------------------------------------------------
    def chains(
        self,
        metric: str,
        bond_id: str | None = None,
        scope: str | None = None,
    ) -> list[list[str]]:
        """Connected sequences of SAME_METRIC_NEXT for one metric/bond/scope.

        Each sequence is ordered from the earliest claim to the latest. Claims
        with no SAME_METRIC_NEXT edge form a one-claim sequence.
        """
        candidates = {
            claim["id"]
            for claim in self.claims_matching(metric, bond_id, scope)
        }
        successor: dict[str, str] = {}
        incoming: dict[str, int] = {cid: 0 for cid in candidates}
        for edge in self._next_edges:
            src, dst = edge["from"], edge["to"]
            if src not in candidates or dst not in candidates:
                continue
            # The graph spec produces at most one outgoing edge per claim.
            if src not in successor:
                successor[src] = dst
                incoming[dst] = incoming.get(dst, 0) + 1
            # Guard self-loop.
            if successor.get(src) == src:
                successor.pop(src, None)

        starts = sorted(
            (cid for cid in candidates if incoming.get(cid, 0) == 0),
            key=lambda cid: self.claim_sort_key(self.claims[cid]),
        )
        sequences: list[list[str]] = []
        visited: set[str] = set()
        for start in starts:
            sequence: list[str] = []
            current: str | None = start
            while current is not None and current not in visited:
                visited.add(current)
                sequence.append(current)
                current = successor.get(current)
            if sequence:
                sequences.append(sequence)
        # Claims stuck in a cycle are still represented, deterministically.
        for cid in sorted(
            candidates - visited, key=lambda cid: self.claim_sort_key(self.claims[cid])
        ):
            sequences.append([cid])
        return sequences

    def best_chain(
        self,
        metric: str,
        bond_id: str | None = None,
        scope: str | None = None,
        minimum: int = 2,
    ) -> list[dict[str, Any]] | None:
        """First chain (in deterministic order) with at least `minimum` claims."""
        for sequence in self.chains(metric, bond_id, scope):
            if len(sequence) >= minimum:
                return [self.claims[cid] for cid in sequence]
        return None

    # -- evidence ----------------------------------------------------------
    def evidence_for(self, claim_id: str) -> list[str]:
        """Evidence nodes linked to a claim via EVIDENCE_FOR, graph order."""
        return dedupe(
            ev_id
            for ev_id in self._evidence_by_claim.get(claim_id, [])
            if ev_id in self.evidence
        )

    # -- bonds to evaluate -------------------------------------------------
    def bond_ids(self) -> list[str]:
        bond_ids = set(self.bonds)
        for claim in self.claims.values():
            bond_id = claim.get("bondId")
            if bond_id:
                bond_ids.add(str(bond_id))
        return sorted(bond_ids)


# ---------------------------------------------------------------------------
# Finding construction
# ---------------------------------------------------------------------------

def build_finding(
    graph: Graph,
    rule: str,
    bond_id: str,
    claim_ids: list[str],
    status: str,
    alert_decision: str,
    reason: str,
    next_action: str,
) -> dict[str, Any]:
    """Assemble a finding, applying the missing-evidence rule from spec 4.

    - claimIds/evidenceIds contain only IDs that exist in the graph.
    - If any claim has no Evidence node, the finding becomes UNVERIFIED /
      NEEDS_REVIEW and the reason names the claim(s) whose evidence is missing.
    """
    claim_ids = dedupe(claim_ids)
    evidence_ids: list[str] = []
    missing_evidence: list[str] = []
    for claim_id in claim_ids:
        claim_evidence = graph.evidence_for(claim_id)
        if not claim_evidence:
            missing_evidence.append(claim_id)
        for ev_id in claim_evidence:
            if ev_id not in evidence_ids:
                evidence_ids.append(ev_id)

    if missing_evidence:
        status = "UNVERIFIED"
        alert_decision = "NEEDS_REVIEW"
        reason += (
            " Thiếu Evidence node cho claim: "
            + ", ".join(missing_evidence)
            + "."
        )

    return {
        "id": f"F-{rule}-{bond_id}",
        "claimIds": claim_ids,
        "evidenceIds": evidence_ids,
        "status": status,
        "alertDecision": alert_decision,
        "reason": reason,
        "nextAction": next_action,
    }


# ---------------------------------------------------------------------------
# R1 - Allocation status changes across periods
# ---------------------------------------------------------------------------

def rule_r1(graph: Graph, bond_id: str) -> dict[str, Any] | None:
    chain = graph.best_chain(METRIC_ALLOCATION_STATUS, bond_id, "BOND")
    if chain is None:
        return None
    first, last = chain[0], chain[-1]
    if normalize_text(first.get("valueRaw")) == normalize_text(last.get("valueRaw")):
        return None

    claim_ids = [claim["id"] for claim in chain]
    reason = (
        f"Trạng thái vốn của {bond_id} cập nhật từ "
        f"{format_value(first.get('valueRaw'))} (tại {first.get('eventDate')}) "
        f"sang {format_value(last.get('valueRaw'))} (tại {last.get('eventDate')})."
    )

    total_claims = graph.claims_matching(METRIC_TOTAL_PROCEEDS, bond_id, "BOND")
    for total in total_claims:
        claim_ids.append(total["id"])
        reason += (
            f" Tổng phân bổ được báo cáo tại {total.get('eventDate')} là "
            f"{format_value(total.get('valueRaw'))} {normalize_space(total.get('unit'))}."
        )

    for metric in (METRIC_PROCEEDS_ALLOCATED, METRIC_PROCEEDS_EARMARKED):
        claim_ids.extend(c["id"] for c in graph.claims_matching(metric, bond_id, "BOND"))
        for sequence in graph.chains(metric, bond_id, "BOND"):
            if len(sequence) < 2:
                continue
            values = " → ".join(
                format_value(graph.claims[cid].get("valueRaw")) for cid in sequence
            )
            reason += f" {metric}: {values}."

    reason += " Đây là cập nhật trạng thái, không phải mâu thuẫn."
    return build_finding(
        graph,
        "R1",
        bond_id,
        claim_ids,
        "SUPPORTED",
        "NO",
        reason,
        "Không phát cảnh báo mới; theo dõi kỳ báo cáo tiếp theo; "
        "tỷ lệ tài trợ/tái tài trợ cuối kỳ xem R4.",
    )


# ---------------------------------------------------------------------------
# R2 - Allocation to T2 Concourse changes
# ---------------------------------------------------------------------------

def rule_r2(graph: Graph, bond_id: str) -> dict[str, Any] | None:
    chain = graph.best_chain(METRIC_T2_ALLOCATION, bond_id, "PROJECT")
    if chain is None:
        return None
    first, last = chain[0], chain[-1]
    start, end = parse_num(first.get("valueRaw")), parse_num(last.get("valueRaw"))
    if start is None or end is None or start == 0:
        return None
    delta = end - start
    if delta == 0:
        return None
    pct = quantize_pct(delta / start * Decimal(100))
    if pct == 0:
        return None

    unit = normalize_space(last.get("unit"))
    base = (
        f"Phân bổ cho T2 Concourse (riêng {bond_id}): "
        f"{format_decimal(start)} → {format_decimal(end)} {unit}, "
    )
    period = (
        f" từ {first.get('eventDate')} đến {last.get('eventDate')}. "
        "Không cộng số của lô khác."
    )
    if delta > 0:
        reason = (
            base
            + f"tăng {format_signed(delta)} ({format_signed(pct)}%)"
            + period
        )
        return build_finding(
            graph,
            "R2",
            bond_id,
            [first["id"], last["id"]],
            "SUPPORTED",
            "NO",
            reason,
            "Không cần cảnh báo; theo dõi kỳ tiếp theo.",
        )
    reason = (
        base
        + f"giảm {format_signed(delta)} ({format_signed(pct)}%)"
        + period
    )
    return build_finding(
        graph,
        "R2",
        bond_id,
        [first["id"], last["id"]],
        "UNVERIFIED",
        "NEEDS_REVIEW",
        reason,
        "Kiểm tra thuyết minh điều chỉnh/tái phân bổ trong báo cáo.",
    )


# ---------------------------------------------------------------------------
# R3 - Estimated CO2e drops while estimated energy stays flat
# ---------------------------------------------------------------------------

def rule_r3(graph: Graph, bond_id: str) -> dict[str, Any] | None:
    energy = graph.best_chain(METRIC_ENERGY, bond_id, "PROJECT")
    emissions = graph.best_chain(METRIC_EMISSIONS, bond_id)
    if energy is None or emissions is None:
        return None
    energy_first, energy_last = energy[0], energy[-1]
    emissions_first, emissions_last = emissions[0], emissions[-1]

    # Energy must be unchanged; emissions must have changed.
    if not same_value(energy_first.get("valueRaw"), energy_last.get("valueRaw")):
        return None
    if same_value(emissions_first.get("valueRaw"), emissions_last.get("valueRaw")):
        return None

    start, end = (
        parse_num(emissions_first.get("valueRaw")),
        parse_num(emissions_last.get("valueRaw")),
    )
    if start is None or end is None or start == 0:
        return None
    delta = end - start
    if delta == 0:
        return None
    pct = quantize_pct(delta / start * Decimal(100))

    claim_ids = [
        energy_first["id"],
        energy_last["id"],
        emissions_first["id"],
        emissions_last["id"],
    ]
    reason = (
        f"Điện tiết kiệm ước tính giữ nguyên "
        f"{format_value(energy_first.get('valueRaw'))} {normalize_space(energy_first.get('unit'))}; "
        f"CO₂e tránh được ước tính "
        f"{format_decimal(start)} → {format_decimal(end)} {normalize_space(emissions_last.get('unit'))} "
        f"({format_signed(delta)}, {format_signed(pct)}%) "
        f"từ {emissions_first.get('eventDate')} đến {emissions_last.get('eventDate')}."
    )

    factor_claims = graph.best_chain(METRIC_EMISSION_FACTOR, bond_id)
    if factor_claims is not None:
        factor_first, factor_last = factor_claims[0], factor_claims[-1]
        claim_ids.extend([factor_first["id"], factor_last["id"]])
        # The factor sentence is only added when the factor claims carry
        # evidence; otherwise the generic missing-evidence rule downgrades R3.
        if graph.evidence_for(factor_first["id"]) and graph.evidence_for(factor_last["id"]):
            reason += (
                " Báo cáo đồng thời ghi hệ số phát thải CLP "
                f"{format_value(factor_first.get('valueRaw'))} → "
                f"{format_value(factor_last.get('valueRaw'))}."
            )

    reason += (
        " Các claim này chưa đủ khẳng định nguyên nhân duy nhất hay "
        "hiệu quả thực đo giảm."
    )
    return build_finding(
        graph,
        "R3",
        bond_id,
        claim_ids,
        "SUPPORTED",
        "NO",
        reason,
        "Không kết luận hiệu quả thực đo giảm; theo dõi khi có số đo thực tế "
        "hoặc giải trình của tổ chức phát hành.",
    )


# ---------------------------------------------------------------------------
# R4 - Missing latest-period new financing / refinancing ratio
# ---------------------------------------------------------------------------

def _is_financing_metric(metric_name: Any) -> bool:
    lowered = normalize_text(metric_name)
    return "new financing" in lowered or "refinancing" in lowered


def rule_r4(graph: Graph, bond_id: str) -> dict[str, Any] | None:
    candidates = [
        claim
        for claim in graph.claims.values()
        if claim.get("scope") == "BOND"
        and claim.get("bondId") == bond_id
        and claim.get("eventType") == EVENT_PROCEEDS_ALLOCATION
        and claim.get("eventDate")
    ]
    financing = [
        claim for claim in candidates if _is_financing_metric(claim.get("metricName"))
    ]
    non_financing = [
        claim for claim in candidates if not _is_financing_metric(claim.get("metricName"))
    ]
    if not financing or not non_financing:
        return None

    max_financing_date = max(str(c["eventDate"]) for c in financing)
    max_allocation_date = max(str(c["eventDate"]) for c in non_financing)
    if not max_financing_date < max_allocation_date:
        return None

    financing_claims = sorted(financing, key=graph.claim_sort_key)
    latest_allocation = sorted(
        (c for c in non_financing if str(c["eventDate"]) == max_allocation_date),
        key=graph.claim_sort_key,
    )
    claim_ids = [c["id"] for c in financing_claims] + [c["id"] for c in latest_allocation]

    values = ", ".join(format_value(c.get("valueRaw")) for c in financing_claims)
    reason = (
        "Trong gói claim hiện tại, tỷ lệ tài trợ mới/tái tài trợ được ghi tại "
        f"{max_financing_date} ({values}), còn claim phân bổ của {bond_id} "
        f"cập nhật đến {max_allocation_date}. Gói này không có claim xác nhận "
        f"tỷ lệ ở kỳ {max_allocation_date}; điều đó chưa chứng minh báo cáo gốc "
        "không có thông tin ấy."
    )
    return build_finding(
        graph,
        "R4",
        bond_id,
        claim_ids,
        "UNVERIFIED",
        "NEEDS_REVIEW",
        reason,
        "Giữ CHUA_DU/NEEDS_REVIEW; hỏi tổ chức phát hành tỷ lệ cuối kỳ hoặc "
        "bổ sung báo cáo có bảng tính lại.",
    )


# ---------------------------------------------------------------------------
# Entry points
# ---------------------------------------------------------------------------

RULES = (rule_r1, rule_r2, rule_r3, rule_r4)


def analyze(graph_data: dict[str, Any]) -> dict[str, Any]:
    """Run R1 -> R4 for every bond and return an AnalysisResult object."""
    graph = Graph(graph_data)
    findings: list[dict[str, Any]] = []
    for bond_id in graph.bond_ids():
        for rule in RULES:
            finding = rule(graph, bond_id)
            if finding is not None:
                findings.append(finding)
    return {
        "contractVersion": graph_data.get("contractVersion"),
        "requestId": graph_data.get("requestId"),
        "findings": findings,
    }


def load_graph(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise ValueError("Graph JSON phải là một object.")
    if data.get("schemaVersion") != GRAPH_SCHEMA:
        raise ValueError(
            f"Graph phải có schemaVersion = {GRAPH_SCHEMA!r}, "
            f"nhận được {data.get('schemaVersion')!r}."
        )
    if not isinstance(data.get("contractVersion"), str) or not data["contractVersion"]:
        raise ValueError("Graph thiếu contractVersion.")
    if not isinstance(data.get("requestId"), str) or not data["requestId"]:
        raise ValueError("Graph thiếu requestId.")
    if "nodes" in data and not isinstance(data["nodes"], list):
        raise ValueError("Graph.nodes phải là một array.")
    if "edges" in data and not isinstance(data["edges"], list):
        raise ValueError("Graph.edges phải là một array.")
    return data


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Chạy rule engine B3 (R1–R4) trên một graph sentinel-graph-v1."
    )
    parser.add_argument("--graph", required=True, help="Đường dẫn graph JSON (sentinel-graph-v1).")
    parser.add_argument("--out", required=True, help="Đường dẫn file kết quả AnalysisResult JSON.")
    args = parser.parse_args(argv)

    graph_path = Path(args.graph)
    out_path = Path(args.out)
    try:
        graph_data = load_graph(graph_path)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Lỗi đọc graph: {exc}", file=sys.stderr)
        return 1

    result = analyze(graph_data)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
