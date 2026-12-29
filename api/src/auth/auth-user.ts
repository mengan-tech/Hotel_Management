import type { Role } from '@prisma/client';

// What is inside the JWT. "sub" (subject) is the standard name for the user id.
export interface JwtPayload {
  sub: number;
  role: Role;
}

// The logged-in user, as the AuthGuard puts it on the request.
export interface AuthUser {
  id: number;
  role: Role;
}
