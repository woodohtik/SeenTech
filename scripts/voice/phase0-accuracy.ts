/**
 * Phase 0 of seen-salem-voice-messages-task.md: before building voice messages, how well does the enabled
 * model write down 20 sentences said in the dialect, and how fast?
 *
 * The founder runs it in his own terminal (the key is his, and never passes through the chat):
 *   set GEMINI_API_KEY=...            (PowerShell: $env:GEMINI_API_KEY="...")
 *   npx tsx scripts/voice/phase0-accuracy.ts [--dir docs/founder/salem-voice/phase0] [--model gemini-3.5-flash-lite]
 *
 * In --dir: sentences.txt (one «text | key, key» per line) and the recordings 01.* to 20.* (m4a, mp3, wav, ogg,
 * aac, opus -- any phone recorder). Each recording is made a 16kHz mono WAV by ffmpeg in memory, the format the
 * app will send (phase 1), then sent with the prompt the server will use (assistantTranscribePrompt.ts).
 * No audio is written anywhere; the transcripts and times go to docs/reports/salem-voice-accuracy.md.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { TRANSCRIBE_PROMPT } from '../../src/server/assistantTranscribePrompt';
import { MAX_MEDIAN_MS, NEEDED, parseSentences, scoreSentence, sentencesThatFailThemselves, verdict } from './voiceAccuracy';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const dir = arg('dir', 'docs/founder/salem-voice/phase0');
const modelName = arg('model', 'gemini-3.5-flash-lite');
const out = arg('out', 'docs/reports/salem-voice-accuracy.md');

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set in this terminal.');
  process.exit(1);
}

const sentences = parseSentences(readFileSync(join(dir, 'sentences.txt'), 'utf8'));
// The list against itself first: a sentence that fails with its own text would fail any recording.
const broken = sentencesThatFailThemselves(sentences);
if (broken.length) {
  for (const b of broken) console.error(`sentence ${b.n} fails with its own text: key word(s) not in it -- ${b.missing.join(', ')}`);
  console.error('Fix sentences.txt (the words after «|» must appear in the sentence as written). Nothing was sent.');
  process.exit(1);
}
const files = readdirSync(dir).filter((f) => /^\d{2}\.(m4a|mp3|wav|ogg|aac|opus|webm|flac)$/i.test(f));
const recordingFor = (n: number) => files.find((f) => f.startsWith(String(n).padStart(2, '0') + '.'));

function toWav16k(path: string): Buffer {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-ac', '1', '-ar', '16000', '-f', 'wav', 'pipe:1'], { maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${path}: ${String(r.stderr).trim()}`);
  return r.stdout;
}

async function main() {
  const model = createGoogleGenerativeAI({ apiKey })(modelName);
  const rows: Array<{ n: number; text: string; got: string; ms: number; seconds: number; pass: boolean; accuracy: number; missing: string[]; error?: string }> = [];
  for (const s of sentences) {
    const file = recordingFor(s.n);
    if (!file) { console.error(`${s.n}: no recording (${String(s.n).padStart(2, '0')}.m4a or similar)`); continue; }
    const wav = toWav16k(join(dir, file));
    const seconds = Math.max(0, (wav.length - 44) / 32000); // 16kHz x 16-bit mono
    const started = Date.now();
    let got = '';
    let error: string | undefined;
    try {
      const res = await generateText({
        model,
        temperature: 0,
        messages: [{ role: 'user', content: [{ type: 'text', text: TRANSCRIBE_PROMPT }, { type: 'file', data: wav, mediaType: 'audio/wav' }] }],
      });
      got = res.text.trim();
    } catch (e) {
      error = e instanceof Error ? e.message.slice(0, 200) : 'error';
    }
    const ms = Date.now() - started;
    const scored = error ? { pass: false, accuracy: 0, missing: s.keys } : scoreSentence(s, got);
    rows.push({ n: s.n, text: s.text, got, ms, seconds, ...scored, error });
    console.log(`${String(s.n).padStart(2)}  ${scored.pass ? 'OK  ' : 'MISS'}  ${(ms / 1000).toFixed(1)}s  ${error ?? got}`);
  }

  const v = verdict(rows);
  const cell = (t: string) => t.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const report = [
    '# سالم: تجربة تحويل الصوت لنص (المرحلة 0)',
    '',
    `- التاريخ: ${new Date().toISOString().slice(0, 10)}`,
    `- النموذج: ${modelName} (Google Gemini)، بنفس تعليمات الخادم (\`src/server/assistantTranscribePrompt.ts\`)`,
    '- الصوت: تسجيلات جوال، محوّلة لـ WAV أحادي 16kHz (نفس اللي بيرسله التطبيق). ما انحفظ أي صوت.',
    `- **النتيجة: ${v.correct} من ${v.total} انفهمت صح، والوقت الوسيط ${(v.medianMs / 1000).toFixed(1)} ثانية (الأطول ${(v.maxMs / 1000).toFixed(1)}).**`,
    `- **الحكم: ${v.ok ? 'ناجحة، نكمل البناء' : 'ما نجحت: وقّف واعرض على المؤسس'}** (المطلوب ${NEEDED} من 20 أو أكثر، والوسيط ${MAX_MEDIAN_MS / 1000} ثواني أو أقل).`,
    '',
    'الجملة «انفهمت صح» إذا كل الكلمات المهمة (الأسماء والأرقام والمبالغ والقماش) موجودة، و80% من كلماتها صح.',
    '',
    '| # | الجملة | النص اللي طلع | صح؟ | الكلمات | ناقص | المدة | الوقت |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.n} | ${cell(r.text)} | ${cell(r.error ? `خطأ: ${r.error}` : r.got || '(فاضي)')} | ${r.pass ? '✅' : '❌'} | ${Math.round(r.accuracy * 100)}% | ${cell(r.missing.join('، '))} | ${r.seconds.toFixed(1)}ث | ${(r.ms / 1000).toFixed(1)}ث |`),
    '',
  ].join('\n');
  writeFileSync(out, report, 'utf8');
  console.log(`\n${v.correct}/${v.total} understood, median ${(v.medianMs / 1000).toFixed(1)}s, max ${(v.maxMs / 1000).toFixed(1)}s -> ${v.ok ? 'PASS' : 'STOP'}\nWritten: ${out}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
