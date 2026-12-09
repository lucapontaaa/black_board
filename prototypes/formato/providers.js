// PROTOTIPO — chiamate ai servizi IA direttamente dal browser, con la chiave dello studente.
import { LESSON_SCHEMA, systemPrompt } from './schema.js';

export const PRESETS = {
  gemini: { label: 'Google Gemini', kind: 'gemini', model: 'gemini-4-hydrogen', files: 'PDF e immagini' },
  groq: { label: 'Groq', kind: 'openai', base: 'https://api.groq.com/openai/v1', model: 'qwen/qwen3.8-27b', files: 'solo immagini' },
  openrouter: { label: 'OpenRouter (:free)', kind: 'openai', base: 'https://openrouter.ai/api/v1', model: '', files: 'dipende dal modello' },
  qwen: { label: 'Qwen (Alibaba, Singapore)', kind: 'openai', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', model: '', files: 'solo immagini' },
};

const b64 = file => new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file);
});

async function asJson(resp) {
  const text = await resp.text();
  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${text.slice(0, 600)}`);
  return JSON.parse(text);
}

export async function generateLesson({ preset, key, model, question, file, lingua }) {
  const p = PRESETS[preset];
  const t0 = performance.now();
  const sys = systemPrompt(lingua);
  const user = `Domanda dello studente: ${question}`;
  let raw, usage;

  if (p.kind === 'gemini') {
    const input = [];
    if (file) input.push({ type: file.type === 'application/pdf' ? 'document' : 'image', data: await b64(file), mime_type: file.type });
    input.push({ type: 'text', text: user });
    const data = await asJson(await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ model, system_instruction: sys, input,
        response_format: { type: 'text', mime_type: 'application/json', schema: LESSON_SCHEMA } }),
    }));
    const last = data.steps?.filter(s => s.type === 'model_output').at(-1);
    raw = last?.content?.filter(c => c.type === 'text').map(c => c.text).join('') ?? '';
    usage = data.usage ? `${data.usage.total_input_tokens} in / ${data.usage.total_output_tokens} out` +
      (data.usage.total_thought_tokens ? ` / ${data.usage.total_thought_tokens} ragionamento` : '') : '—';
    if (data.status && data.status !== 'completed') throw new Error(`stato ${data.status}: ${JSON.stringify(data.errors ?? '')}`);
  } else {
    const content = [{ type: 'text', text: user }];
    if (file) {
      if (file.type === 'application/pdf') throw new Error(`${p.label} non legge i PDF: allega un'immagine o usa Gemini.`);
      content.push({ type: 'image_url', image_url: { url: `data:${file.type};base64,${await b64(file)}` } });
    }
    const data = await asJson(await fetch(`${p.base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: sys }, { role: 'user', content }],
        response_format: { type: 'json_schema', json_schema: { name: 'lezione', strict: true, schema: LESSON_SCHEMA } } }),
    }));
    raw = data.choices?.[0]?.message?.content ?? '';
    usage = data.usage ? `${data.usage.prompt_tokens} in / ${data.usage.completion_tokens} out` : '—';
  }
  const seconds = ((performance.now() - t0) / 1000).toFixed(1);
  return { json: JSON.parse(raw), raw, usage, seconds };
}
