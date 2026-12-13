/**
 * The security log's details in Arabic (seen-superadmin-audit-2026-12-10-task.md, phase 5 item 3:
 * «السجل فيه الاثنين بالعربي»). The server functions write one English line each, the shop's id first:
 *   admin_activate_plan     tenant <id> (<name>): plan <old> -> <new>, amount <n>, until <ts>, reason: <text>
 *   admin_extend_trial      tenant <id> (<name>): +<n> days, trial ends <ts> (was <ts>), reason: <text>
 *   admin_change_tenant_vertical  tenant <id> (<name>): <old> -> <new>
 * The page reads them by the shop's name, through saas.console.log_details.<action>. A line of any
 * other shape is shown as it was written, so nothing is ever hidden.
 */
type T = (key: string, vars?: Record<string, unknown>) => string;

const SHAPES: Record<string, { re: RegExp; vars: (m: RegExpMatchArray) => Record<string, string> }> = {
  activate_plan: {
    re: /^tenant \S+ \((.*)\): plan \S* ?-> (\S+), amount ([\d.]+), until (\d{4}-\d{2}-\d{2})\S* ?[^,]*, reason: ([\s\S]*)$/,
    vars: (m) => ({ shop: m[1], plan: m[2], amount: m[3], until: m[4], reason: m[5] }),
  },
  extend_trial: {
    re: /^tenant \S+ \((.*)\): \+(\d+) days, trial ends (\d{4}-\d{2}-\d{2})[^(]*\(was [^)]*\), reason: ([\s\S]*)$/,
    vars: (m) => ({ shop: m[1], days: m[2], until: m[3], reason: m[4] }),
  },
  change_tenant_vertical: {
    re: /^tenant \S+ \((.*)\): (\S*) -> (\S+)$/,
    vars: (m) => ({ shop: m[1], from: m[2], to: m[3] }),
  },
};

export function logDetailsText(action: string, details: string, t: T): string {
  const shape = SHAPES[action];
  const m = shape && details.match(shape.re);
  return m ? t(`saas.console.log_details.${action}`, shape.vars(m)) : details;
}
