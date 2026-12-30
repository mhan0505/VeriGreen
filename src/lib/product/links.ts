/**
 * One place for the "open the cited PDF page" link used by both the top
 * metadata link and the reader toolbar link, so they always stay in sync.
 */
export function pdfReaderHref(pdfUrl: string, page: number): string {
  const target = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  return `${pdfUrl}#page=${target}`;
}
