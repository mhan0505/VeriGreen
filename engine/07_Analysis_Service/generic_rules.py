# -*- coding: utf-8 -*-
#!/usr/bin/env python3
"""Generic rule layer G1-G9 for the VeriGreen graph engine.

Runs for EVERY workspace (user-imported bonds included), unlike the AAHK-tuned
domain rules R1-R4 in ../06_Graph/baohan/run_rules.py. Rules select claims by
structure (graph edges + claim fields) only: no claim, bond, metric or document
ID is hardcoded.

Contract: graph (sentinel-graph-v1) -> findings appended to the
sentinel-analysis-v1 AnalysisResult produced by the domain rules.

Statuses are limited to SUPPORTED / CONTRADICTED / UNVERIFIED / OUTDATED and
alert decisions to YES / NO / NEEDS_REVIEW, exactly as the client's
validateAnalysisResult requires. Reasons use fixed Vietnamese templates whose
variable parts (metric names, IDs, dates, values, units) are quoted verbatim
from the claims; the presentation layer localises the fixed skeleton.

Rule summary
------------
G1  unit-change        consecutive chain claims change the reported unit.
G2  scope-change       one metric/bond appears under several scope levels.
G3  basis-change       consecutive chain claims change the basis
                       (estimate vs reported actual etc.).
G4  missing-evidence   claims without any linked evidence record.
G5  unknown-pub-date   source document has no publication date, so its claims
                       are excluded from historical replay.
G6  period-contradict  two claims of the same metric/bond/scope/reporting
                       period report different values -> CONTRADICTED / YES.
                       Groups with mixed bases (commitment vs reported actual)
                       are left to G8 instead.
G7  quote-verification evidence quote is not found in the page text carried in
                       the request (server-side re-check; mirrors the client's
                       validateWorkspace, so it only fires for payloads that
                       bypass client validation) -> UNVERIFIED / NEEDS_REVIEW.
G8  commitment-gap     a COMMITMENT claim and a REPORTED_ACTUAL claim for the
                       same metric/bond/scope/period exist and the reported
                       value is below the commitment -> UNVERIFIED /
                       NEEDS_REVIEW. This flags the commitment-vs-action gap
                       for human review; it never infers intent.
"""

from __future__ import annotations

import re
import unicodedata
from decimal import Decimal, InvalidOperation
from typing import Any

from build_graph import metric_group_key
from run_rules import Graph

# Deterministic templates. The presentation layer (messages.ts) matches these
# fixed skeletons; every {...} slot is filled with verbatim claim metadata.
G1_REASON = (
    'Đơn vị đo của metric "{metric}" (bond {bond}) đổi từ "{unit_a}" sang '
    '"{unit_b}" giữa {date_a} và {date_b}. Cần rà soát trước khi so sánh số liệu.'
)
G1_NEXT = "Chuẩn hoá đơn vị hoặc ghi nhận chuyển đổi trước khi so sánh."

G2_REASON = (
    'Metric "{metric}" của bond {bond} xuất hiện ở nhiều phạm vi: {scopes}. '
    "So sánh theo thời gian có thể nối sai phạm vi."
)
G2_NEXT = "Xác nhận phạm vi đúng của từng claim rồi mới nối chuỗi thời gian."

G3_REASON = (
    'Cơ sở số liệu của metric "{metric}" (bond {bond}) đổi từ {basis_a} sang '
    "{basis_b} giữa {date_a} và {date_b}. Số ước tính và số thực đo không so "
    "sánh trực tiếp."
)
G3_NEXT = "So sánh riêng số ước tính và số thực đo; không trộn basis."

G4_REASON = (
    "Các claim sau của bond {bond} chưa có bản ghi bằng chứng: {claims}."
)
G4_NEXT = (
    "Bổ sung evidence trích trang PDF cho từng claim rồi chạy lại phân tích."
)

G5_REASON = (
    "Tài liệu nguồn của các claim {claims} (bond {bond}) chưa xác định ngày "
    "công bố nên bị loại khỏi phát lại lịch sử."
)
G5_NEXT = "Xác minh ngày công bố từ nguồn gốc rồi cập nhật tài liệu."

G6_REASON = (
    'Hai claim cùng kỳ {period} của metric "{metric}" (bond {bond}) ghi giá '
    "trị khác nhau: {value_a} (tại {date_a}) và {value_b} (tại {date_b})."
)
G6_NEXT = (
    "Rà báo cáo gốc để xác định giá trị đúng; giữ NEEDS_REVIEW đến khi xử lý."
)

G7_REASON = (
    "Trích dẫn bằng chứng của các cặp claim ← evidence sau (bond {bond}) "
    "không tìm thấy trong văn bản của trang đã trích: {pairs}. Trích dẫn có "
    "thể bị lỗi trích xuất hoặc đã bị thay đổi sau khi chụp."
)
G7_NEXT = (
    "Mở lại PDF tại trang đã trích, chụp lại đúng đoạn văn gốc rồi chạy lại "
    "phân tích."
)

G8_REASON = (
    'Cam kết "{metric}" (bond {bond}, kỳ {period}) là {commitment} nhưng số '
    "báo cáo thực tế cùng kỳ chỉ là {reported}. Khoảng cách cam kết – thực tế "
    "cần người thẩm định."
)
G8_NEXT = (
    "Soát cam kết trong framework và số thực tế trong báo cáo; ghi nhận lý do "
    "chênh lệch hoặc nâng mức cảnh báo."
)

G9_REASON = (
    'Metric "{metric}" (bond {bond}) thay đổi từ {value_a} ({date_a}) sang '
    "{value_b} ({date_b}): {delta} ({pct}%). Đây là thông tin thay đổi theo kỳ, "
    "không phải mâu thuẫn."
)
G9_NEXT = (
    "Ghi nhận thay đổi theo kỳ khi viết báo cáo; không đổi finding này thành "
    "cảnh báo mâu thuẫn."
)


def _parse_num(value: Any) -> Decimal | None:
    if value is None:
        return None
    text = str(value).strip().replace(" ", "")
    if len(text) > 160 or not re.fullmatch(r"[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d{1,2})?", text):
        return None
    try:
        number = Decimal(text.replace(",", ""))
        return number if number.is_finite() and abs(number.adjusted()) < 100 else None
    except (InvalidOperation, ValueError):
        return None


def _fmt(value: Any) -> str:
    number = _parse_num(value)
    if number is None:
        return " ".join(str(value if value is not None else "").split())
    if number == number.to_integral_value():
        return f"{int(number):,}"
    return format(number.normalize(), "f")


def _text(value: Any) -> str:
    return " ".join(str(value if value is not None else "").split())


def _quantity(claim: dict[str, Any]) -> tuple[str, Decimal, Decimal] | None:
    """Comparable dimension, base-unit value and half the displayed precision.

    Only explicit, supported units are converted. Currency conversion is never
    inferred. Unknown or missing units cannot establish a numeric contradiction.
    Base-unit integers are exact; decimal places and scaled units retain their
    stated rounding precision. Raw claims and evidence remain unchanged.
    """
    number = _parse_num(claim.get("valueRaw"))
    if number is None:
        return None
    unit = unicodedata.normalize("NFKC", _text(claim.get("unit"))).lower()
    unit = re.sub(r"\s+", " ", unit).strip()
    unit = unit.replace("hk$", "hkd").replace("us$", "usd")
    scale = Decimal(1)
    scale_match = re.search(r"\b(thousand|million|billion|trillion)\b", unit)
    if scale_match:
        scale = Decimal(10) ** {"thousand": 3, "million": 6, "billion": 9, "trillion": 12}[scale_match[1]]
        unit = (unit[:scale_match.start()] + unit[scale_match.end():]).strip()
    factors = {
        "hkd": ("HKD", Decimal(1)), "usd": ("USD", Decimal(1)),
        "eur": ("EUR", Decimal(1)), "gbp": ("GBP", Decimal(1)),
        "cny": ("CNY", Decimal(1)), "rmb": ("CNY", Decimal(1)),
        "kgco2e": ("CO2e mass", Decimal(1)),
        "tco2e": ("CO2e mass", Decimal(1000)),
        "tonnes co2e": ("CO2e mass", Decimal(1000)),
        "kg": ("mass", Decimal(1)), "tonnes": ("mass", Decimal(1000)),
        "kwh": ("energy", Decimal(1)), "mwh": ("energy", Decimal(1000)),
        "gwh": ("energy", Decimal(1000000)),
        "%": ("percent", Decimal(1)), "percent": ("percent", Decimal(1)),
    }
    # Keep annualised metrics separate from absolute quantities.
    annual = unit.endswith("/year")
    if annual:
        unit = unit[:-5].strip()
    conversion = factors.get(unit)
    if conversion is None:
        return None
    dimension, factor = conversion
    scale *= factor
    exponent = number.as_tuple().exponent
    precision = Decimal(0)
    if exponent < 0 or scale > 1:
        precision = (Decimal(10) ** exponent) * scale / 2
    return dimension + ("/year" if annual else ""), number * scale, precision


def _scale_of(unit: Any) -> Decimal:
    text = unicodedata.normalize("NFKC", _text(unit)).lower()
    match = re.search(r"\b(thousand|million|billion|trillion)\b", text)
    if not match:
        return Decimal(1)
    return Decimal(10) ** {
        "thousand": 3,
        "million": 6,
        "billion": 9,
        "trillion": 12,
    }[match[1]]


def _different_quantities(left: dict[str, Any], right: dict[str, Any]) -> bool:
    a, b = _quantity(left), _quantity(right)
    if a is None or b is None or a[0] != b[0]:
        return False
    difference = abs(a[1] - b[1])
    return difference > max(a[2], b[2])


def _finding(
    rule: str,
    bond_id: str,
    suffix: int | None,
    claim_ids: list[str],
    evidence_ids: list[str],
    status: str,
    alert: str,
    reason: str,
    next_action: str,
) -> dict[str, Any]:
    claim_ids = list(dict.fromkeys(claim_ids))
    evidence_ids = list(dict.fromkeys(evidence_ids))
    finding_id = f"F-{rule}-{bond_id}" if suffix is None else f"F-{rule}-{bond_id}-{suffix}"
    return {
        "id": finding_id,
        "rule": rule,
        "claimIds": claim_ids,
        "evidenceIds": evidence_ids,
        "status": status,
        "alertDecision": alert,
        "reason": reason,
        "nextAction": next_action,
    }


def _chain_edges(graph: Any) -> list[dict[str, Any]]:
    """SAME_METRIC_NEXT edges ordered deterministically."""
    return sorted(
        graph._next_edges,
        key=lambda edge: (str(edge.get("from")), str(edge.get("to"))),
    )


def rule_g1_unit_change(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    for edge in _chain_edges(graph):
        earlier = graph.claims.get(edge.get("from"))
        later = graph.claims.get(edge.get("to"))
        if earlier is None or later is None:
            continue
        if earlier.get("bondId") != bond_id:
            continue
        unit_a, unit_b = _text(earlier.get("unit")), _text(later.get("unit"))
        if not unit_a or not unit_b or unit_a == unit_b:
            continue
        counter["G1"] = counter.get("G1", 0) + 1
        findings.append(
            _finding(
                "G1",
                bond_id,
                counter["G1"],
                [earlier["id"], later["id"]],
                graph.evidence_for(earlier["id"]) + graph.evidence_for(later["id"]),
                "UNVERIFIED",
                "NEEDS_REVIEW",
                G1_REASON.format(
                    metric=_text(earlier.get("metricName")),
                    bond=bond_id,
                    unit_a=unit_a,
                    unit_b=unit_b,
                    date_a=earlier.get("eventDate"),
                    date_b=later.get("eventDate"),
                ),
                G1_NEXT,
            )
        )
    return findings


def rule_g2_scope_change(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    groups: dict[tuple[Any, Any], list[dict[str, Any]]] = {}
    for claim in graph.claims.values():
        if claim.get("bondId") != bond_id:
            continue
        scope = claim.get("scope")
        if scope is None:
            continue
        key = (metric_group_key(claim.get("metricName")), claim.get("eventType"))
        groups.setdefault(key, []).append(claim)

    findings: list[dict[str, Any]] = []
    for (_mkey, _event_type), claims in sorted(
        groups.items(), key=lambda item: str(item[0][0])
    ):
        scopes = sorted({str(c.get("scope")) for c in claims})
        if len(scopes) < 2:
            continue
        ordered = sorted(claims, key=graph.claim_sort_key)
        display_metric = _text(ordered[0].get("metricName"))
        counter["G2"] = counter.get("G2", 0) + 1
        findings.append(
            _finding(
                "G2",
                bond_id,
                counter["G2"],
                [c["id"] for c in ordered],
                [ev for c in ordered for ev in graph.evidence_for(c["id"])],
                "UNVERIFIED",
                "NEEDS_REVIEW",
                G2_REASON.format(
                    metric=display_metric,
                    bond=bond_id,
                    scopes=", ".join(scopes),
                ),
                G2_NEXT,
            )
        )
    return findings


def rule_g3_basis_change(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    for edge in _chain_edges(graph):
        earlier = graph.claims.get(edge.get("from"))
        later = graph.claims.get(edge.get("to"))
        if earlier is None or later is None:
            continue
        if earlier.get("bondId") != bond_id:
            continue
        basis_a, basis_b = earlier.get("basis"), later.get("basis")
        if not basis_a or not basis_b or basis_a == basis_b:
            continue
        counter["G3"] = counter.get("G3", 0) + 1
        findings.append(
            _finding(
                "G3",
                bond_id,
                counter["G3"],
                [earlier["id"], later["id"]],
                graph.evidence_for(earlier["id"]) + graph.evidence_for(later["id"]),
                "SUPPORTED",
                "NO",
                G3_REASON.format(
                    metric=_text(earlier.get("metricName")),
                    bond=bond_id,
                    basis_a=_text(basis_a),
                    basis_b=_text(basis_b),
                    date_a=earlier.get("eventDate"),
                    date_b=later.get("eventDate"),
                ),
                G3_NEXT,
            )
        )
    return findings


def rule_g4_missing_evidence(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    missing = sorted(
        (
            claim
            for claim in graph.claims.values()
            if claim.get("bondId") == bond_id and not graph.evidence_for(claim["id"])
        ),
        key=graph.claim_sort_key,
    )
    if not missing:
        return []
    counter["G4"] = counter.get("G4", 0) + 1
    return [
        _finding(
            "G4",
            bond_id,
            counter["G4"],
            [c["id"] for c in missing],
            [],
            "UNVERIFIED",
            "NEEDS_REVIEW",
            G4_REASON.format(
                bond=bond_id,
                claims=", ".join(c["id"] for c in missing),
            ),
            G4_NEXT,
        )
    ]


def rule_g5_unknown_pub_date(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    """Flag claims whose source document carries no publication date.

    The graph builder stores publicationDate on Document nodes; a null value
    means the workspace could not verify the date, so replay excludes the doc.
    """
    undated = {
        node["id"]
        for node in graph.nodes
        if node.get("type") == "Document" and not node.get("publicationDate")
    }
    if not undated:
        return []
    affected = sorted(
        (
            claim
            for claim in graph.claims.values()
            if claim.get("bondId") == bond_id and claim.get("documentId") in undated
        ),
        key=graph.claim_sort_key,
    )
    if not affected:
        return []
    counter["G5"] = counter.get("G5", 0) + 1
    return [
        _finding(
            "G5",
            bond_id,
            counter["G5"],
            [c["id"] for c in affected],
            [ev for c in affected for ev in graph.evidence_for(c["id"])],
            # A missing publication date is insufficient information, not a
            # supportable finding: keep it in the human review queue and never
            # present it as an affirmative machine SUPPORTED result.
            "UNVERIFIED",
            "NEEDS_REVIEW",
            G5_REASON.format(
                claims=", ".join(c["id"] for c in affected),
                bond=bond_id,
            ),
            G5_NEXT,
        )
    ]


def rule_g6_period_contradiction(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    groups: dict[tuple[Any, Any, Any, Any], list[dict[str, Any]]] = {}
    for claim in graph.claims.values():
        if claim.get("bondId") != bond_id:
            continue
        period = claim.get("reportingPeriod")
        if not period:
            continue
        key = (
            metric_group_key(claim.get("metricName")),
            claim.get("scope"),
            claim.get("eventType"),
            period,
            claim.get("basis"),
            _text(claim.get("scopeDescription")).casefold(),
        )
        groups.setdefault(key, []).append(claim)

    findings: list[dict[str, Any]] = []
    for (_mkey, scope, _event_type, period, _basis, _scope_description), claims in sorted(
        groups.items(), key=lambda item: (str(item[0][0]), str(item[0][3]))
    ):
        ordered = sorted(claims, key=graph.claim_sort_key)
        conflict = next(
            ((left, right) for index, left in enumerate(ordered)
             for right in ordered[index + 1:] if _different_quantities(left, right)),
            None,
        )
        if conflict is None:
            continue
        first, second = conflict
        counter["G6"] = counter.get("G6", 0) + 1
        findings.append(
            _finding(
                "G6",
                bond_id,
                counter["G6"],
                [c["id"] for c in ordered],
                [ev for c in ordered for ev in graph.evidence_for(c["id"])],
                "CONTRADICTED",
                "YES",
                G6_REASON.format(
                    period=_text(period),
                    metric=_text(first.get("metricName")),
                    bond=bond_id,
                    value_a=f'{_fmt(first.get("valueRaw"))} {_text(first.get("unit"))}',
                    date_a=first.get("eventDate"),
                    value_b=f'{_fmt(second.get("valueRaw"))} {_text(second.get("unit"))}',
                    date_b=second.get("eventDate"),
                ),
                G6_NEXT,
            )
        )
    return findings


def _normalize_quote(text: Any) -> str:
    """Mirror the client's normalizeQuote (workspace.ts): NFKC + collapse + trim."""
    normalized = unicodedata.normalize("NFKC", str(text if text is not None else ""))
    return re.sub(r"\s+", " ", normalized).strip()


def quote_verification(graph: Any) -> dict[str, Any]:
    """Server-side re-check of every evidence quote against its page text.

    Evidence nodes carry the cited page's extracted text (build_graph copies it
    from the request workspace). This mirrors the client's validateWorkspace
    check, so a mismatch means the payload bypassed client validation or the
    quote/page text changed after capture. Evidence without page text cannot be
    checked and is reported as unverifiable, never as a mismatch.
    """
    if isinstance(graph, dict):
        graph = Graph(graph)
    checked = mismatched = unverifiable = 0
    mismatched_ids: list[str] = []
    for evidence in graph.evidence.values():
        page_text = evidence.get("pageText")
        if not isinstance(page_text, str) or not page_text:
            unverifiable += 1
            continue
        checked += 1
        quote = _normalize_quote(evidence.get("quote"))
        if quote and quote not in _normalize_quote(page_text):
            mismatched += 1
            mismatched_ids.append(evidence["id"])
    return {
        "checked": checked,
        "mismatched": mismatched,
        "unverifiable": unverifiable,
        "mismatchedIds": mismatched_ids,
    }


def rule_g7_quote_verification(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    """Flag claims whose evidence quote is absent from the cited page text."""
    check = quote_verification(graph)
    bad_ids = set(check["mismatchedIds"])
    if not bad_ids:
        return []
    pairs: list[str] = []
    claim_ids: list[str] = []
    evidence_ids: list[str] = []
    for claim in sorted(
        (
            claim
            for claim in graph.claims.values()
            if claim.get("bondId") == bond_id
        ),
        key=graph.claim_sort_key,
    ):
        for evidence_id in graph.evidence_for(claim["id"]):
            if evidence_id not in bad_ids:
                continue
            evidence = graph.evidence.get(evidence_id, {})
            pairs.append(
                f"{claim['id']} ← {evidence_id} (trang {evidence.get('page')})"
            )
            claim_ids.append(claim["id"])
            evidence_ids.append(evidence_id)
    if not pairs:
        return []
    counter["G7"] = counter.get("G7", 0) + 1
    return [
        _finding(
            "G7",
            bond_id,
            counter["G7"],
            claim_ids,
            evidence_ids,
            "UNVERIFIED",
            "NEEDS_REVIEW",
            G7_REASON.format(
                pairs=", ".join(pairs),
                bond=bond_id,
            ),
            G7_NEXT,
        )
    ]


def rule_g8_commitment_gap(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    """Flag a reported actual that falls below a same-period commitment.

    Structural only: the rule never infers intent. It compares numeric
    COMMITMENT and REPORTED_ACTUAL claims that share the normalised metric
    key, bond, scope and reporting period; the finding stays NEEDS_REVIEW so a
    human decides whether the gap is a real shortfall.
    """
    groups: dict[tuple[Any, Any, Any, Any], list[dict[str, Any]]] = {}
    for claim in graph.claims.values():
        if claim.get("bondId") != bond_id:
            continue
        period = claim.get("reportingPeriod")
        basis = claim.get("basis")
        if not period or basis not in ("COMMITMENT", "REPORTED_ACTUAL"):
            continue
        if _parse_num(claim.get("valueRaw")) is None:
            continue
        key = (
            metric_group_key(claim.get("metricName")),
            claim.get("scope"),
            claim.get("eventType"),
            period,
        )
        groups.setdefault(key, []).append(claim)

    findings: list[dict[str, Any]] = []
    for (_mkey, _scope, _event_type, period), claims in sorted(
        groups.items(), key=lambda item: (str(item[0][0]), str(item[0][3]))
    ):
        commitments = sorted(
            (c for c in claims if c.get("basis") == "COMMITMENT"),
            key=graph.claim_sort_key,
        )
        reported = sorted(
            (c for c in claims if c.get("basis") == "REPORTED_ACTUAL"),
            key=graph.claim_sort_key,
        )
        if not commitments or not reported:
            continue
        gap = next(
            ((target, actual) for target in commitments for actual in reported
             if _text(target.get("scopeDescription")).casefold() == _text(actual.get("scopeDescription")).casefold()
             and _different_quantities(target, actual)
             and _quantity(target)[1] > _quantity(actual)[1]),
            None,
        )
        if gap is None:
            continue
        commitment, actual = gap
        counter["G8"] = counter.get("G8", 0) + 1
        findings.append(
            _finding(
                "G8",
                bond_id,
                counter["G8"],
                [commitment["id"], actual["id"]],
                graph.evidence_for(commitment["id"])
                + graph.evidence_for(actual["id"]),
                "UNVERIFIED",
                "NEEDS_REVIEW",
                G8_REASON.format(
                    metric=_text(commitment.get("metricName")),
                    bond=bond_id,
                    period=_text(period),
                    commitment=f'{_fmt(commitment.get("valueRaw"))} {_text(commitment.get("unit"))}',
                    reported=f'{_fmt(actual.get("valueRaw"))} {_text(actual.get("unit"))}',
                ),
                G8_NEXT,
            )
        )
    return findings


def _is_emissions_metric(metric_name: Any) -> bool:
    """True for climate metrics (emissions / GHG / intensity), not money.

    G9 reports a period-over-period *environmental* change. Applying it to
    monetary totals would flag routine currency-unit conversions and
    restatements as "changes", so money metrics are excluded.
    """
    text = unicodedata.normalize("NFKC", _text(metric_name)).lower()
    if any(word in text for word in ("proceeds", "allocation", "amount", "revenue", "budget")):
        return False
    return any(
        token in text
        for token in ("emission", "ghg", "co2", "carbon", "kwh", "energy", "intensity", "phát thải")
    )


def rule_g9_period_change(graph: Any, bond_id: str, counter: dict[str, int]) -> list[dict[str, Any]]:
    """Informational change across consecutive periods of the same metric.

    Compares the first and last claim of a chain that shares metric, scope,
    basis and unit dimension across different reporting periods. Emits a
    SUPPORTED / NO (informational) finding only when the change is larger than
    the combined rounding precision; it is never a contradiction.
    """
    by_metric: dict[tuple[Any, Any, Any], list[dict[str, Any]]] = {}
    for claim in graph.claims.values():
        if claim.get("bondId") != bond_id:
            continue
        if not claim.get("reportingPeriod"):
            continue
        if not _is_emissions_metric(claim.get("metricName")):
            continue
        quantity = _quantity(claim)
        if quantity is None:
            continue
        key = (metric_group_key(claim.get("metricName")), claim.get("scope"), claim.get("basis"))
        by_metric.setdefault(key, []).append(claim)

    findings: list[dict[str, Any]] = []
    for (_mkey, _scope, _basis), claims in sorted(by_metric.items(), key=lambda item: str(item[0][0])):
        # Order by reporting period, then event date, then claim id so the
        # first/last pair is the earliest/latest period for this series.
        ordered = sorted(
            claims,
            key=lambda claim: (
                _text(claim.get("reportingPeriod")),
                str(claim.get("eventDate") or ""),
                graph.claim_sort_key(claim),
            ),
        )
        earliest, latest = ordered[0], ordered[-1]
        if earliest["id"] == latest["id"]:
            continue
        if _text(earliest.get("reportingPeriod")) == _text(latest.get("reportingPeriod")):
            continue
        a, b = _quantity(earliest), _quantity(latest)
        if a is None or b is None or a[0] != b[0]:
            continue
        difference = b[1] - a[1]
        if abs(difference) <= max(a[2], b[2]):
            continue
        if a[1] == 0:
            continue
        percent = (difference / a[1]) * Decimal(100)
        scale_a = _scale_of(earliest.get("unit"))
        scale_b = _scale_of(latest.get("unit"))
        delta_a = difference / scale_a
        delta_b = difference / scale_b
        delta_text = f"{_signed(delta_a)} {_text(earliest.get('unit'))}"
        if scale_a != scale_b or _text(earliest.get("unit")) != _text(latest.get("unit")):
            delta_text = f"{_signed(delta_a)} {_text(earliest.get('unit'))} / {_signed(delta_b)} {_text(latest.get('unit'))}"
        pct_text = f"{percent:+.2f}"
        counter["G9"] = counter.get("G9", 0) + 1
        findings.append(
            _finding(
                "G9",
                bond_id,
                counter["G9"],
                [earliest["id"], latest["id"]],
                graph.evidence_for(earliest["id"]) + graph.evidence_for(latest["id"]),
                "SUPPORTED",
                "NO",
                G9_REASON.format(
                    metric=_text(earliest.get("metricName")),
                    bond=bond_id,
                    value_a=f'{_fmt(earliest.get("valueRaw"))} {_text(earliest.get("unit"))}',
                    date_a=_text(earliest.get("reportingPeriod") or earliest.get("eventDate") or ""),
                    value_b=f'{_fmt(latest.get("valueRaw"))} {_text(latest.get("unit"))}',
                    date_b=_text(latest.get("reportingPeriod") or latest.get("eventDate") or ""),
                    delta=delta_text,
                    pct=pct_text,
                ),
                G9_NEXT,
            )
        )
    return findings


def _signed(value: Decimal) -> str:
    """Format a Decimal with an explicit sign and no trailing zeros."""
    normalized = value.normalize()
    text = format(normalized, "f")
    if normalized >= 0:
        return f"+{text}"
    return text


GENERIC_RULES = (
    rule_g1_unit_change,
    rule_g2_scope_change,
    rule_g3_basis_change,
    rule_g4_missing_evidence,
    rule_g5_unknown_pub_date,
    rule_g6_period_contradiction,
    rule_g7_quote_verification,
    rule_g8_commitment_gap,
    rule_g9_period_change,
)


def run_generic_rules(graph_data: dict[str, Any]) -> list[dict[str, Any]]:
    """Run G1-G9 for every bond and return findings in deterministic order."""
    graph = Graph(graph_data) if not isinstance(graph_data, Graph) else graph_data
    counter: dict[str, int] = {}
    findings: list[dict[str, Any]] = []
    for bond_id in graph.bond_ids():
        for rule in GENERIC_RULES:
            findings.extend(rule(graph, bond_id, counter))
    return findings
