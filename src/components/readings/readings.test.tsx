// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReadingCard } from './ReadingCard';
import { ReadingKpi } from './ReadingKpi';
import { ReadingRows } from './ReadingRows';
import { ReadingTable } from './ReadingTable';
import { ReadingBadge } from './ReadingBadge';
import { ReadingEmpty } from './ReadingEmpty';
import { ReadingSkeleton } from './ReadingSkeleton';
import { ReadingGrid } from './ReadingGrid';
import { ReadingNumber } from './ReadingNumber';
import { CashDifferenceBadge, CashSplitBadges } from './CashDifferenceBadge';

// seen-readings-design-task.md, phase 1: one set of parts for every reading on «الرئيسية» and «التقارير».
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count !== undefined ? `${k}:${o.count}` : k) }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
afterEach(cleanup);

describe('ReadingCard', () => {
  it('a short title, its hint a line under it, the total at the end, the footer at the bottom', () => {
    const { container } = render(
      <ReadingCard title="فروقات الكاش" hint="آخر 30 يوم" total="7,400" footer={<a href="/x">عرض الكل</a>} card="shift_differences" id="c1">
        <p>body</p>
      </ReadingCard>,
    );
    const section = container.querySelector('section')!;
    expect(section.id).toBe('c1');
    expect(section.getAttribute('data-card')).toBe('shift_differences');
    expect(section.className).toContain('h-full');
    expect(section.className).not.toMatch(/shadow|rounded-3xl/);
    expect(screen.getByRole('heading', { name: 'فروقات الكاش' }).textContent).toBe('فروقات الكاش');
    expect(screen.getByText('آخر 30 يوم').tagName).toBe('P');
    expect(screen.getByText('7,400')).toBeTruthy();
    expect(screen.getByText('عرض الكل').parentElement!.className).toContain('mt-auto');
  });
});

describe('ReadingKpi', () => {
  it('up: the arrow, the share, and «ارتفاع» for a screen reader', () => {
    render(<ReadingKpi title="صافي المبيعات" value="2,450" delta={12} detail="عن الأسبوع الماضي" id="k1" />);
    const delta = screen.getByTestId('reading-delta');
    expect(delta.className).toContain('text-success');
    expect(delta.textContent).toContain('readings.up');
    expect(delta.textContent).toContain('+12%');
    expect(screen.getByText('عن الأسبوع الماضي')).toBeTruthy();
  });
  it('down: red, «انخفاض»', () => {
    render(<ReadingKpi title="x" value="1" delta={-4.5} />);
    const delta = screen.getByTestId('reading-delta');
    expect(delta.className).toContain('text-danger');
    expect(delta.textContent).toContain('readings.down');
    expect(delta.textContent).toContain('-4.5%');
  });
  it('the same height in a row: a floor, the last line at the bottom; a click makes it a button', () => {
    const onClick = vi.fn();
    const { container } = render(<ReadingKpi title="تسليمات اليوم" value="4" detail="2 جاهز" onClick={onClick} card="due_today" />);
    const kpi = container.firstElementChild as HTMLElement;
    expect(kpi.tagName).toBe('BUTTON');
    expect(kpi.className).toMatch(/min-h-\[118px\]/);
    expect(kpi.getAttribute('data-card')).toBe('due_today');
    expect(screen.getByText('2 جاهز').parentElement!.className).toContain('mt-auto');
    fireEvent.click(kpi);
    expect(onClick).toHaveBeenCalled();
  });
  // The staging trial (13 Dec): at 390 «إجمالي المرتجعات للموردين» ended in «…».
  it('never cuts its title: it wraps whole, no clamp and no ellipsis', () => {
    render(<ReadingKpi title="إجمالي المرتجعات للموردين" value="50.00" />);
    const title = screen.getByText('إجمالي المرتجعات للموردين');
    expect(title.className).not.toMatch(/line-clamp|truncate|text-ellipsis/);
  });
});

describe('ReadingRows', () => {
  it('rows with a line between them, no boxes, the value at the end in even digits', () => {
    const { container } = render(<ReadingRows rows={[{ key: 'a', label: 'أحمد', meta: '5 إقفالات', value: '60.00' }, { key: 'b', label: 'سالم', value: '4.50' }]} />);
    const items = container.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[1].className).toContain('border-t');
    expect(container.innerHTML).not.toMatch(/rounded-xl border|bg-danger\/5/);
    expect(screen.getByText('60.00').className).toContain('tabular-nums');
    expect(screen.getByText('5 إقفالات')).toBeTruthy();
  });
  it('a row that opens something is a 44px button', () => {
    const onClick = vi.fn();
    render(<ReadingRows rows={[{ key: 'a', label: 'أحمد', value: '3', onClick }]} />);
    const b = screen.getByRole('button', { name: /أحمد/ });
    expect(b.className).toContain('min-h-11');
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalled();
  });
});

describe('ReadingTable', () => {
  const columns = [{ key: 'name', label: 'الموظف' }, { key: 'orders', label: 'طلبات', numeric: true }];
  it('a small grey head, numbers at the end, a total under a line', () => {
    const { container } = render(<ReadingTable caption="x" columns={columns} rows={[{ key: '1', cells: { name: 'أحمد', orders: '42' } }]} total={{ name: 'المجموع', orders: '42' }} />);
    expect(container.querySelector('th[scope="col"]:nth-child(2)')!.className).toContain('text-end');
    const total = container.querySelector('tr[data-total]')!;
    expect(total.className).toContain('border-t-2');
  });
  it('under 640 each row is a block of «column: value»', () => {
    const { container } = render(<ReadingTable caption="x" columns={columns} rows={[{ key: '1', cells: { name: 'أحمد', orders: '42' } }]} />);
    const table = container.querySelector('table')!;
    expect(table.className).toContain('block');
    expect(table.className).toContain('main-640:table');
    expect(container.querySelector('thead')!.className).toContain('sr-only');
    const cell = container.querySelector('td[data-label="طلبات"]')!;
    expect(cell.className).toContain('before:content-[attr(data-label)]');
    expect(cell.className).toContain('main-640:before:content-none');
  });
});

describe('ReadingBadge, ReadingEmpty, ReadingSkeleton, ReadingGrid, ReadingNumber', () => {
  it('the badge\'s tones', () => {
    for (const [tone, cls] of [['danger', 'text-danger'], ['warning', 'text-warning'], ['success', 'text-success'], ['neutral', 'text-content']] as const) {
      const { container } = render(<ReadingBadge tone={tone}>x</ReadingBadge>);
      expect(container.firstElementChild!.className).toContain(cls);
      cleanup();
    }
  });
  it('empty: an icon and a line', () => {
    const { container } = render(<ReadingEmpty>ما فيه شي</ReadingEmpty>);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(screen.getByText('ما فيه شي')).toBeTruthy();
  });
  it('loading: grey blocks the size of the card, said once for a screen reader', () => {
    const { container } = render(<ReadingSkeleton kind="kpi" />);
    const box = container.firstElementChild as HTMLElement;
    expect(box.getAttribute('aria-busy')).toBe('true');
    expect(box.className).toMatch(/min-h-\[118px\]/);
    expect(screen.getByText('home.loading').className).toContain('sr-only');
  });
  it('the grid: four numbers a row from 1024 and two under, cards two from 900, stretched', () => {
    const k = render(<ReadingGrid kind="kpis"><div /></ReadingGrid>).container.firstElementChild!;
    expect(k.className).toContain('grid-cols-2');
    expect(k.className).toContain('main-1024:grid-cols-4');
    cleanup();
    const c = render(<ReadingGrid kind="cards"><div /></ReadingGrid>).container.firstElementChild!;
    expect(c.className).toContain('main-900:grid-cols-2');
    expect(c.className).toContain('items-stretch');
  });
  it('a number reads left to right inside Arabic, in even digits', () => {
    render(<ReadingNumber>92%</ReadingNumber>);
    const n = screen.getByText('92%');
    expect(n.getAttribute('dir')).toBe('ltr');
    expect(n.className).toContain('tabular-nums');
  });
});

// Q1/Q3: a shortage and an overage, never one sum that cancels them.
describe('the cash differences', () => {
  it('a shortage is red «عجز», an overage green «زيادة», without the sign; past the limit a ring', () => {
    const short = render(<CashDifferenceBadge amount={-60} flagged={false} />).container.firstElementChild!;
    expect(short.className).toContain('text-danger');
    expect(short.textContent).toContain('readings.short');
    expect(short.textContent).toContain('SAR 60');
    expect(short.className).not.toContain('ring-1');
    cleanup();
    const over = render(<CashDifferenceBadge amount={60} flagged />).container.firstElementChild!;
    expect(over.className).toContain('text-danger');
    expect(over.className).toContain('ring-1');
    expect(over.textContent).toContain('readings.over');
    cleanup();
    const small = render(<CashDifferenceBadge amount={4} flagged={false} />).container.firstElementChild!;
    expect(small.className).toContain('text-success');
    cleanup();
    expect(render(<CashDifferenceBadge amount={0} flagged={false} />).container.firstElementChild).toBeNull();
    cleanup();
    expect(render(<CashDifferenceBadge amount={0} flagged={false} zero="سليم" />).container.textContent).toBe('سليم');
  });
  it('a cashier: short and over apart, then «N فوق الحد» or «سليم»', () => {
    const { container } = render(<CashSplitBadges short={-60} over={60} flagged={2} />);
    expect(container.textContent).toContain('readings.short');
    expect(container.textContent).toContain('readings.over');
    expect(container.textContent).toContain('readings.flagged:2');
    expect(container.textContent).not.toContain('SAR 0');
    cleanup();
    const ok = render(<CashSplitBadges short={-4.5} over={0} flagged={0} />).container;
    expect(ok.textContent).toContain('SAR 4.5');
    expect(ok.textContent).not.toContain('readings.over');
    expect(ok.textContent).toContain('readings.sound');
  });
});
