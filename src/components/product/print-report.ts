import type { Locale } from "./messages";
import { reportText } from "@/lib/product/report-locales";

let previousPrint: (() => void) | undefined;

// The browser supplies fonts for all three writing systems and the PDF destination.
// Never send a disclosure to a converter or interpret a quote as HTML.
export function printReport(markdown: string, locale: Locale, generatedAt?: string) {
  // Some embedded browsers cancel without dispatching afterprint.
  previousPrint?.();
  const paper = document.createElement("article");
  paper.lang = locale === "zh" ? "zh-HK" : locale;
  paper.setAttribute("data-verigreen-paper", "");
  const style = document.createElement("style");
  style.textContent = `
    @media screen { [data-verigreen-paper] {display:none} }
    @media print {
      @page {size:A4; margin:17mm 16mm; @bottom-right {content:counter(page) ' / ' counter(pages);font:9pt Arial}}
      html, body {background:white!important; color:#132e26!important; overflow:visible!important; height:auto!important}
      body > :not([data-verigreen-paper]) {display:none!important}
      [data-verigreen-paper] {display:block; font:10pt/1.42 Arial,sans-serif; overflow-wrap:anywhere; font-variant-numeric:tabular-nums}
      [data-verigreen-paper] header {border-bottom:2pt solid #165840; padding-bottom:5pt; color:#165840; font-weight:bold}
      [data-verigreen-paper] :is(h1,h2,h3,h4) {break-after:avoid; margin:13pt 0 5pt; font-weight:600; line-height:1.2; color:#165840}
      [data-verigreen-paper] h1 {font-size:19pt}
      [data-verigreen-paper] h2 {font-size:13pt}
      [data-verigreen-paper] :is(h3,h4) {font-size:11pt; border-top:1px solid #a1baaf; padding-top:6pt}
      [data-verigreen-paper] p {margin:3pt 0; white-space:pre-wrap; break-inside:avoid}
      [data-verigreen-paper] .instrument {padding:5pt 0; border-block:1px solid #a1baaf; color:#165840}
      [data-verigreen-paper] blockquote {margin:5pt 0 5pt 8pt; border-left:2pt solid #54937a; padding-left:6pt; white-space:pre-wrap}
    }`;
  const line = (tag: string, value: string) => {
    const node = document.createElement(tag);
    node.textContent = value;
    paper.append(node);
  };
  line("header", ["VeriGreen", generatedAt].filter(Boolean).join("   /   "));
  for (const row of markdown.split("\n")) {
    if (!row.trim()) continue;
    const heading = /^(#{1,4}) (.*)/.exec(row);
    if (row.startsWith(`${reportText[locale].instrument}: `)) {
      line("p", row.replace(/(`+)([^`]+?)\1/g, "$2"));
      paper.lastElementChild!.className = "instrument";
    } else if (heading) line(`h${heading[1].length}`, heading[2]);
    else if (row.startsWith("> ")) line("blockquote", row.slice(2));
    else line("p", row.replace(/^- /, "• "));
  }
  document.head.append(style);
  document.body.append(paper);
  function cleanup() {
    paper.remove(); style.remove();
    window.removeEventListener("afterprint", cleanup);
    previousPrint = undefined;
  }
  previousPrint = cleanup;
  window.addEventListener("afterprint", cleanup);
  try { window.print(); } catch (error) { cleanup(); throw error; }
}
