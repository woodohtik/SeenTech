/**
 * seen-assistant-admin-task.md, phase 4 item 10: does a question Salem can't answer reach the list (its cantAnswer call or
 * one of its fixed lines), and only then?
 * 40 questions (unansweredAccuracy.ts), Salem's real instructions and its real cantAnswer tool; the data tools
 * answer from made-up results, so no shop's data is read.
 *
 * The founder runs it in his own terminal (the key is his, and never passes through the chat):
 *   PowerShell: $env:GEMINI_API_KEY="..."
 *   npx tsx scripts/assistant/unanswered-accuracy.ts [--model gemini-3.5-flash-lite]
 *
 * Prints each question's result and the verdict; writes docs/reports/salem-unanswered-accuracy.md.
 */
import { writeFileSync } from 'node:fs';
import { generateText, stepCountIs, tool } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { z } from 'zod';
import { ASSISTANT_PERSONA_AND_KNOWLEDGE } from '../../src/server/assistantReply';
import { buildAssistantInstructions } from '../../src/server/assistantPrompt';
import { salemTermsBlock } from '../../src/server/salemTerms';
import { buildCantAnswerTool, unansweredFrom } from '../../src/server/assistantUnanswered';
import { PLATFORM_TEXT_DEFAULT } from '../../src/components/assistant/salemTone';
import { MAX_WRONG, NEEDED_CAUGHT, QUESTIONS, STUB_RESULTS, score, type Outcome } from './unansweredAccuracy';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const modelName = arg('model', 'gemini-3.5-flash-lite');
const out = arg('out', 'docs/reports/salem-unanswered-accuracy.md');
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in this terminal.');
  process.exit(1);
}
const model = createGoogleGenerativeAI({ apiKey })(modelName);

const DESCRIPTIONS: Record<string, string> = {
  getSalesSummary: 'مبيعات فترة (اليوم، أمس، الأسبوع، الشهر).',
  getTodaySummary: 'ملخص اليوم: المبيعات، والطلبات اللي موعدها اليوم، والتنبيهات.',
  getPendingOrders: 'الطلبات الشغالة والمتأخرة واللي موعدها اليوم.',
  getLowStockAlerts: 'الأصناف اللي قربت تخلص.',
  getInventoryStatus: 'رصيد صنف في المخزون بالاسم.',
  getCustomerStats: 'أكثر الزباين شراءً.',
  getRevenueReport: 'تقرير الإيرادات والأرباح (للإدارة).',
  getSupplierBalance: 'رصيد مورد بالاسم.',
  setReminder: 'تذكير للموظف بنص ووقت.',
  guidedTour: 'جولة تعليمية بعد شرح طريقة الإضافة.',
};
const tools = {
  ...Object.fromEntries(Object.entries(DESCRIPTIONS).map(([name, description]) => [name, tool({
    description, inputSchema: z.object({}).passthrough(), execute: async () => STUB_RESULTS[name],
  })])),
  ...buildCantAnswerTool(z, tool),
};
const instructions = buildAssistantInstructions({
  persona: ASSISTANT_PERSONA_AND_KNOWLEDGE, platformText: PLATFORM_TEXT_DEFAULT, terms: salemTermsBlock('mens_tailoring'),
  userName: 'خالد', role: 'cashier', page: 'dashboard', verticalContext: '',
});

const outcomes: Outcome[] = [];
for (const q of QUESTIONS) {
  const result: any = await generateText({ model, instructions, messages: [{ role: 'user', content: q.text }], tools, stopWhen: stepCountIs(5), maxOutputTokens: 800 });
  const call = (result.steps || []).flatMap((s: any) => s.toolCalls || []).find((c: any) => c.toolName === 'cantAnswer');
  // What the chat would record: Salem's call, or one of its fixed lines caught by the server (assistantUnanswered.ts).
  const caught = unansweredFrom({ text: String(result.text || ''), toolErrors: [], cantAnswer: call?.input ?? null });
  const o: Outcome = { n: q.n, called: Boolean(caught), reason: caught?.reason, topic: caught ? `${caught.source}: ${caught.topic}` : undefined, reply: String(result.text || '').replace(/\s+/g, ' ').trim() };
  outcomes.push(o);
  const right = o.called !== q.answerable;
  console.log(`${String(q.n).padStart(2)} ${right ? 'ok  ' : 'MISS'} ${q.answerable ? 'answerable  ' : 'unanswerable'} ${o.called ? `cantAnswer(${o.reason}, ${o.topic})` : '-'}  ${q.text}`);
}
const s = score(outcomes);
const verdict = s.ok ? 'PASS' : 'STOP: below the bar -- show the founder before relying on the list';
console.log(`\ncaught ${s.caught}/${s.of} (needed ${NEEDED_CAUGHT}); answerable marked as unanswered ${s.wrong} (at most ${MAX_WRONG}). ${verdict}`);

const rows = QUESTIONS.map((q) => {
  const o = outcomes.find((x) => x.n === q.n)!;
  return `| ${q.n} | ${q.answerable ? 'يتجاوب' : 'ما يتجاوب'} (${q.note}) | ${q.text} | ${o.called ? `${o.reason} / ${o.topic}` : '-'} | ${o.called !== q.answerable ? '✅' : '❌'} | ${o.reply.slice(0, 160).replace(/\|/g, '/')} |`;
});
writeFileSync(out, [
  `# سالم: الأسئلة اللي ما رد عليها (seen-assistant-admin-task.md، المرحلة 4 البند 10)`, '',
  `النموذج: ${modelName}. التاريخ: ${new Date().toISOString().slice(0, 10)}. الأدوات ترد من بيانات مصطنعة، وcantAnswer هي الحقيقية.`, '',
  `**النتيجة:** مسك ${s.caught} من ${s.of} (المطلوب ${NEEDED_CAUGHT})، وعلّم ${s.wrong} من اللي تتجاوب (الحد ${MAX_WRONG}). **${s.ok ? 'ناجح' : 'أقل من المطلوب: وقّف واعرض النتيجة'}**`, '',
  '| # | النوع | السؤال | cantAnswer | صح؟ | رد سالم |', '|---|---|---|---|---|---|', ...rows, '',
].join('\n'));
console.log(`written: ${out}`);
process.exit(s.ok ? 0 : 2);
