import { SetMetadata } from '@nestjs/common';

export const LOGIN_ENTRY = 'auth:login-entry';

// Keep the existing IP and origin checks ahead of JWT authentication.
export const LoginEntry = () => SetMetadata(LOGIN_ENTRY, true);
