/**
 * The home page's fixed drawings (seen-landing-restore-design-task.md, phase
 * 3): the old landing page's icons and its picture of a shop's screen. None
 * of it is content -- which icon a card has and what the picture shows are
 * not edited from the pages screen -- and all of it is hidden from a screen
 * reader: the text beside each says what it is.
 */
const icon = (inner: string, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const SCISSORS = icon('<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>');
const TARGET = icon('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>');
const PHONE = icon('<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/>');
const CART = icon('<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>');
const HANDSHAKE = icon('<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>');
const RECEIPT = icon('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>');
const CHAT = icon('<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>');
const SETUP = icon('<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>');
const LOCK = icon('<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>');
const SHIELD = icon('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>');
const CLOUD = icon('<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>');

/** By place: the six «ايش يسوي سين» cards, the six «لماذا سين» cards, the four security badges. */
export const SOLUTION_ICONS = [SCISSORS, TARGET, PHONE, CART, HANDSHAKE, RECEIPT];
export const WHY_ICONS = [TARGET, PHONE, CHAT, RECEIPT, SETUP, HANDSHAKE];
export const BADGE_ICONS = [LOCK, SHIELD, RECEIPT, CLOUD];

export const GIFT = icon('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>', 15);
export const USER = icon('<circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c0-3.7 3-5.7 6.5-5.7s6.5 2 6.5 5.7"/>', 15);
export const CHECK = icon('<polyline points="20 6 9 17 4 12"/>', 32);
export const PAUSE = icon('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', 18);
export const PLAY = icon('<polygon points="7 4 20 12 7 20 7 4"/>', 18);

/** The kinds of work's pictures, by place (public/assets). */
export const INDUSTRY_IMAGES = ['ind-men.jpg', 'ind-women.jpg', 'ind-ready.jpg', 'ind-fabric.jpg', 'ind-clothing.jpg'];

const BARS: Array<[height: number, seconds: number, delay: number, strong?: boolean]> = [[58, 3.2, 0], [82, 3.6, 0.2], [66, 3, 0.4], [100, 3.4, 0.1, true], [74, 3.8, 0.5], [112, 3.1, 0.3, true], [92, 3.5, 0.15]];
const INVOICES: Array<[what: string, state: string, open?: boolean]> = [['#10428 ثوبين صيفي', 'مدفوعة'], ['#10427 قماش 6م', 'مدفوعة'], ['#10426 ثوب شتوي', 'قيد التفصيل', true], ['#10425 تقصير ثوب', 'مدفوعة']];

/**
 * A shop's screen, drawn in HTML and CSS (no image to download): an
 * illustration, so a screen reader passes it and the line under it says so.
 */
export function dashboardMock(): string {
  const bars = BARS.map(([h, s, d, strong]) => `<i${strong ? ' class="hi"' : ''} style="height:${h}px;animation-duration:${s}s;animation-delay:${d}s"></i>`).join('');
  const rows = INVOICES.map(([what, state, open]) => `<div class="dm-row"><span>${what}</span><em${open ? ' class="open"' : ''}>${state}</em></div>`).join('');
  return `<div class="dash-shell reveal" id="dashboard" aria-hidden="true"><div class="dm">
<div class="dm-top"><div class="dm-dots"><span></span><span></span><span></span></div><span class="dm-url">seentech.io</span><div class="dm-live"><span></span>LIVE</div></div>
<div class="dm-body"><div class="dm-sweep"></div><div class="dm-grid">
<div><div class="dm-kpis"><div class="dm-kpi on"><span>مبيعات اليوم</span><b>﷼ 8,420</b></div><div class="dm-kpi"><span>طلبات تفصيل</span><b>37</b></div><div class="dm-kpi"><span>أمتار مباعة</span><b>512م</b></div></div>
<div class="dm-chart"><span>المبيعات الأسبوعية</span><div class="dm-bars">${bars}</div></div></div>
<div class="dm-list"><b>أحدث الفواتير</b>${rows}<div class="dm-all">عرض كل الطلبات</div><div class="dm-toast"><span></span>طلب جديد وصل الآن</div></div>
</div></div>
</div></div>`;
}
