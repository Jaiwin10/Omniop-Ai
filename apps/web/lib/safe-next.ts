/**
 * Where to go after signing in: only a path on this site. Anything else (another site,
 * protocol-relative or backslash tricks, javascript: URLs) goes home instead.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value?.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  return value;
}
