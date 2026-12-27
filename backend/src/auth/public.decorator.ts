import { SetMetadata } from '@nestjs/common';

export const PUBLIC_ROUTE = 'auth:public';

// Only explicitly public operations bypass access-token authentication.
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
