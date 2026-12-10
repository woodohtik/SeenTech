import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Printer } from 'lucide-react';
import PublicLanguageSwitch from '../components/public/PublicLanguageSwitch';
import SiteChrome from '../components/public/SiteChrome';
import ConsentBanner from '../components/public/ConsentBanner';
import { LEGAL_DOCUMENTS, type LegalBlock, type LegalKind, type LegalLang } from '../legal/legalDocuments';
import { LEGAL_CHROME } from '../legal/legalChrome';
import { allText, boldParts } from '../legal/legalMarkdown';
import { LEGAL_DRAFT_BANNER, LEGAL_UPDATED } from '../legal/legalVersions';
import { LEGAL_PAGE_CSS } from './legal/legalPageCss';

/** A line of a legal text, with its **bold** words (the only bold on the page). */
function Rich({ text }: { text: string }) {
  return <>{boldParts(text).map((part, i) => (part.bold ? <strong key={i}>{part.text}</strong> : <React.Fragment key={i}>{part.text}</React.Fragment>))}</>;
}

/** A paragraph that opens with bold words and a colon («**مسؤول الخصوصية:** …») sits in a tinted box. The text is the same. */
const isCallout = (text: string) => /^\*\*[^*]+:\*\*/.test(text.trim());

function Block({ block, label }: { block: LegalBlock; label: string }) {
  if (block.kind === 'p') return <p className={isCallout(block.text) ? 'lg-callout' : undefined}><Rich text={block.text} /></p>;
  if (block.kind === 'list') {
    const List = block.ordered ? 'ol' : 'ul';
    return <List>{block.items.map((item, i) => <li key={i}><Rich text={item} /></li>)}</List>;
  }
  // A table is wider than a phone: it scrolls sideways inside its own box, and the
  // box takes the keyboard so it can be scrolled without a mouse.
  return (
    <div role="region" aria-label={label} tabIndex={0} className="lg-tbl overflow-x-auto">
      <table>
        <thead>
          <tr>{block.head.map((h, i) => <th key={i} scope="col"><Rich text={h} /></th>)}</tr>
        </thead>
        <tbody>
          {block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><Rich text={cell} /></td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** The section being read: the last whose top has passed under the header (none before the first). */
function useReading(count: number): number {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const seen = new Map<number, boolean>();
    const observer = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(Number((e.target as HTMLElement).dataset.n), e.isIntersecting);
      const first = [...seen.entries()].filter(([, v]) => v).map(([n]) => n).sort((a, b) => a - b)[0];
      if (first !== undefined) setAt(first);
    }, { rootMargin: '-96px 0px -55% 0px' });
    document.querySelectorAll<HTMLElement>('.lg-prose section[data-n]').forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [count]);
  return at;
}

/**
 * /privacy, /terms, /refund and /cookies: public, in the interface's language (or
 * ?lang=). The Arabic text is the founder's final text of 7 December 2026 and the
 * one that counts; a translated page says so at its top.
 *
 * seen-site-chrome-unify-task.md, phase 3: the site's header and footer
 * (SiteChrome), and the look of the blog's articles: the path and the language
 * at the top, the title with the date, the version and the length, the headings
 * at the side on a computer (at the top on a phone), the text in a white card.
 */
export default function LegalPage({ kind }: { kind: LegalKind }) {
  const { i18n } = useTranslation();
  const lang: LegalLang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const doc = LEGAL_DOCUMENTS[kind][lang];
  const chrome = LEGAL_CHROME[lang];
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const reading = useReading(doc.sections.length);
  // 200 words a minute, rounded up.
  const minutes = useMemo(() => Math.max(1, Math.ceil(allText(doc.sections).join(' ').split(/\s+/).filter(Boolean).length / 200)), [doc]);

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
    <div dir={dir} lang={lang}>
      <SiteChrome lang={lang}>
        <style>{LEGAL_PAGE_CSS}</style>
        <main className="lg-page" data-legal-page="">
          <div className="lg-wrap">
            <div className="lg-top">
              <nav className="lg-crumbs" aria-label={chrome.trail}><a href="/">{chrome.home}</a><span aria-hidden="true">/</span><span>{doc.title}</span></nav>
              <div className="lg-tools">
                <PublicLanguageSwitch variant="seg" label={chrome.language} />
                <button type="button" className="lg-print" onClick={() => window.print()}><Printer size={16} aria-hidden="true" />{chrome.print}</button>
              </div>
            </div>
            <div className="lg-grid">
              <header className="lg-head">
                {LEGAL_DRAFT_BANNER && <p role="note" data-legal-draft="" className="lg-draft">{chrome.draft}</p>}
                <h1>{doc.title}</h1>
                <div className="lg-meta">
                  <span>{chrome.updated}: {LEGAL_UPDATED[lang]}</span>
                  <span>{chrome.version}: <span dir="ltr">{doc.version}</span></span>
                  <span>{chrome.length(doc.sections.length, minutes)}</span>
                </div>
                {lang !== 'ar' && (
                  <p data-legal-translation="" className="lg-note">{chrome.translation} <a href="?lang=ar">{chrome.arabicLink}</a></p>
                )}
                <div className="lg-tape" aria-hidden="true" />
              </header>
              <aside>
                <details className="lg-toc" open>
                  <summary>{chrome.contents}</summary>
                  <nav aria-label={chrome.contents}>
                    <ol>
                      {doc.sections.map((s, i) => <li key={i}><a href={`#s-${i + 1}`} className={reading === i + 1 ? 'on' : undefined}>{s.heading}</a></li>)}
                    </ol>
                  </nav>
                </details>
              </aside>
              <article className="lg-prose">
                {doc.sections.map((s, i) => (
                  <section key={i} id={`s-${i + 1}`} data-n={i + 1}>
                    <div className="lg-h"><span className="n" aria-hidden="true">{i + 1}</span><h2>{s.heading}</h2></div>
                    {s.blocks.map((b, j) => <Block key={j} block={b} label={s.heading} />)}
                  </section>
                ))}
              </article>
            </div>
          </div>
        </main>
      </SiteChrome>
      <ConsentBanner />
    </div>
  );
}
