# Security

## Section 1: login token is stored
The JWT is stored in an httpOnly cookie (hms_token) set by the API, with SameSite=Lax. JavaScript cannot read it, so an XSS script cannot steal the token. SameSite=Lax stops other sites from sending POST/PATCH/DELETE requests with the cookie (CSRF). The trade-off: the cookie is sent automatically, so GET routes must never change data.

## Section 2: Check
- Passwords hashed: using bcrypt, 10 rounds. 
- Passwords hash never sent to the browser: PUBLIC_FIELDS
- Token stored safely: httpOnly + SameSite = Lax cookie.
- Every route needs login unless have public.
- Roles checked on the API: Global RolesGuard + @Roles
- IDOR: User id comes from the cookie. Test "IDOR fix"

## Section 3: re-run the checks
### API
- cd api
- npm run test:e2e
- npm audit

### Web
- cd web
- npx vitest run
- npm audit
