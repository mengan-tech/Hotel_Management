import { SetMetadata } from '@nestjs/common';
import type { Role } from '@prisma/client';

export const ROLES = 'roles';

// @Roles('MANAGER') or @Roles('RECEPTIONIST', 'MANAGER') on a route or a whole controller.
// No @Roles() = any logged-in user.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
