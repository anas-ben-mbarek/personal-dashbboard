const express = require('express');
const { buildSystemPrompt } = require('../lib/chatContext');
const { parseAssistantActionResponse } = require('../lib/chatActions');
const { fail } = require('../middleware/validate');

const router = express.Router();

const DEFAULT_MODEL = 'openrouter/owl-alpha';
const FALLBACK_MODELS = [
  DEFAULT_MODEL,
  'inclusionai/ring-2.6-1t:free',
  'baidu/cobuddy:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
];
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 4000;
const MAX_TOTAL_LENGTH = 12000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 10;
const requestLog = new Map();

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'local';
}

function isRateLimited(identifier) {
  const now = Date.now();
  const recent = (requestLog.get(identifier) || []).filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    requestLog.set(identifier, recent);
    return true;
  }
  recent.push(now);
  requestLog.set(identifier, recent);
  return false;
}

function configuredModel() {
  const model = String(process.env.OPENROUTER_MODEL || DEFAULT_MODEL).trim();
  return model || DEFAULT_MODEL;
}

function validateModel(model) {
  if (model.toLowerCase().includes('llama')) return 'Configured model cannot contain llama';
  if (model.length > 160) return 'Configured model is invalid';
  return null;
}

function normalizeMessages(input) {
  if (!Array.isArray(input)) return { error: 'messages must be an array' };
  if (!input.length) return { error: 'at least one message is required' };
  if (input.length > MAX_MESSAGES) return { error: `messages cannot exceed ${MAX_MESSAGES}` };

  const messages = [];
  let totalLength = 0;

  for (const message of input) {
    if (!message || typeof message !== 'object') return { error: 'each message must be an object' };
    if (!['user', 'assistant'].includes(message.role)) return { error: 'message role must be user or assistant' };
    if (typeof message.content !== 'string') return { error: 'message content must be text' };

    const content = message.content.replace(/\0/g, '').trim();
    if (!content) return { error: 'message content cannot be empty' };
    if (content.length > MAX_MESSAGE_LENGTH) return { error: `message content cannot exceed ${MAX_MESSAGE_LENGTH} characters` };

    totalLength += content.length;
    if (totalLength > MAX_TOTAL_LENGTH) return { error: `total message content cannot exceed ${MAX_TOTAL_LENGTH} characters` };

    messages.push({ role: message.role, content });
  }

  if (messages[messages.length - 1].role !== 'user') return { error: 'last message must be from the user' };
  return { messages };
}

function extractReply(payload) {
  const message = payload?.choices?.[0]?.message?.content;
  return typeof message === 'string' ? message.trim() : '';
}

function candidateModels(primaryModel) {
  return [...new Set([primaryModel, ...FALLBACK_MODELS])]
    .map((model) => String(model || '').trim())
    .filter(Boolean)
    .filter((model) => !validateModel(model));
}

async function requestOpenRouter({ apiKey, model, messages }) {
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:5173',
      'X-Title': 'Personal Dashboard'
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.35,
      max_tokens: 900
    })
  });

  if (!response.ok) {
    return { ok: false, status: response.status, message: '' };
  }

  const payload = await response.json().catch(() => null);
  return { ok: true, status: response.status, message: extractReply(payload) };
}

router.post('/', async (req, res) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return fail(res, 'OpenRouter API key is not configured', 503);

  const model = configuredModel();
  const modelError = validateModel(model);
  if (modelError) return fail(res, modelError, 400);

  if (isRateLimited(clientIp(req))) return fail(res, 'Too many chat requests. Try again in a minute.', 429);

  const normalized = normalizeMessages(req.body?.messages);
  if (normalized.error) return fail(res, normalized.error);

  try {
    const messages = [
      { role: 'system', content: buildSystemPrompt() },
      ...normalized.messages.slice(-8)
    ];

    for (const candidate of candidateModels(model)) {
      const result = await requestOpenRouter({ apiKey, model: candidate, messages });
      if (result.status === 401) return fail(res, 'OpenRouter API key is not authorized', 503);
      if (result.ok && result.message) {
        const parsed = parseAssistantActionResponse(result.message);
        return res.json({
          success: true,
          data: {
            message: parsed.message,
            actions: parsed.actions,
            model: candidate
          }
        });
      }
    }

    return fail(res, 'AI assistant is unavailable right now', 502);
  } catch (error) {
    return fail(res, 'AI assistant is unavailable right now', 502);
  }
});

module.exports = router;
