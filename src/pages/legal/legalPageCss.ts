// The policies' pages in the look of the blog's articles (seen-site-chrome-unify-task.md,
// phase 3; docs/tasks/reference/seen-site-chrome-unify-mockup.html): a list of headings
// at the side, text at a reading weight, tables in order. Every rule is under .lg-page,
// so nothing in the app around it changes; the colours are the site's.
export const LEGAL_PAGE_CSS = `
.lg-page{--ink:#0E2A42;--ink-2:#28445c;--line:#DDE3E8;--gray:#5B6B79;--brand:#0F6E96;--tint:#EAF3F8;
  background:#F6F7F8;color:var(--ink);font-family:'IBM Plex Sans Arabic','Tajawal',system-ui,sans-serif;line-height:1.8;-webkit-font-smoothing:antialiased;
  padding-bottom:64px;min-height:60vh;text-align:start}
.lg-page *{box-sizing:border-box}
.lg-page h1,.lg-page h2{font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:800;line-height:1.3;margin:0}
.lg-page p,.lg-page ul,.lg-page ol{margin:0}
.lg-wrap{max-width:1180px;margin:0 auto;padding:0 22px}
.lg-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:22px 0 4px}
.lg-crumbs{font-size:14px;color:var(--gray);display:flex;gap:8px;flex-wrap:wrap}
.lg-crumbs a{color:var(--gray)}
.lg-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.lg-seg{display:inline-flex;background:#fff;border:1px solid var(--line);border-radius:999px;padding:3px}
.lg-page .lg-seg button{min-height:40px;height:auto;display:inline-flex;align-items:center;padding:0 14px;border-radius:999px;border:0;background:none;font:inherit;font-size:14px;color:var(--ink-2);cursor:pointer}
.lg-page .lg-seg button[aria-pressed="true"]{background:var(--ink);color:#fff;font-weight:600}
.lg-page .lg-print{min-height:44px;height:auto;display:inline-flex;align-items:center;gap:7px;padding:0 16px;border-radius:999px;background:#fff;border:1px solid var(--line);font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:700;font-size:15px;color:var(--ink);cursor:pointer}
.lg-page .lg-print:hover{border-color:var(--brand)}
.lg-grid{display:grid;grid-template-columns:250px minmax(0,1fr);gap:18px 40px;align-items:start}
.lg-head{grid-column:1/-1;padding:10px 0 6px}
.lg-head h1{font-size:clamp(30px,4.4vw,44px);margin-bottom:10px}
.lg-meta{display:flex;gap:8px;flex-wrap:wrap}
.lg-meta>span{font-size:14px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:4px 12px;color:var(--ink-2)}
.lg-note{margin-top:10px;font-size:15px;color:var(--ink-2)}.lg-note a{color:var(--brand);text-decoration:underline}
.lg-draft{margin-bottom:12px;border:2px solid #b54708;background:#fff;border-radius:14px;padding:12px 16px;text-align:center;font-weight:700}
.lg-tape{height:14px;margin:18px 0 4px;background:
  repeating-linear-gradient(90deg,rgba(15,110,150,.55) 0 1px,transparent 1px 10px) bottom/100% 6px no-repeat,
  repeating-linear-gradient(90deg,rgba(15,110,150,.75) 0 1.5px,transparent 1.5px 50px) bottom/100% 12px no-repeat;
  border-bottom:1px solid rgba(15,110,150,.35)}
.lg-toc{position:sticky;top:96px;background:#fff;border:1px solid var(--line);border-radius:16px;padding:16px 18px}
.lg-toc summary{font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:800;font-size:15px;cursor:pointer;margin-bottom:6px;min-height:28px}
.lg-toc ol{list-style:none;counter-reset:t;display:grid;gap:2px;padding:0}
.lg-toc a{display:flex;gap:8px;text-decoration:none;font-size:14.5px;color:var(--ink-2);padding:6px 8px;border-radius:8px;line-height:1.5}
.lg-toc a::before{counter-increment:t;content:counter(t);font-family:'Tajawal',sans-serif;font-weight:800;color:var(--brand);min-width:18px}
.lg-toc a:hover,.lg-toc a.on{background:var(--tint);color:var(--ink)}
.lg-prose{background:#fff;border:1px solid var(--line);border-radius:20px;padding:36px 44px;max-width:760px;min-width:0}
.lg-prose section{scroll-margin-top:96px}
.lg-prose section+section{margin-top:34px;padding-top:30px;border-top:1px solid var(--line)}
.lg-h{display:flex;gap:10px;align-items:baseline;margin-bottom:12px}
.lg-h h2{font-size:23px}
.lg-h .n{flex:none;font-family:'Tajawal',sans-serif;font-weight:800;font-size:15px;color:#fff;background:var(--brand);min-width:28px;height:28px;border-radius:8px;display:inline-grid;place-items:center;line-height:1}
.lg-prose p,.lg-prose li{font-size:17px;color:var(--ink-2);line-height:1.95;font-weight:400}
.lg-prose p+p,.lg-prose p+ul,.lg-prose ul+p,.lg-prose p+ol,.lg-prose ol+p{margin-top:12px}
.lg-prose strong{color:var(--ink);font-weight:600}
.lg-prose ul,.lg-prose ol{padding-inline-start:22px;display:grid;gap:8px}
.lg-prose ul{list-style:disc}.lg-prose ol{list-style:decimal}
.lg-prose .lg-callout{background:var(--tint);border-radius:14px;padding:14px 18px}
.lg-prose .lg-callout+*,.lg-prose *+.lg-callout{margin-top:14px}
.lg-tbl{border:1px solid var(--line);border-radius:14px;margin-top:14px}
.lg-tbl table{width:100%;border-collapse:collapse;min-width:560px;font-size:15px}
.lg-tbl th{background:var(--tint);text-align:start;font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:800;padding:12px 14px;color:var(--ink);vertical-align:top}
.lg-tbl td{padding:12px 14px;border-top:1px solid var(--line);vertical-align:top;color:var(--ink-2);line-height:1.7}
.lg-tbl tr:nth-child(even) td{background:#fafbfc}
.lg-tbl+*{margin-top:14px}
@media(max-width:899px){
  .lg-grid{grid-template-columns:minmax(0,1fr);gap:14px}
  .lg-toc{position:static}
  .lg-prose{padding:22px 18px;border-radius:16px}
  .lg-prose p,.lg-prose li{font-size:16px}
}
@media print{
  .lg-page{background:#fff;padding:0}
  .lg-top,.lg-toc,.lg-tape{display:none}
  .lg-grid{display:block}
  .lg-prose{border:0;padding:0;max-width:none}
  .lg-tbl{overflow:visible}.lg-tbl table{min-width:0}
  .lg-prose section{break-inside:avoid-page}
}`;
