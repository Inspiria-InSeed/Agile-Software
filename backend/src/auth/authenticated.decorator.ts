import { SetMetadata } from '@nestjs/common';

export const AUTHENTICATED_ROUTE = 'auth:authenticated';

// Use only for operations involving the authenticated user's own account.
export const Authenticated = () => SetMetadata(AUTHENTICATED_ROUTE, true);
