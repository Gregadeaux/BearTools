/** `npm run dev` needs no sign-in, so nobody needs an account to build an app. Set AUTH_IN_DEV=1 to work on sign-in itself. */
export function isAuthOff(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.AUTH_IN_DEV;
}
