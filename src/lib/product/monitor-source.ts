/** Shared by the source services, client validators and local record reader. */
export function validDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function validInstant(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    ) &&
    validDay(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value))
  );
}

export function hkmaId(url: string) {
  const slug =
    /^https:\/\/www\.hkma\.gov\.hk\/eng\/news-and-media\/press-releases\/\d{4}\/\d{2}\/([a-zA-Z0-9-]+)\/?$/.exec(
      url,
    )?.[1];
  return slug ? `hkma-${slug}` : null;
}

export function hkexId(url: string, published: string) {
  const match =
    /^https:\/\/www\.hkex\.com\.hk\/News\/Regulatory-Announcements\/(20\d\d)\/((\d{6})\d{0,2}news)\?sc_lang=en$/.exec(
      url,
    );
  return match &&
    validDay(published) &&
    match[1] === published.slice(0, 4) &&
    match[3] === published.slice(2).replaceAll("-", "")
    ? `hkex-${match[2]}`
    : null;
}

export function headlineCompany(title: string) {
  return title.match(
    /(?:\bagainst|^The Listing Committee censures)\s+(.+?)\s+\((?:Delisted, Previous )?Stock Code:/i,
  )?.[1];
}
