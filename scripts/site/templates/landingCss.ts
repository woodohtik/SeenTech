/**
 * The home page's CSS (seen-seo-home-landing-pages-task.md, phase 3): the old
 * landing page's own stylesheet, every rule under .seen-landing so it does not
 * touch the app that shares index.html with it. A string, not a file read at
 * run time: the server renders the same page for the pages screen's preview.
 * The app's stylesheet is in the same page and sets every control's radius and
 * height with !important; the last rules answer it.
 */
export const LANDING_CSS = `.seen-landing{
  --ink:#0E2A42; --ink-2:#16395a; --brand:#0F6E96; --brand-d:#005E83; --sky-soft:#e7f7fe;
  --cta:#0F6E96; --cta-press:#005E83;
  --surface:#fff; --surface-2:#f5f8fb; --gray:#5b6b7b; --line:#e3eaf1; --line-2:#cfdae6;
  --r:16px; --r-lg:24px; --shadow:0 10px 30px rgba(14,42,66,.10); --shadow-lg:0 24px 60px rgba(14,42,66,.16);
  --ease:cubic-bezier(.22,.61,.36,1); --maxw:1180px; --fs-h2:clamp(1.7rem,4vw,2.7rem);
}
.seen-landing *{box-sizing:border-box;margin:0;padding:0}
.seen-landing{font-family:'IBM Plex Sans Arabic','Tajawal',system-ui,sans-serif;color:var(--ink);background:var(--surface);line-height:1.75;-webkit-font-smoothing:antialiased;overflow-x:clip}
.seen-landing h1,.seen-landing h2,.seen-landing h3{font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:800;line-height:1.2;letter-spacing:-.01em}
.seen-landing a{color:inherit;text-decoration:none} .seen-landing img{max-width:100%;display:block}
.seen-landing .wrap{max-width:var(--maxw);margin:0 auto;padding:0 22px}
.seen-landing .sec{padding:clamp(54px,8vw,104px) 0;scroll-margin-top:74px}
.seen-landing .surface-2{background:var(--surface-2)}
.seen-landing .kicker{display:inline-flex;align-items:center;gap:10px;font-family:'Tajawal';font-weight:700;font-size:14px;color:var(--brand-d);margin-bottom:16px}
.seen-landing .kicker .tick{width:34px;height:10px;flex:none;background:repeating-linear-gradient(to left,var(--brand) 0 1.5px,transparent 1.5px 6px);border-radius:2px;opacity:.9}
.seen-landing .sec-head{max-width:720px;margin-bottom:44px}
.seen-landing .sec-head.center{margin-inline:auto;text-align:center}.seen-landing .sec-head.center .kicker{justify-content:center}
.seen-landing .sec-head h2{font-size:var(--fs-h2);margin-bottom:14px}.seen-landing .sec-head p{font-size:clamp(16px,2vw,18.5px);color:var(--gray)}
.seen-landing .btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;font-family:'Tajawal';font-weight:700;font-size:1.05rem;padding:15px 28px;border-radius:999px;border:0;cursor:pointer;transition:transform .25s var(--ease),box-shadow .25s var(--ease),background .2s}
.seen-landing .btn-cta{background:var(--cta);color:#fff;box-shadow:0 10px 24px rgba(15,110,150,.34)}
.seen-landing .btn-cta:hover{background:var(--cta-press);transform:translateY(-2px);box-shadow:0 16px 32px rgba(10,111,209,.42)}
.seen-landing .btn-ghost{background:transparent;color:var(--ink);border:1.5px solid var(--line)}
.seen-landing .btn-ghost.on-dark{color:#fff;border-color:rgba(255,255,255,.45)}
.seen-landing .btn-ghost.on-dark:hover{border-color:#fff;background:rgba(255,255,255,.10)}
.seen-landing .btn-login{background:#fff;color:var(--ink);border:1px solid var(--line);padding:9px 18px;font-size:.95rem;border-radius:999px;display:inline-flex;gap:7px;align-items:center;font-family:'Tajawal';font-weight:700;cursor:pointer}
.seen-landing .btn-login:hover{border-color:var(--brand);color:var(--brand-d)}
.seen-landing > header{position:sticky;top:0;z-index:60;background:rgba(255,255,255,.88);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.seen-landing .nav{display:flex;align-items:center;justify-content:space-between;height:74px}
.seen-landing .logo{display:inline-flex;align-items:center;line-height:1}
.seen-landing .logo .lmark{display:flex;align-items:center}
.seen-landing .logo .lmark img{height:56px;width:auto;display:block}
.seen-landing .nav-links{display:flex;gap:24px;align-items:center}
.seen-landing .nav-links a{color:var(--ink);font-weight:500;font-size:.97rem;opacity:.85}.seen-landing .nav-links a:hover{opacity:1;color:var(--brand-d)}
.seen-landing .nav-cta{display:flex;align-items:center;gap:12px}
.seen-landing .burger{display:none;background:none;border:0;cursor:pointer;width:42px;height:42px}
.seen-landing .burger span{display:block;width:22px;height:2px;background:var(--ink);margin:5px auto}
.seen-landing .hero{position:relative;min-height:640px;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;color:#fff}
.seen-landing .hero video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}
.seen-landing .hero .ov1{position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(8,20,34,.66) 0%,rgba(8,20,34,.48) 42%,rgba(8,20,34,.86) 100%)}
.seen-landing .hero .ov2{position:absolute;inset:0;z-index:1;background:radial-gradient(120% 80% at 50% 24%,rgba(52,187,237,.30),transparent 60%);mix-blend-mode:screen;pointer-events:none}
.seen-landing .hero-inner{position:relative;z-index:2;padding:128px 24px 92px;max-width:920px}
.seen-landing .hero .eyebrow{display:inline-flex;align-items:center;gap:8px;padding:8px 17px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.34);border-radius:999px;font-weight:700;font-size:.82rem;color:#dff4fd;margin-bottom:22px}
.seen-landing .hero h1{font-size:clamp(2.2rem,6vw,4.1rem);margin-bottom:18px}
.seen-landing .hero h1 .grad{background:linear-gradient(90deg,#7ad7f6,var(--brand));-webkit-background-clip:text;background-clip:text;color:transparent}
.seen-landing .hero .sub{font-size:clamp(1.05rem,2.4vw,1.3rem);color:#d7e6f2;max-width:60ch;margin:0 auto 12px}
.seen-landing .hero .tagline{color:#9fc2da;font-size:1.05rem;margin-bottom:28px;font-weight:500}
.seen-landing .hero-actions{display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin-bottom:16px}
.seen-landing .hero .reassure{font-size:.9rem;color:#bcd6e8}.seen-landing .hero .reassure b{color:#fff}
.seen-landing .statbar{background:var(--surface);border-bottom:1px solid var(--line)}
.seen-landing .statbar .row{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;padding:34px 0}
.seen-landing .statcell{text-align:center;border-inline-start:1px solid var(--line);padding:4px 10px}
.seen-landing .statcell:first-child{border:0}
.seen-landing .statcell .n{font-family:'Tajawal';font-weight:800;font-size:clamp(1.3rem,2.6vw,1.85rem);color:var(--ink)}
.seen-landing .statcell .n b{color:var(--brand-d)}
.seen-landing .statcell .l{font-size:.86rem;color:var(--gray);margin-top:4px}
.seen-landing .grid-4{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}
.seen-landing .card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:24px;transition:transform .3s var(--ease),box-shadow .3s var(--ease),border-color .3s}
.seen-landing .card:hover{transform:translateY(-5px);box-shadow:var(--shadow);border-color:#cfe7f2}
.seen-landing .card .ic{width:48px;height:48px;border-radius:13px;display:grid;place-items:center;font-size:1.4rem;margin-bottom:14px}
.seen-landing .ic.sky{background:var(--sky-soft);color:var(--brand-d)}
.seen-landing .card h3{font-size:1.1rem;margin-bottom:7px}.seen-landing .card p{font-size:.95rem;color:var(--gray)}
.seen-landing .problem-list{max-width:800px;margin:0 auto;border-top:1px solid var(--line)}
.seen-landing .problem-item{display:flex;align-items:flex-start;gap:26px;padding:26px 4px;border-bottom:1px solid var(--line)}
.seen-landing .problem-item .pnum{flex:none;width:64px;font-family:'Tajawal';font-weight:800;font-size:2.1rem;color:var(--line-2);line-height:1}
.seen-landing .problem-item .ptext h3{font-size:1.15rem;margin-bottom:5px}
.seen-landing .problem-item .ptext p{font-size:.95rem;color:var(--gray)}
.seen-landing .dash-sec{background:var(--surface-2)}
.seen-landing .dash-shell{max-width:980px;margin:0 auto;padding:0 4px}
.seen-landing .midcta{background:var(--surface-2);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.seen-landing .midcta .inner{text-align:center;padding:clamp(46px,7vw,72px) 0}
.seen-landing .midcta h2{font-size:var(--fs-h2);margin-bottom:20px}
.seen-landing .ind{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}
.seen-landing .icard{background:#fff;border:1px solid #E7EFF5;border-radius:18px;overflow:hidden;box-shadow:0 14px 32px -22px rgba(16,52,82,.4);transition:transform .2s var(--ease),box-shadow .2s var(--ease)}
.seen-landing .icard:hover{transform:translateY(-5px);box-shadow:0 26px 46px -26px rgba(30,159,214,.5)}
.seen-landing .icard .iph{position:relative;height:170px}
.seen-landing .icard .iph img{width:100%;height:100%;object-fit:cover;display:block}
.seen-landing .icard .iph::after{content:"";position:absolute;inset:0;z-index:0;background:linear-gradient(180deg,rgba(19,32,47,0) 42%,rgba(19,32,47,.74))}
.seen-landing .icard .ititle{position:absolute;right:14px;left:14px;bottom:12px;z-index:1;color:#fff;font-weight:800;font-size:17px;font-family:'Tajawal'}
.seen-landing .icard .icap{padding:15px 16px;text-align:center;font-size:13px;color:#7A8AA0}
.seen-landing .why{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}
.seen-landing .why .f{padding:24px;border-radius:var(--r);background:var(--surface);border:1px solid var(--line)}
.seen-landing .why .f .ic{width:46px;height:46px;border-radius:12px;background:var(--sky-soft);color:var(--brand-d);display:grid;place-items:center;font-size:1.3rem;margin-bottom:13px}
.seen-landing .why .f h3{font-size:1.1rem;margin-bottom:7px}.seen-landing .why .f p{font-size:.93rem;color:var(--gray)}
.seen-landing .steps{display:flex;flex-direction:column;gap:18px;max-width:760px;margin:0 auto}
.seen-landing .step{display:flex;gap:18px;align-items:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:22px 24px}
.seen-landing .step .sn{width:54px;height:54px;flex:none;border-radius:50%;background:#fff;border:2px solid var(--brand);color:var(--ink);font-family:'Tajawal';font-weight:800;font-size:24px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 22px rgba(15,110,150,.25)}
.seen-landing .step h3{font-size:19px;font-weight:700;margin-bottom:6px}.seen-landing .step p{color:var(--gray);font-size:15px}
.seen-landing .trust{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:8px}
.seen-landing .badge{display:flex;align-items:center;gap:12px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:18px}
.seen-landing .badge .ic{width:42px;height:42px;border-radius:11px;background:var(--sky-soft);color:var(--brand-d);display:grid;place-items:center;font-size:1.2rem;flex:none}
.seen-landing .badge b{display:block;font-family:'Tajawal';font-size:1rem}.seen-landing .badge span{font-size:.82rem;color:var(--gray)}
.seen-landing .founding{margin-top:30px;background:linear-gradient(135deg,var(--sky-soft),#fff);border:1px solid #cdebf7;border-radius:var(--r-lg);padding:30px;display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
.seen-landing .founding h3{font-size:1.4rem}.seen-landing .founding p{color:var(--gray);margin-top:6px}
.seen-landing .faq{max-width:780px;margin:0 auto}
.seen-landing .q{border:1px solid var(--line);border-radius:14px;margin-bottom:12px;background:var(--surface);overflow:hidden}
.seen-landing .q summary{list-style:none;cursor:pointer;padding:18px 22px;font-family:'Tajawal';font-weight:700;font-size:1.05rem;display:flex;justify-content:space-between;gap:12px}
.seen-landing .q summary::-webkit-details-marker{display:none}
.seen-landing .q summary::after{content:"+";font-size:1.5rem;color:var(--brand);transition:transform .3s}
.seen-landing .q[open] summary::after{transform:rotate(45deg)}
.seen-landing .q .a{padding:0 22px 20px;color:var(--gray)}
.seen-landing .cta-band{background:var(--ink);color:#fff;border-radius:var(--r-lg);padding:clamp(34px,5vw,60px);position:relative;overflow:hidden}
.seen-landing .cta-grid{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}
.seen-landing .cta-grid h2{font-size:var(--fs-h2);margin-bottom:14px}.seen-landing .cta-grid p{color:#bcd3e4;font-size:1.1rem}
.seen-landing .form{background:#fff;border-radius:var(--r);padding:26px;box-shadow:var(--shadow-lg)}
.seen-landing .field{margin-bottom:15px}.seen-landing .field label{display:block;font-size:.9rem;font-weight:600;margin-bottom:6px}
.seen-landing .field input,.seen-landing .field select{width:100%;min-height:48px;padding:0 15px;border:1.5px solid var(--line);border-radius:11px;font-family:inherit;font-size:1rem;color:var(--ink);background:#fff}
.seen-landing .field input:focus,.seen-landing .field select:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 4px var(--sky-soft)}
.seen-landing .field .err{color:#d33;font-size:.8rem;margin-top:5px;display:none}
.seen-landing .field.invalid .err{display:block}.seen-landing .field.invalid input,.seen-landing .field.invalid select{border-color:#d33}
.seen-landing .form .btn-cta{width:100%}.seen-landing .form-note{font-size:.82rem;color:var(--gray);text-align:center;margin-top:12px}
.seen-landing .lead-trap{position:absolute;width:1px;height:1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);opacity:0;pointer-events:none}.seen-landing .lead-error{color:#b42318;font-size:.9rem;margin:0 0 10px;text-align:center}
.seen-landing .success{display:none;text-align:center;padding:30px 10px}.seen-landing .success.show{display:block}
.seen-landing .success .ok{width:64px;height:64px;border-radius:50%;background:var(--sky-soft);color:var(--cta);display:grid;place-items:center;font-size:2rem;margin:0 auto 14px}
.seen-landing > footer{background:#08202f;color:#9fc2da;padding:46px 0 30px}
.seen-landing .foot{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;align-items:center}
.seen-landing .foot a{opacity:.85}.seen-landing .foot a:hover{opacity:1;color:#fff}
.seen-landing .foot-links{display:flex;gap:22px;flex-wrap:wrap}
.seen-landing .copy{margin-top:26px;padding-top:20px;border-top:1px solid rgba(255,255,255,.1);font-size:.84rem;text-align:center;color:#6f93ac}
.seen-landing .mobile-cta{display:none;position:fixed;inset-inline:0;bottom:0;z-index:70;padding:12px 16px;background:rgba(255,255,255,.95);backdrop-filter:blur(10px);border-top:1px solid var(--line)}
.seen-landing .mobile-cta .btn-cta{width:100%}
.seen-landing .iact{transition:transform .3s var(--ease),box-shadow .3s var(--ease)}
.seen-landing .iact:hover{transform:translateY(-6px);box-shadow:0 26px 46px -26px rgba(30,159,214,.5)}
.seen-landing .iact img{transition:transform .6s var(--ease)}
.seen-landing .icard .iph img{transition:transform .6s var(--ease)}
.seen-landing .icard:hover .iph img{transform:scale(1.07)}
.seen-landing .iact:hover img{transform:scale(1.07)}
.seen-landing .card .ic{transition:transform .3s var(--ease)}
.seen-landing .card:hover .ic{transform:scale(1.1)}
.seen-landing .why .f .ic{transition:transform .3s var(--ease)}
.seen-landing .why .f:hover .ic{transform:scale(1.12) rotate(-5deg)}
.seen-landing .btn-cta{position:relative;overflow:hidden}
.seen-landing .btn-cta::after{content:"";position:absolute;top:0;inset-inline-start:-60%;width:42%;height:100%;background:linear-gradient(120deg,transparent,rgba(255,255,255,.38),transparent);transform:skewX(-20deg);transition:inset-inline-start .6s var(--ease)}
.seen-landing .btn-cta:hover::after{inset-inline-start:130%}
.seen-landing .scrollcue{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);width:26px;height:42px;border:2px solid rgba(255,255,255,.5);border-radius:14px;z-index:3;display:block}
.seen-landing .scrollcue span{position:absolute;left:50%;top:8px;width:4px;height:8px;border-radius:2px;background:#fff;transform:translateX(-50%);animation:scrolldot 1.7s var(--ease) infinite}
@keyframes scrolldot{0%{opacity:0;top:7px}40%{opacity:1}80%{opacity:0;top:23px}100%{opacity:0}}
@keyframes seenLive{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes seenBar{0%,100%{transform:scaleY(.72)}50%{transform:scaleY(1)}}
@keyframes seenSweep{0%{transform:translateX(40px);opacity:0}25%{opacity:.55}100%{transform:translateX(-360px);opacity:0}}
@keyframes seenToast{0%,6%{opacity:0;transform:translateY(-10px)}12%,42%{opacity:1;transform:none}52%,100%{opacity:0;transform:translateY(-10px)}}
@media(max-width:980px){
  .seen-landing .grid-4,.seen-landing .ind{grid-template-columns:repeat(2,1fr)}
  .seen-landing .why,.seen-landing .trust{grid-template-columns:repeat(2,1fr)}
  .seen-landing .cta-grid{grid-template-columns:1fr;gap:26px}
  .seen-landing .statbar .row{grid-template-columns:repeat(2,1fr);gap:24px 12px}.seen-landing .statcell:nth-child(3){border:0}
}
@media(max-width:640px){
  .seen-landing .nav-links{display:none}.seen-landing .burger{display:block}
  .seen-landing .nav.open .nav-links{display:flex;position:absolute;inset-inline:0;top:74px;flex-direction:column;background:#fff;padding:18px 22px;border-bottom:1px solid var(--line);gap:14px}
  .seen-landing .grid-4,.seen-landing .ind,.seen-landing .why,.seen-landing .trust{grid-template-columns:1fr}
  .seen-landing .statbar .row{grid-template-columns:1fr 1fr}
  .seen-landing .founding{flex-direction:column;text-align:center}
  .seen-landing .mobile-cta{display:block}.seen-landing{padding-bottom:74px}
  .seen-landing .btn-partner{width:40px;height:40px;padding:0;justify-content:center}.seen-landing .btn-partner .partner-label{display:none}
}
@media(prefers-reduced-motion:reduce){
  .seen-landing *{animation:none!important;transition:none!important}.seen-landing .hero video{display:none}}
.seen-landing{display:block;text-align:start;direction:rtl;min-height:100vh}
.seen-landing .cta-grid .cta-title{font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:800;line-height:1.2;letter-spacing:-.01em;font-size:var(--fs-h2);margin-bottom:14px}
.seen-landing .sec-body{max-width:980px;margin-inline:auto;font-size:clamp(16px,2vw,18.5px)}
.seen-landing .sec-body p{margin-bottom:14px;color:var(--ink-2)}
.seen-landing .sec-body a:not(.btn){color:var(--brand-d);text-decoration:underline}
.seen-landing .sec-body ul{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.seen-landing .sec-body li{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:20px 22px;box-shadow:var(--shadow);color:var(--ink-2)}
.seen-landing .sec-body li strong{display:block;font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-size:1.12rem;color:var(--ink);margin-bottom:6px}
.seen-landing .sec-body .sec-cta{margin-top:22px;text-align:center}
.seen-landing .q .a a{color:var(--brand-d);text-decoration:underline}
.seen-landing .site-links{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:18px;font-size:15px}
.seen-landing .form{color:var(--ink)}
.seen-landing .form .form-note{font-size:.82rem;color:var(--gray);text-align:center;margin-top:12px}
.seen-landing .form .form-note a{color:var(--brand-d);text-decoration:underline}
.seen-landing .lead-error[hidden],.seen-landing [data-lead-busy][hidden],.seen-landing [data-lead-label][hidden]{display:none}
.seen-landing .field input,.seen-landing .field select{border-radius:11px!important;height:auto!important;min-height:48px}
.seen-landing button.btn{border-radius:999px!important}`;
