const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

function normalizeExternalUrl(value) {
  const text = String(value || '').trim();
  if (!text) return null;

  try {
    const url = new URL(text);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
    return url.href;
  } catch (error) {
    return null;
  }
}

function validateOptionalUrl(value, field) {
  if (value === undefined || value === null || value === '') return { value: null };
  const normalized = normalizeExternalUrl(value);
  if (!normalized) return { error: `${field} must be a valid http or https URL` };
  return { value: normalized };
}

function normalizeUrlList(value) {
  const input = Array.isArray(value) ? value : [];
  return [...new Set(input.map(normalizeExternalUrl).filter(Boolean))];
}

module.exports = {
  normalizeExternalUrl,
  normalizeUrlList,
  validateOptionalUrl
};
