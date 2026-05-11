const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

export function normalizeExternalUrl(value) {
  const text = String(value || '').trim();
  if (!text) return '';

  try {
    const url = new URL(text);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return '';
    return url.href;
  } catch (error) {
    return '';
  }
}

export function safeExternalUrl(value) {
  return normalizeExternalUrl(value) || null;
}

export function hasSafeExternalUrl(value) {
  return Boolean(normalizeExternalUrl(value));
}
