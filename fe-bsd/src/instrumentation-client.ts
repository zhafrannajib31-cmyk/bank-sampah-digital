/** Catat error klien tanpa mengirim data pribadi ke console/log hosting. */
function report(kind: 'error' | 'unhandledrejection', value: unknown): void {
  const text = (value instanceof Error ? value.message : String(value ?? ''))
    .replace(/["']?(password|kata\s*sandi|token|secret|accountNumber|noRekening)["']?\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[token]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(?:\+?62|0)(?:\D*\d){8,}/g, '[nomor]')
    .slice(0, 300);

  console.error(`[bsd-error][${kind}]`, text);
}

window.addEventListener('error', (event) => report('error', event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) =>
  report('unhandledrejection', event.reason),
);
