import { createHash } from "node:crypto";
import { copyFile, readFile } from "node:fs/promises";

const root = new URL("../../FinGraph_GreenBond_Data/", import.meta.url);
const output = new URL("../public/pilot/", import.meta.url);
const packUrl = new URL("05_Product_Bridge/workspace_dev.json", root);
const pack = JSON.parse(await readFile(packUrl, "utf8"));
if (pack.schemaVersion !== "green-bond-v2" || pack.documents.length !== 5 ||
    pack.claims.length !== 16 || pack.evidence.length !== 16 ||
    pack.documentBondLinks.length !== 4 || pack.reviews.length !== 0) {
  throw new Error("Unexpected counts or schema in the AAHK DEV pack.");
}

const additionalPdfs = [];
for (const doc of pack.documents) {
  if (!/^D00[1-5]_AAHK_[\w]+\.pdf$/.test(doc.filename) || doc.pdfPath !== `/pilot/${doc.filename}`) {
    throw new Error(`Unexpected pinned PDF path for ${doc.id}.`);
  }
  const destination = new URL(doc.filename, output);
  const isAdditional = doc.id === "D004" || doc.id === "D005";
  const source = isAdditional
    ? new URL(`01_Tai_lieu_chung/Day3_AAHK/${doc.filename}`, root)
    : destination;
  const sha256 = createHash("sha256").update(await readFile(source)).digest("hex");
  if (sha256 !== doc.sha256) throw new Error(`Pinned PDF hash mismatch for ${doc.id}.`);
  if (isAdditional) additionalPdfs.push([source, destination]);
}
for (const [source, destination] of additionalPdfs) await copyFile(source, destination);
await copyFile(packUrl, new URL("workspace.dev.json", output));
console.log("Published AAHK DEV pack: 5 PDFs, 16 claims, 16 evidence, 4 links, 0 reviews.");
