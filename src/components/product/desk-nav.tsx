import { sections, destinations, groups, type View } from './desk-location';
import { translate, type Locale } from './messages';

// Workspace and its instrument picker precede these groups. Keep native links
// for opening a clean section in a new tab, without serializing private state.
export function DeskNav({view, locale, open}: {view:View;locale:Locale;open:(key:View)=>void}) {
  const t = (key:string) => translate(locale,key);
  return <nav aria-label={t('Workspace sections')} className="mt-3 text-sm">
    {groups.slice(1).map(([label,items]) => {
      const links = items.map(key => <a key={key} data-destination={sections[key]} data-settings-data={key==='data' || undefined}
        href={`?section=${sections[key]}`} aria-current={view===key?'page':undefined}
        onClick={event => {
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button!==0) return;
          event.preventDefault(); open(key);
        }} className="flex min-h-11 items-center rounded-lg px-3 py-2 font-medium text-muted hover:bg-surface-2 hover:text-fg aria-[current=page]:bg-surface-2 aria-[current=page]:font-semibold aria-[current=page]:text-accent">
        {t(destinations[key])}
      </a>);
      return label==='Evidence' || label==='Monitoring'
        ? <details key={label} open={items.includes(view)}><summary className="cursor-pointer px-2 py-3 font-semibold">{t(label)}</summary>{links}</details>
        : <div key={label} className="mt-4"><p className="mb-1 px-2 font-semibold">{t(label)}</p>{links}</div>;
    })}
  </nav>;
}
