/** Remembers which page to open after signing in. */
export const NEXT_COOKIE = "beartools-next";

/** Only a path on this site, so a crafted link can't send people elsewhere after signing in. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !/^\/(?![/\\])/.test(value) || /[\\\u0000-\u001f]/.test(value))
    return "/";
  return value;
}
