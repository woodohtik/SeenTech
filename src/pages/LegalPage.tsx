import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Printer } from 'lucide-react';
import PublicLanguageSwitch from '../components/public/PublicLanguageSwitch';
import BusinessFooter from '../components/public/BusinessFooter';
import ConsentBanner from '../components/public/ConsentBanner';
import { LEGAL_DOCUMENTS, type LegalBlock, type LegalKind, type LegalLang } from '../legal/legalDocuments';
import { LEGAL_CHROME } from '../legal/legalChrome';
import { boldParts } from '../legal/legalMarkdown';
import { LEGAL_DRAFT_BANNER, LEGAL_UPDATED } from '../legal/legalVersions';

/** A line of a legal text, with its **bold** words. */
function Rich({ text }: { text: string }) {
  return <>{boldParts(text).map((part, i) => (part.bold ? <strong key={i} className="font-black">{part.text}</strong> : <React.Fragment key={i}>{part.text}</React.Fragment>))}</>;
}

function Block({ block, label }: { block: LegalBlock; label: string }) {
  if (block.kind === 'p') return <p className="leading-loose text-content"><Rich text={block.text} /></p>;
  if (block.kind === 'list') {
    const List = block.ordered ? 'ol' : 'ul';
    return (
      <List className={`space-y-2 ps-6 leading-loose text-content ${block.ordered ? 'list-decimal' : 'list-disc'}`}>
        {block.items.map((item, i) => <li key={i}><Rich text={item} /></li>)}
      </List>
    );
  }
  // A table is wider than a phone: it scrolls sideways inside its own box, and the
  // box takes the keyboard so it can be scrolled without a mouse.
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-xl border border-border print:overflow-visible">
      <table className="w-full min-w-[36rem] border-collapse text-start text-sm print:min-w-0">
        <thead className="bg-surface-muted">
          <tr>{block.head.map((h, i) => <th key={i} scope="col" className="border-b border-border p-3 text-start align-top font-black text-content"><Rich text={h} /></th>)}</tr>
        </thead>
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r} className="border-b border-border last:border-b-0">
              {row.map((cell, c) => <td key={c} className="p-3 align-top leading-relaxed text-content"><Rich text={cell} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * /privacy, /terms, /refund and /cookies: public, in the interface's language (or
 * ?lang=). The Arabic text is the founder's final text of 7 December 2026 and the
 * one that counts; a translated page says so at its top.
 */
export default function LegalPage({ kind }: { kind: LegalKind }) {
  const { i18n } = useTranslation();
  const lang: LegalLang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const doc = LEGAL_DOCUMENTS[kind][lang];
  const chrome = LEGAL_CHROME[lang];
  const dir = lang === 'en' ? 'ltr' : 'rtl';

  // The tab's title and the description a search engine shows.
  useEffect(() => {
    const before = document.title;
    document.title = `${doc.title} | ${lang === 'ar' ? 'سِين' : lang === 'ur' ? 'سین' : 'Seen'}`;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const created = !meta;
    if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
    const beforeDescription = meta.content;
    meta.content = chrome.description[kind];
    return () => { document.title = before; if (created) meta!.remove(); else meta!.content = beforeDescription; };
  }, [doc.title, chrome, kind, lang]);

  return (
    <div className="min-h-screen bg-surface-muted px-4 py-8 text-content print:bg-white print:p-0" dir={dir} lang={lang}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <PublicLanguageSwitch />
          <button type="button" onClick={() => window.print()} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-border bg-surface px-4 text-sm font-black text-content">
            <Printer size={16} aria-hidden="true" />{chrome.print}
          </button>
        </div>
        {LEGAL_DRAFT_BANNER && (
          <p role="note" data-legal-draft="" className="rounded-2xl border-2 border-warning bg-surface p-4 text-center text-sm font-black text-content">{chrome.draft}</p>
        )}
        <article className="space-y-8 rounded-3xl border border-border bg-surface p-6 sm:p-10 print:rounded-none print:border-0 print:p-0">
          <header className="space-y-2 text-center">
            <h1 className="text-2xl font-black text-content">{doc.title}</h1>
            <p className="text-sm text-content-muted">{chrome.updated}: {LEGAL_UPDATED[lang]} · {chrome.version}: <span dir="ltr">{doc.version}</span></p>
            {lang !== 'ar' && (
              <p data-legal-translation="" className="text-sm font-bold text-content-muted">
                {chrome.translation} <a href={`?lang=ar`} className="text-brand underline">{chrome.arabicLink}</a>
              </p>
            )}
          </header>
          <nav aria-label={chrome.contents} className="rounded-2xl border border-border bg-surface-muted p-4 print:hidden">
            <p className="mb-2 text-sm font-black text-content">{chrome.contents}</p>
            <ol className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {doc.sections.map((s, i) => <li key={i}><a href={`#s-${i + 1}`} className="inline-block py-1 font-bold text-brand underline">{s.heading}</a></li>)}
            </ol>
          </nav>
          {doc.sections.map((s, i) => (
            <section key={i} id={`s-${i + 1}`} className="scroll-mt-4 space-y-3 break-inside-avoid-page">
              <h2 className="text-lg font-black text-content">{s.heading}</h2>
              {s.blocks.map((b, j) => <Block key={j} block={b} label={s.heading} />)}
            </section>
          ))}
        </article>
        <BusinessFooter />
      </div>
      <ConsentBanner />
    </div>
  );
}
