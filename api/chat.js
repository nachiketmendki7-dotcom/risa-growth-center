// Vercel serverless function: thin proxy to the Gemini API so the API key never reaches the browser.
// The browser runs the analytics tools locally against the live working data and sends only
// the conversation + tool results here. The model never sees the raw dataset.
const DEFAULT_MODELS = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];
const MODELS = (process.env.GEMINI_MODEL ? process.env.GEMINI_MODEL.split(',').map((s) => s.trim()).filter(Boolean) : []).concat(DEFAULT_MODELS)
  .filter((m, i, a) => a.indexOf(m) === i);

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.GEMINI_API_KEY;
  if (req.method === 'GET') return res.status(200).json({ configured: Boolean(key), models: MODELS });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!key) return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server (Vercel → Settings → Environment Variables).' });

  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body || {};
  const { contents, systemInstruction, functionDeclarations } = body;
  if (!Array.isArray(contents) || contents.length === 0) return res.status(400).json({ error: 'contents[] required' });
  const size = JSON.stringify(body).length;
  if (size > 400000) return res.status(413).json({ error: 'Conversation too large — start a new chat.' });

  const payload = {
    contents,
    systemInstruction: systemInstruction ? { parts: [{ text: String(systemInstruction) }] } : undefined,
    tools: Array.isArray(functionDeclarations) && functionDeclarations.length ? [{ functionDeclarations }] : undefined,
    toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
  };
  const errors = [];
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload),
      });
      const text = await r.text();
      if (r.ok) {
        const j = safeJson(text) || {};
        const cand = (j.candidates || [])[0];
        if (!cand || !cand.content) { errors.push(`${model}: empty response (${(cand && cand.finishReason) || 'no candidate'})`); continue; }
        return res.status(200).json({ model, content: cand.content, finishReason: cand.finishReason, usage: j.usageMetadata || null });
      }
      errors.push(`${model}: HTTP ${r.status} ${text.slice(0, 200)}`);
      if ([400, 401, 403].includes(r.status) && !/not found|not supported|is not available|deprecated/i.test(text)) {
        return res.status(r.status).json({ error: `Gemini rejected the request: ${text.slice(0, 400)}` });
      }
      // 404 (model gone), 429 (quota), 5xx -> try next model
    } catch (e) { errors.push(`${model}: ${e.message}`); }
  }
  return res.status(502).json({ error: 'All Gemini models failed or are rate-limited. Try again in a minute.', details: errors });
};
function safeJson(s) { try { return JSON.parse(s); } catch { return null; } }
