// Vercel serverless function: thin proxy to the Gemini API so the API key never reaches the browser.
// The browser runs the analytics tools locally against the live working data and sends only
// the conversation + tool results here. The model never sees the raw dataset.
// Flash-Lite first: on the free tier it answers tool-calling turns in seconds; full Flash can queue for 30 s+.
const DEFAULT_MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash'];
const MODELS = (process.env.GEMINI_MODEL ? process.env.GEMINI_MODEL.split(',').map((s) => s.trim()).filter(Boolean) : []).concat(DEFAULT_MODELS)
  .filter((m, i, a) => a.indexOf(m) === i);
const TOTAL_BUDGET_MS = 54000; // stay under the 60 s function limit
const PER_MODEL_MS = 25000;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') return res.status(200).json({ configured: Boolean(key), models: MODELS });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!key) return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server (Vercel → Settings → Environment Variables).' });

  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body || {};
  const { contents, systemInstruction, functionDeclarations } = body;
  if (!Array.isArray(contents) || contents.length === 0) return res.status(400).json({ error: 'contents[] required' });
  if (JSON.stringify(body).length > 400000) return res.status(413).json({ error: 'Conversation too large — start a new chat.' });

  const base = {
    contents,
    systemInstruction: systemInstruction ? { parts: [{ text: String(systemInstruction) }] } : undefined,
    tools: Array.isArray(functionDeclarations) && functionDeclarations.length ? [{ functionDeclarations }] : undefined,
    toolConfig: Array.isArray(functionDeclarations) && functionDeclarations.length ? { functionCallingConfig: { mode: 'AUTO' } } : undefined,
  };
  const thinking = (model) => (/^gemini-2\.5/.test(model) ? { thinkingBudget: 512 } : { thinkingLevel: 'low' });
  const started = Date.now(); const attempts = [];

  for (const model of MODELS) {
    const left = TOTAL_BUDGET_MS - (Date.now() - started);
    if (left < 4000) break;
    for (const withThinking of [true, false]) {
      const t0 = Date.now(); const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), Math.min(PER_MODEL_MS, left));
      try {
        const payload = { ...base, generationConfig: { temperature: 0.2, maxOutputTokens: 4096, ...(withThinking ? { thinkingConfig: thinking(model) } : {}) } };
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload), signal: ctrl.signal,
        });
        const text = await r.text(); clearTimeout(timer);
        if (r.ok) {
          const j = safeJson(text) || {}; const cand = (j.candidates || [])[0];
          if (!cand || !cand.content) { attempts.push(`${model}: empty (${(cand && cand.finishReason) || 'no candidate'}) ${Date.now() - t0}ms`); break; }
          return res.status(200).json({ model, ms: Date.now() - started, attempts, content: cand.content, finishReason: cand.finishReason, usage: j.usageMetadata || null });
        }
        attempts.push(`${model}${withThinking ? '' : ' (no thinking cfg)'}: HTTP ${r.status} ${Date.now() - t0}ms ${text.slice(0, 160).replace(/\s+/g, ' ')}`);
        if (r.status === 400 && withThinking && /thinking/i.test(text)) continue; // retry same model without thinkingConfig
        if ([401, 403].includes(r.status)) return res.status(r.status).json({ error: `Gemini rejected the API key: ${text.slice(0, 300)}`, attempts });
        if (r.status === 400 && !/not found|not supported|is not available|deprecated|unsupported/i.test(text)) return res.status(400).json({ error: `Gemini rejected the request: ${text.slice(0, 400)}`, attempts });
        break; // 404 / 429 / 5xx → next model
      } catch (e) {
        clearTimeout(timer); attempts.push(`${model}: ${e.name === 'AbortError' ? 'timed out' : e.message} after ${Date.now() - t0}ms`); break;
      }
    }
  }
  return res.status(502).json({ error: 'The AI service is busy or rate-limited right now — please retry in a few seconds.', attempts });
};
function safeJson(s) { try { return JSON.parse(s); } catch { return null; } }
