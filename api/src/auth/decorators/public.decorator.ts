import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

// Put @Public() on a route that anyone may call without logging in.
// Every other route needs a login (the AuthGuard is global).
export const Public = () => SetMetadata(IS_PUBLIC, true);
