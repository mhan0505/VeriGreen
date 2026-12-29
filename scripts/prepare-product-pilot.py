"""Publish the pinned DEV PDFs + page text; never reads annotations or adjudication."""
import csv
import hashlib
import json
import shutil
from pathlib import Path

import fitz

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "FinGraph_GreenBond_Data" / "01_Tai_lieu_chung" / "Day2_AAHK"
OUTPUT = ROOT / "public" / "pilot"


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    documents = []
    with (SOURCE / "source_manifest.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            source = SOURCE / row["filename"]
            digest = hashlib.sha256(source.read_bytes()).hexdigest()
            if digest != row["sha256"]:
                raise ValueError(f"Pinned hash mismatch: {source.name}")
            with fitz.open(source) as pdf:
                pages = [{"number": index + 1, "text": page.get_text()} for index, page in enumerate(pdf)]
            shutil.copyfile(source, OUTPUT / source.name)
            documents.append({
                "id": row["doc_id"], "issuerId": "I001", "title": row["title"], "type": row["doc_type"],
                "publisher": "Sustainalytics" if row["doc_id"] == "D002" else "Airport Authority Hong Kong",
                "sourceUrl": row["source_url"], "filename": row["filename"], "sha256": digest,
                "publicationDate": None, "publicationPrecision": "UNKNOWN", "reportingPeriod": "",
                "importedAt": row["prepared_on"] + "T00:00:00.000Z", "pages": pages,
                "pdfPath": "/pilot/" + source.name, "origin": "PINNED_PILOT",
            })
    workspace = {
        "schemaVersion": "green-bond-v2",
        "issuers": [{"id": "I001", "legalName": "Airport Authority"}],
        "bonds": [{"id": "B001", "issuerId": "I001", "name": "Green Bond 2023 · USD 1bn · 4.75% · due 2028",
                   "isin": "US00946AAG94 / USY000AKAF44", "identityStatus": "NEEDS_REVIEW",
                   "identityNote": "Report D003, PDF p.6 identifies the bond. Listing evidence and publication dates remain to be confirmed. DEV guided pilot; not temporal gold."}],
        "documents": documents, "documentBondLinks": [], "claims": [], "evidence": [], "reviews": [],
    }
    (OUTPUT / "workspace.json").write_text(json.dumps(workspace, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Prepared {len(documents)} pinned DEV documents, {sum(len(doc['pages']) for doc in documents)} pages. No claims or gold labels imported.")


if __name__ == "__main__":
    main()
