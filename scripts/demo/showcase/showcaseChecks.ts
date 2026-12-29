/**
 * seen-showcase-shop-task.md, phases 2 and 3: the times, and the checks that stop the script.
 *
 *  - STAMP_TABLES: where the system's functions stamp now(). After each event every column of these
 *    that holds now() takes the event's own time; an invoice's QR is made again with it (the time printed
 *    on the invoice is the time inside its QR), and a credit note's number with it.
 *  - checksSql(): after the last event, the order notes the dashboard reads the turnaround from, the
 *    measurement links that ran out, the invoice chain over the new times; then phase 3: one check wrong
 *    and the whole transaction goes, nothing kept.
 */
import { RESET_TABLES } from '../demoSql';

/** The shop's own data, deleted on --reset: the training script's list, and the activity log the functions write. */
export const SHOWCASE_RESET_TABLES = [...RESET_TABLES, 'employee_activity_logs'] as const;

/** The tables whose rows the functions stamp now(), each swept after every event. */
export const STAMP_TABLES = [
  'orders', 'order_items', 'order_history', 'payments', 'shifts', 'shift_entries', 'tax_invoices', 'tax_document_archive',
  'sales_returns', 'stock_ledger', 'stock_operations', 'stock_rolls', 'branch_inventory', 'inventory_items', 'purchase_orders',
  'supplier_transactions', 'suppliers', 'customers', 'customer_measurement_changes', 'notifications', 'offers',
  'order_deliveries', 'order_people', 'employee_activity_logs', 'fabric_shortages', 'tenant_milestones', 'tenant_activation',
] as const;

/** Columns made again with the new time, besides the time itself. */
const EXTRA_SET: Record<string, string> = {
  tax_invoices: `qr_payload = CASE WHEN issued_at = now() AND qr_payload IS NOT NULL THEN public.zatca_qr_payload(
      (SELECT name FROM public.tenants WHERE id = $1), (SELECT vat_number FROM public.tenants WHERE id = $1), $2,
      (SELECT o.total_amount::text FROM public.orders o WHERE o.id = order_id), (SELECT o.tax_amount::text FROM public.orders o WHERE o.id = order_id))
      ELSE qr_payload END`,
  sales_returns: `return_number = CASE WHEN created_at = now() AND return_number LIKE 'RET-%' THEN 'RET-' || to_char($2, 'YYYYMMDDHH24MISS') || substr(return_number, 19) ELSE return_number END`,
};

/** One UPDATE a table, built from the database's own columns (a table or column it lacks is left out). */
export function sweepSetupSql(): string {
  const extra = Object.entries(EXTRA_SET).map(([t, s]) => `WHEN '${t}' THEN ', ' || $x$${s}$x$`).join(' ');
  return `ARRAY(
    SELECT format('UPDATE public.%I SET %s%s WHERE tenant_id = $1 AND (%s)', c.table_name,
                  string_agg(format('%1$I = CASE WHEN %1$I = now() THEN $2 ELSE %1$I END', c.column_name), ', '),
                  CASE c.table_name ${extra} ELSE '' END,
                  string_agg(format('%I = now()', c.column_name), ' OR '))
      FROM information_schema.columns c
      JOIN information_schema.columns k ON k.table_schema = 'public' AND k.table_name = c.table_name AND k.column_name = 'tenant_id' AND k.data_type = 'uuid'
     WHERE c.table_schema = 'public' AND c.data_type = 'timestamp with time zone'
       AND c.table_name = ANY (ARRAY[${STAMP_TABLES.map((t) => `'${t}'`).join(', ')}])
     GROUP BY c.table_name ORDER BY c.table_name)`;
}

/** Times allowed after now: what is still to come. */
const FUTURE_OK = ['orders.delivery_date', 'customers.measurements_token_expires_at', 'purchase_orders.expected_date'];
/** Customer-facing text that must not say it is a demo or a test. */
const TEXTS: Array<[string, string]> = [
  ['customers', 'name'], ['customers', 'notes'], ['inventory_items', 'name'], ['suppliers', 'name'], ['orders', 'notes'],
  ['orders', 'customer_name'], ['order_history', 'notes'], ['order_items', 'fabric'], ['offers', 'name_ar'], ['purchase_orders', 'notes'],
];

/** The active orders by stage (phase 3): «أخذ المقاسات»، القص، الخياطة، التطريز، الكوي والتغليف، جاهز. */
export const ACTIVE_BY_STAGE = { measurements_taken: 5, cutting: 4, sewing: 5, embroidery: 2, ironing_packaging: 2, ready: 5 };

export function checksSql(): string {
  const tables = [...new Set([...STAMP_TABLES, ...SHOWCASE_RESET_TABLES])];
  return `
  -- ---- After the last event --------------------------------------------------------------------
  RESET ROLE;
  SET LOCAL session_replication_role = replica;
  DECLARE
    v_cnt bigint; v_bad text := ''; v_r record; v_prev text; v_hash text; v_last uuid; v_last_at timestamptz;
    v_w0 numeric; v_w1 numeric; v_w2 numeric;
  BEGIN
    -- The history the dashboard reads the turnaround from, in the order notes (orderHistoryHelper's format);
    -- the lines stay in their table, as for every order made by create_tailoring_order.
    UPDATE public.orders o SET notes = '__ORDER_METADATA_V2__:' || jsonb_build_object(
        'originalNotes', coalesce(o.notes, ''),
        'history', (SELECT coalesce(jsonb_agg(jsonb_build_object('status', h.status, 'updatedAt',
                      to_char(h.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
                      'updatedBy', coalesce(h.updated_by_name, ''), 'notes', coalesce(h.notes, '')) ORDER BY h.updated_at, coalesce(h.notes, '')), '[]'::jsonb)
                      FROM public.order_history h WHERE h.order_id = o.id),
        'items', '[]'::jsonb)::text
     WHERE o.tenant_id = v_t;
    -- The link every new customer gets lasts 7 days from when they came; the hero's, sent today, is open.
    UPDATE public.customers SET measurements_token_expires_at = created_at + interval '7 days'
     WHERE tenant_id = v_t AND measurements_token_expires_at > created_at + interval '7 days'
       AND id <> md5(v_t::text || ':showcase:customer-' || (v_data->'orders'->'133'->>'customer'))::uuid;
    -- The invoice chain again, over the new times, in the order the invoices were numbered.
    FOR v_r IN SELECT i.id, i.order_id, i.invoice_number, i.issued_at, o.total_amount, o.tax_amount
                 FROM public.tax_invoices i JOIN public.orders o ON o.id = i.order_id
                WHERE i.tenant_id = v_t ORDER BY (regexp_replace(i.invoice_number, '\\D', '', 'g'))::bigint LOOP
      v_hash := encode(extensions.digest(coalesce(v_prev, '') || '|' || v_t::text || '|' || v_r.invoice_number || '|' ||
                  v_r.total_amount::text || '|' || v_r.tax_amount::text || '|' || v_r.issued_at::text, 'sha256'), 'base64');
      UPDATE public.tax_invoices SET invoice_hash = v_hash, previous_invoice_hash = v_prev WHERE id = v_r.id;
      v_prev := v_hash; v_last := v_r.order_id; v_last_at := v_r.issued_at;
    END LOOP;
    UPDATE public.zatca_invoice_chain_state SET last_invoice_hash = v_prev, last_invoice_id = v_last, updated_at = v_last_at
     WHERE tenant_id = v_t AND v_prev IS NOT NULL;

    -- ---- Phase 3: one wrong and nothing is kept ------------------------------------------------
    -- Nothing left at the time of the run, and nothing after it but what is still to come.
    FOR v_r IN SELECT c.table_name t, c.column_name col FROM information_schema.columns c
                 JOIN information_schema.columns k ON k.table_schema = 'public' AND k.table_name = c.table_name AND k.column_name = 'tenant_id'
                WHERE c.table_schema = 'public' AND c.data_type = 'timestamp with time zone'
                  AND c.table_name = ANY (ARRAY[${tables.map((t) => `'${t}'`).join(', ')}]) LOOP
      EXECUTE format('SELECT count(*) FROM public.%I WHERE tenant_id::text = $1::text AND %I >= now()', v_r.t, v_r.col)
        INTO v_cnt USING v_t;
      IF v_cnt > 0 AND NOT (v_r.t || '.' || v_r.col) = ANY (ARRAY[${FUTURE_OK.map((x) => `'${x}'`).join(', ')}]) THEN
        v_bad := v_bad || format(' %s.%s (%s)', v_r.t, v_r.col, v_cnt);
      END IF;
    END LOOP;
    IF v_bad <> '' THEN RAISE EXCEPTION 'showcase check: a time at or after the run --%', v_bad; END IF;

    SELECT count(*) INTO v_cnt FROM public.customers WHERE tenant_id = v_t;
    IF v_cnt <> 48 THEN RAISE EXCEPTION 'showcase check: % customers, not 48', v_cnt; END IF;
    SELECT count(*) INTO v_cnt FROM public.orders WHERE tenant_id = v_t;
    IF v_cnt <> 133 THEN RAISE EXCEPTION 'showcase check: % orders, not 133', v_cnt; END IF;
    -- Each order's number is its number in the file.
    SELECT count(*) INTO v_cnt FROM public.orders WHERE tenant_id = v_t AND id <> md5(v_t::text || ':showcase:order-' || order_number)::uuid;
    IF v_cnt > 0 THEN RAISE EXCEPTION 'showcase check: % orders whose number is not the file''s', v_cnt; END IF;
    SELECT count(*) INTO v_cnt FROM public.inventory_items WHERE tenant_id = v_t AND NOT coalesce(is_service, false);
    IF v_cnt <> 12 THEN RAISE EXCEPTION 'showcase check: % fabrics, not 12', v_cnt; END IF;
${Object.entries(ACTIVE_BY_STAGE).map(([s, n]) => `    SELECT count(*) INTO v_cnt FROM public.orders WHERE tenant_id = v_t AND status_key = '${s}';
    IF v_cnt <> ${n} THEN RAISE EXCEPTION 'showcase check: % orders at ${s}, not ${n}', v_cnt; END IF;`).join('\n')}
    -- Each cloth what the file says is left (its stock in the branches, as the inventory reads it);
    -- two, and only two, under their minimum.
    CREATE TEMP TABLE showcase_stock ON COMMIT DROP AS
      SELECT i.sku, i.min_threshold, (f->>'left')::numeric AS file_left,
             coalesce((SELECT sum(b.quantity) FROM public.branch_inventory b WHERE b.item_id = i.id AND b.tenant_id = v_t), 0) AS qty
        FROM public.inventory_items i JOIN jsonb_array_elements(v_data->'fabrics') f ON f->>'sku' = i.sku
       WHERE i.tenant_id = v_t;
    SELECT count(*) INTO v_cnt FROM showcase_stock;
    IF v_cnt <> 12 THEN RAISE EXCEPTION 'showcase check: % of the file''s 12 cloths found', v_cnt; END IF;
    SELECT string_agg(sku || ' ' || qty || ' (' || file_left || ')', ', ') INTO v_bad FROM showcase_stock WHERE round(qty, 2) <> round(file_left, 2);
    IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'showcase check: stock not as the file -- %', v_bad; END IF;
    SELECT count(*), string_agg(sku, ', ') INTO v_cnt, v_bad FROM showcase_stock WHERE qty < min_threshold;
    IF v_cnt <> 2 THEN RAISE EXCEPTION 'showcase check: % cloths under their minimum, not 2 (%)', v_cnt, v_bad; END IF;
    DROP TABLE showcase_stock;
    -- Each 30 days sold more than the 30 before.
    SELECT coalesce(sum(total_amount) FILTER (WHERE order_date >= now() - interval '30 days'), 0),
           coalesce(sum(total_amount) FILTER (WHERE order_date < now() - interval '30 days' AND order_date >= now() - interval '60 days'), 0),
           coalesce(sum(total_amount) FILTER (WHERE order_date < now() - interval '60 days'), 0)
      INTO v_w0, v_w1, v_w2 FROM public.orders WHERE tenant_id = v_t AND status_key <> 'cancelled';
    IF NOT (v_w0 > v_w1 AND v_w1 > v_w2) THEN RAISE EXCEPTION 'showcase check: sales by 30 days not growing (% / % / %)', v_w0, v_w1, v_w2; END IF;
    -- The money: payments add up to what the orders say is paid; a delivered order owes nothing; nothing negative.
    SELECT string_agg(o.order_number::text, ', ') INTO v_bad FROM public.orders o
     WHERE o.tenant_id = v_t AND round(coalesce((SELECT sum(p.amount) FROM public.payments p WHERE p.order_id = o.id), 0), 2) <> round(o.paid_amount, 2);
    IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'showcase check: payments do not add up to what is paid -- orders %', v_bad; END IF;
    SELECT count(*) INTO v_cnt FROM public.orders WHERE tenant_id = v_t AND status_key = 'delivered' AND round(total_amount - paid_amount, 2) <> 0;
    IF v_cnt > 0 THEN RAISE EXCEPTION 'showcase check: % delivered orders still owe', v_cnt; END IF;
    SELECT count(*) INTO v_cnt FROM public.orders WHERE tenant_id = v_t AND (total_amount < 0 OR paid_amount < 0 OR total_amount - paid_amount < 0);
    IF v_cnt > 0 THEN RAISE EXCEPTION 'showcase check: % orders with a negative figure', v_cnt; END IF;
    SELECT count(*) INTO v_cnt FROM public.branch_inventory WHERE tenant_id = v_t AND quantity < 0;
    IF v_cnt > 0 THEN RAISE EXCEPTION 'showcase check: % stock rows below zero', v_cnt; END IF;
    -- Nothing the customer reads says demo or test.
${TEXTS.map(([t, c]) => `    SELECT count(*) INTO v_cnt FROM public.${t} WHERE tenant_id = v_t AND ${c} ~* '(ديمو|تجرب|تجريب|\\mtest\\M|demo)';
    IF v_cnt > 0 THEN RAISE EXCEPTION 'showcase check: % rows of ${t}.${c} say demo or test', v_cnt; END IF;`).join('\n')}
  END;
  SET LOCAL session_replication_role = origin;`;
}
