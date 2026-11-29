/**
 * The print agent's direct mode (seen-vercel-usage-print-agent-task.md,
 * phase 2): /api/print/agent/hello tells a version-2 agent to ask Supabase
 * itself (print_agent_claim_job every 2 s) with the public URL and key --
 * the same the web app ships -- so no Vercel function stays open for it. An
 * old agent ignores these fields. Without both values: none (old path).
 */
export function directPollFields(env: Record<string, string | undefined>): Record<string, unknown> {
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return {};
  return { pollMode: 'direct', supabaseUrl, supabaseAnonKey, pollIntervalMs: 2000 };
}
