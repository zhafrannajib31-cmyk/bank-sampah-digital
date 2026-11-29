/** Menjaga data pribadi dan kredensial agar tidak ikut tertulis di log server. */
export function redactSensitive(value: unknown): string {
  const text =
    typeof value === 'string'
      ? value
      : value instanceof Error
        ? `${value.name}: ${value.message}`
        : safeStringify(value);

  return text
    .replace(
      /["']?(password|kata\s*sandi|token|secret|authorization|accountNumber|noRekening|cardNumber)["']?\s*[:=]\s*["']?[^,\s}"']+/gi,
      '$1=[redacted]',
    )
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[token]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(?:\+?62|0)(?:\D*\d){8,}/g, '[nomor]')
    .slice(0, 800);
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
