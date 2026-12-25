/** Resolve the private NestJS origin at request time so production has no hidden localhost fallback. */
export function getBackendBaseUrl(): string {
  const value = process.env.API_BASE_URL?.trim();
  if (!value) {
    throw new Error('API_BASE_URL is required. Set it to the NestJS origin, for example http://localhost:4000.');
  }

  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
    if (url.pathname !== '/' || url.search || url.hash) throw new Error();
    return url.toString().replace(/\/$/, '');
  } catch {
    throw new Error('API_BASE_URL must be an absolute http:// or https:// URL.');
  }
}
