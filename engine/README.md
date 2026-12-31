# Engine mirror (VeriGreen graph runtime 1.2.2)

This folder mirrors the deterministic analysis service, graph rules and bridge
fixtures so the engine tests can be run from a fresh clone of this repository.

| Path | Contents |
| --- | --- |
| `05_Product_Bridge/` | Generated DEV analysis requests (`analysis_request_dev*.json`), workspace, bridge CSVs and the bridge builder. The large web-evidence PDFs/HTML files are kept in the team workspace only. |
| `06_Graph/minhanh/` | `build_graph.py` (`sentinel-graph-v1`), graph fixtures and 11 tests. |
| `06_Graph/baohan/` | `run_rules.py` (domain rules R1-R4) and 6 tests. |
| `07_Analysis_Service/` | `engine_core.py`, `generic_rules.py` (G1-G9), FastAPI entrypoint `analysis_api.py`, service tests, numeric-rule tests and evaluation. |
| `07_Analysis_Service/evaluation/` | 41-case hand-built evaluation suite (41/41; not a real-world accuracy claim) and the separate single-report MTR benchmark outputs (9/9 checks on one issuer report). |

## Run the tests

From the repository root, use Python 3.13 with FastAPI, httpx and uvicorn installed:

```powershell
python -m pip install fastapi httpx uvicorn
cd engine/06_Graph/minhanh; python test_build_graph.py
cd ../baohan; python test_run_rules.py
cd ../../07_Analysis_Service
python test_service.py
python test_numeric_rules.py
python evaluation/run_evaluation.py
```

`test_service.py` and the hand-built evaluation exercise the FastAPI routes
through `TestClient`. The underlying graph and rule logic uses the Python
standard library. The hosted function bundle
and its deployment secrets are maintained in the team workspace; nothing
secret is stored in this mirror.

## Optional live benchmark

`evaluation/run_real_benchmark.py` runs nine checks on the MTR Sustainable
Finance Report 2024, including quote matching, unit conversion and the period delta. The PDF is not redistributed here;
the committed `real_benchmark_report.{json,md}` record the last run in the
full team workspace. To rerun it there, use the path expected by the script:
`FinGraph_GreenBond_Data/02_Ban_nop_MinhAnh/greenbond/GreenBond_MinhAnh/C02_MTR/MTR_Sustainable_Finance_Rpt_2024.pdf`.

## Contract and boundaries

- Input: `sentinel-analysis-v1` request with a replay-filtered workspace.
- Output: deterministic findings with rule ID, machine status, alert decision,
  reason, next action and evidence links.
- Rules never make a human verification or compliance decision; a human review
  is recorded separately in the product.
- Pinned replay request IDs (`run-dev-replay-*`) skip the generic layer so the
  approved fixtures stay byte-identical. Live user workspaces run both layers.
- Current engine version: `verigreen-graph 1.2.2` (G1-G9, R1-R4).
