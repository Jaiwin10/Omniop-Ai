/**
 * Where the web server reaches the API: API_INTERNAL_URL, or a private host name and port
 * (Render gives the API's private host name to the web service), or the local API.
 * Used at build time by the /api rewrite and at run time by server components.
 */
export function apiBaseUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.API_INTERNAL_URL) return env.API_INTERNAL_URL;
  if (env.API_INTERNAL_HOST)
    return `http://${env.API_INTERNAL_HOST}:${env.API_INTERNAL_PORT ?? '4000'}`;
  return 'http://127.0.0.1:4000';
}
