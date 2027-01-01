import { useId, useState, type FormEvent } from "react";
import { Button, Field, Input, Modal, Textarea, inputClass } from "../ui/product";
import {
  displayDay,
  displayInstant,
  type MonitorLocale,
  type MonitorText,
} from "../../lib/product/monitor-copy";
import { hkexSource, hkexText } from "../../lib/product/hkex-copy";
import { officialArticle } from "../../lib/product/hkex";
import {
  categories,
  confirmedEntry,
  entityKey,
  maxFileBytes,
  mergeRecords,
  parsePack,
  parseRecord,
  protectedResult,
  type Entry,
  type MonitorRecord,
  type NewsItem,
} from "../../lib/product/monitoring";

export type EditRequest = {
  kind: MonitorRecord["kind"];
  entry?: Entry;
  news?: NewsItem & { source: string; excerptTruncated?: boolean };
  hkexCompany?: string;
  entity?: string;
};

type Props = { t: MonitorText; close: () => void; entries: Entry[]; cutoff: string };

function ConfirmEntity({ t }: { t: MonitorText }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input className="size-5 shrink-0 accent-accent" type="checkbox" name="confirmed" required />
      {t("confirm")}
    </label>
  );
}

export function RecordEditor({
  t,
  locale,
  close,
  entries,
  cutoff,
  request,
  entities,
  save,
}: Props & {
  request: EditRequest;
  locale: MonitorLocale;
  entities: string[];
  save: (entry: Entry) => boolean;
}) {
  const { entry, kind, news } = request;
  const record = entry?.record;
  const loan = record?.kind === "sll" ? record : undefined;
  const disclosure = record?.kind === "esg" ? record : undefined;
  const event = record?.kind === "event" ? record : undefined;
  const locked = !!news || entry?.origin === "feed" || !!event?.provenance?.provider;
  const source = news ?? record;
  const company =
    request.hkexCompany ??
    (entry?.feedId?.startsWith("hkex-") || event?.provenance?.linkBasis === "decision"
      ? event?.entity
      : undefined);
  const [entity, setEntity] = useState(record?.entity ?? request.entity ?? "");
  const [result, setResult] = useState(!!loan?.actual);
  const [error, setError] = useState("");
  const list = useId();
  const optional = ` (${t("optional")})`;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (entry && protectedResult(entries, entry.id, cutoff)) return setError(t("editLater"));
    const data = new FormData(e.currentTarget);
    if (kind === "event" && !data.has("confirmed")) return setError(t("confirm"));
    if (
      company &&
      (!source ||
        !officialArticle(source.url, source.published) ||
        source.published > cutoff ||
        entityKey(entity) !== entityKey(company) ||
        !data.has("confirmed"))
    ) {
      return setError(hkexText(locale)("mismatch"));
    }
    const read = (name: string) => String(data.get(name) ?? "").trim();
    const numeric = (name: string) => (read(name) === "" ? NaN : Number(read(name)));
    const fields =
      kind === "sll"
        ? {
            facility: read("facility"),
            observation: read("observation"),
            unit: read("unit"),
            direction: read("direction"),
            target: numeric("target"),
            actual: result
              ? {
                  value: numeric("actual"),
                  published: read("reported"),
                  source: read("resultSource"),
                  url: read("resultUrl"),
                }
              : null,
          }
        : kind === "esg"
          ? { stockCode: read("stockCode"), period: read("period") }
          : { category: read("category"), occurred: read("occurred") || null };
    try {
      const next = parseRecord({
        kind,
        entity: company ?? entity,
        ...fields,
        title: locked ? source?.title : read("title"),
        source: locked ? source?.source : read("source"),
        url: locked ? source?.url : read("url"),
        published: locked ? source?.published : read("published"),
      });
      if (
        next.kind === "event" &&
        event?.provenance &&
        next.url === event.url &&
        next.published === event.published
      ) {
        next.provenance = event.provenance;
      }
      const others = entries.filter((item) => item.id !== entry?.id);
      const { added } = mergeRecords(others, [next], entry?.origin ?? (news ? "feed" : "manual"));
      if (!added.length) return setError(t("duplicate"));
      const item = { ...added[0], id: entry?.id ?? added[0].id, feedId: news?.id ?? entry?.feedId };
      if (!save(confirmedEntry(item, new Date().toISOString(), news, !!entry)))
        setError(t("writeError"));
    } catch (err) {
      setError(`${t("invalid")}: ${(err as Error).message}`);
    }
  }

  return (
    <Modal
      open
      onOpenChange={close}
      closeLabel={t("close")}
      title={`${t(entry ? "edit" : "add")} · ${t(kind)}`}
      description={t("required")}
    >
      <form
        data-monitor-editor={kind}
        className="space-y-4 text-sm wrap-anywhere scheme-dark"
        onSubmit={submit}
      >
        {locked && source && (
          <div className="rounded-md border border-line bg-bg p-3">
            <p className="whitespace-pre-line text-muted">
              {displayDay(source.published, locale)} ·{" "}
              {company ? hkexSource(source.source, locale) : source.source}
            </p>
            <a className="source-link" href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title}
            </a>
            <p className="text-xs text-muted">
              {t("retrievedAt")}:{" "}
              {displayInstant(news?.retrievedAt ?? event?.provenance?.retrievedAt, locale)}
            </p>
            {(news?.excerptTruncated || event?.provenance?.excerptTruncated) && (
              <p>{t("truncated")}</p>
            )}
            {company && <p className="mt-2 text-xs text-muted">{hkexText(locale)("caution")}</p>}
          </div>
        )}
        <Field
          label={t("entity")}
          hint={company ?? (entities.length ? t("entityHint") : undefined)}
        >
          <Input
            name="entity"
            list={list}
            required
            maxLength={350}
            value={entity}
            onChange={(e) => setEntity(e.target.value)}
          />
        </Field>
        <datalist id={list}>
          {(company ? [company] : entities).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {kind === "sll" && (
          <Field label={t("facility")}>
            <Input name="facility" required maxLength={350} defaultValue={loan?.facility} />
          </Field>
        )}
        {kind === "esg" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("stockCode")}>
              <Input
                name="stockCode"
                inputMode="numeric"
                pattern="[0-9]{1,5}"
                required
                maxLength={5}
                defaultValue={disclosure?.stockCode}
              />
            </Field>
            <Field label={t("period")}>
              <Input name="period" required maxLength={100} defaultValue={disclosure?.period} />
            </Field>
          </div>
        )}
        {!locked && (
          <Field label={t(kind === "sll" ? "kpi" : kind === "esg" ? "disclosure" : "headline")}>
            {kind === "sll" ? (
              <Input name="title" required maxLength={1200} defaultValue={record?.title} />
            ) : (
              <Textarea name="title" required maxLength={1200} defaultValue={record?.title} />
            )}
          </Field>
        )}
        {kind === "event" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("category")}>
              <select
                className={inputClass}
                name="category"
                defaultValue={event?.category ?? (company ? "discipline" : "notice")}
              >
                {categories.map((key) => (
                  <option key={key} value={key}>
                    {t(key)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("occurred") + optional}>
              <Input
                type="date"
                name="occurred"
                max={locked ? source?.published : undefined}
                defaultValue={event?.occurred ?? ""}
              />
            </Field>
          </div>
        )}
        {kind === "sll" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("direction")}>
              <select
                className={inputClass}
                name="direction"
                defaultValue={loan?.direction ?? "min"}
              >
                <option value="min">{t("min")}</option>
                <option value="max">{t("max")}</option>
              </select>
            </Field>
            <Field label={t("target")}>
              <Input name="target" required type="number" step="any" defaultValue={loan?.target} />
            </Field>
            <Field label={t("unit")}>
              <Input name="unit" required maxLength={80} defaultValue={loan?.unit} />
            </Field>
            <Field label={t("observation")}>
              <Input name="observation" required type="date" defaultValue={loan?.observation} />
            </Field>
          </div>
        )}
        {!locked && (
          <>
            <Field label={t("source")}>
              <Input name="source" required maxLength={350} defaultValue={record?.source} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("url") + (kind === "sll" ? optional : "")}>
                <Input
                  name="url"
                  required={kind !== "sll"}
                  type="url"
                  placeholder="https://"
                  maxLength={2048}
                  defaultValue={record?.url}
                />
              </Field>
              <Field label={t("published")}>
                <Input type="date" name="published" required defaultValue={record?.published} />
              </Field>
            </div>
          </>
        )}
        {kind === "sll" && (
          <>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                name="hasActual"
                checked={result}
                onChange={(e) => setResult(e.target.checked)}
                className="size-5 shrink-0 accent-accent"
              />
              {t("hasActual")}
            </label>
            {result && (
              <div className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2">
                <Field label={t("actual")}>
                  <Input
                    type="number"
                    step="any"
                    required
                    name="actual"
                    defaultValue={loan?.actual?.value}
                  />
                </Field>
                <Field label={t("reported")}>
                  <Input
                    type="date"
                    required
                    name="reported"
                    defaultValue={loan?.actual?.published}
                  />
                </Field>
                <Field label={t("resultSource")}>
                  <Input
                    required
                    name="resultSource"
                    maxLength={350}
                    defaultValue={loan?.actual?.source}
                  />
                </Field>
                <Field label={t("url") + optional}>
                  <Input
                    type="url"
                    name="resultUrl"
                    placeholder="https://"
                    maxLength={2048}
                    defaultValue={loan?.actual?.url}
                  />
                </Field>
              </div>
            )}
          </>
        )}
        {kind === "event" && <ConfirmEntity key={entity} t={t} />}
        {error && (
          <p role="alert" className="border-l-2 border-accent pl-3">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary">
          {t("save")}
        </Button>
      </form>
    </Modal>
  );
}

export function ImportRecords({
  t,
  locale,
  close,
  entries,
  cutoff,
  save,
}: Props & {
  locale: MonitorLocale;
  save: (entries: Entry[]) => boolean;
}) {
  const [preview, setPreview] = useState<ReturnType<typeof mergeRecords>>();
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function read(file?: File) {
    setError("");
    setPreview(undefined);
    if (!file) return;
    setReading(true);
    try {
      if (file.size > maxFileBytes) throw new Error("2 MB");
      setPreview(mergeRecords(entries, parsePack(await file.text()), "import"));
    } catch (err) {
      setError(`${t("invalid")}: ${err instanceof SyntaxError ? "JSON" : (err as Error).message}`);
    } finally {
      setReading(false);
    }
  }
  return (
    <Modal
      open
      onOpenChange={close}
      closeLabel={t("close")}
      title={t("importFile")}
      description={t("dataHint")}
    >
      <form
        data-monitor-import
        className="space-y-4 text-sm wrap-anywhere"
        onSubmit={(e) => {
          e.preventDefault();
          if (!preview?.added.length) return;
          if (
            preview.added.some(({ record }) => record.kind === "event") &&
            !new FormData(e.currentTarget).has("confirmed")
          )
            return setError(t("confirm"));
          try {
            const at = new Date().toISOString();
            if (!save(preview.added.map((item) => confirmedEntry(item, at))))
              setError(t("writeError"));
          } catch {
            setError(`${t("invalid")}: ${t("file")}`);
          }
        }}
      >
        <Field label={t("file")}>
          <Input
            type="file"
            accept="application/json,.json"
            disabled={reading}
            onChange={(e) => void read(e.target.files?.[0])}
          />
        </Field>
        {reading && <p role="status">{t("loading")}</p>}
        {preview && (
          <>
            <p role="status">
              {t("toAdd")}: {preview.added.length} · {t("duplicates")}: {preview.duplicates} ·{" "}
              {t("conflicts")}: {preview.conflicts}
            </p>
            <ul className="max-h-64 divide-y divide-line overflow-auto">
              {preview.added.map(({ id, record }) => (
                <li key={id} className="py-2">
                  <p className="font-medium">
                    {record.entity} · {t(record.kind)}
                  </p>
                  <p>{record.title}</p>
                  <p className="text-muted">
                    {displayDay(record.published, locale)}{" "}
                    {record.published > cutoff && `· ${t("hidden")}`}
                  </p>
                  {record.url && (
                    <a
                      className="source-link"
                      href={record.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {record.source} · {new URL(record.url).hostname}
                    </a>
                  )}
                  {record.kind === "event" && (
                    <p className="text-xs text-muted">
                      {t("retrievedAt")}: {displayInstant(record.provenance?.retrievedAt, locale)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {preview.added.some((item) => item.record.kind === "event") && <ConfirmEntity t={t} />}
            <Button type="submit" variant="primary" disabled={!preview.added.length}>
              {t("importFile")}
            </Button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
