import type { CookieOptions } from 'express';

// Name of the cookie that holds the login token (JWT).
export const AUTH_COOKIE = 'hms_token';

// How long a login lasts: the JWT and the cookie expire together.
export const TOKEN_TTL_SECONDS = 60 * 60 * 24; // 1 day

// Cookie settings. These are the answer to the M3 "where is the token stored" question.
export function authCookieOptions(): CookieOptions {
  return {
    httpOnly: true, // JavaScript cannot read it -> an XSS script cannot steal the token
    sameSite: 'lax', // not sent on POST/PATCH/DELETE from another site -> blocks CSRF
    secure: process.env.NODE_ENV === 'production', // HTTPS only once deployed (M5)
    path: '/',
    maxAge: TOKEN_TTL_SECONDS * 1000, // milliseconds
  };
}

// To delete a cookie, the browser needs the same name, path and flags (but no maxAge).
export function clearCookieOptions(): CookieOptions {
  const options = authCookieOptions();
  delete options.maxAge;
  return options;
}
