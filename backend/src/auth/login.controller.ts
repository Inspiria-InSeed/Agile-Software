/**
 * FILE GUIDE
 * HTTP interface for password/Google login, Google linking, refresh, logout and logout-all.
 * Swagger decorators describe the contract; guards enforce access and the controller
 * manages refresh cookies.
 */

import {
  Controller,
  Post,
  Body,
  Headers,
  Header,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiNoContentResponse,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import type { CookieOptions, Request, Response } from 'express';
import { LoginService } from './login.service';
import { AuthRateLimitGuard, } from './auth-rate-limit.guard';
import { AuthOriginGuard, } from './auth-origin.guard';
import { LoginDto } from './dto/login.dto';
import { GoogleIdTokenDto, } from './dto/google-id-token.dto';
import type {
  CreatedLoginSession,
  LoginResponse,
} from './session.service';
import type { GoogleLinkResponse, } from './google-link.service';
import type { VerifiedAccessIdentity, } from './access-token-verification.service';

export const REFRESH_COOKIE_NAME = 'refresh_token';

export const REFRESH_COOKIE_PATH = '/api/auth';

@ApiTags('Authentication')
@ApiResponse({
  status: 400,
  description: 'Invalid request',
})
@ApiResponse({
  status: 401,
  description: 'Invalid authentication credentials',
})
@ApiResponse({
  status: 429,
  description: 'Too many authentication requests',
})
@Controller('auth')
@UseGuards(AuthRateLimitGuard, AuthOriginGuard)
export class LoginController {

  constructor(private readonly loginService: LoginService) { }

  // Receive email and password, then deliver the access token and refresh cookie.
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Authenticate using email and password',
  })
  @ApiOkResponse({
    description: 'Access token and account details. Refresh token is delivered through an HttpOnly cookie.',
    schema: {
      example: {
        accessToken: '<access-token>',
        tokenType: 'Bearer',
        expiresIn: 900,
        user: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Test Student',
          email: 'student@inspiria.edu.in',
          globalRole: 'STUDENT',
          status: 'ACTIVE',
        },
      },
    },
  })
  async loginWithPassword(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response
  ): Promise<LoginResponse> {
    const result = await this.loginService.loginWithPassword(dto);
    return this.deliverCredentials(response, result);
  }

  // Receive a Google ID token and deliver credentials for an existing linked account.
  @Post('login/google')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Authenticate an existing linked Google account',
  })
  @ApiOkResponse({
    description: 'Access token and account details. Refresh token is delivered through an HttpOnly cookie.',
  })
  async loginWithGoogle(
    @Body() dto: GoogleIdTokenDto,
    @Res({ passthrough: true }) response: Response
  ): Promise<LoginResponse> {
    const result = await this.loginService.loginWithGoogle(dto);
    return this.deliverCredentials(response, result);
  }

  // Link the verified Google identity to the current authenticated account.
  @Post('google/link')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseGuards(AuthGuard('login-access'))
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Link Google to the authenticated account',
  })
  @ApiOkResponse({
    schema: {
      example: {
        googleLinked: true,
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Google account cannot be linked',
  })
  @ApiResponse({
    status: 409,
    description: 'Conflicting Google account link',
  })
  async linkGoogleAccount(
    @Headers('authorization') authorization: string | undefined,
    @Body() dto: GoogleIdTokenDto
  ): Promise<GoogleLinkResponse> {
    return this.loginService.linkGoogleAccount(authorization, dto);
  }
  // T014: rotate the refresh token.

  // Read the refresh cookie and rotate the session credentials. Clear invalid cookies on
  // authentication failure.
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('application/json')
  @ApiBody({
    required: true,
    schema: {
      type: 'object',
      properties: {},
      example: {},
    },
  })
  @ApiOperation({
    summary: 'Rotate the refresh token and issue a new access token',
  })
  @ApiOkResponse({
    description: 'Access token and account details. The rotated refresh token is delivered through an HttpOnly cookie.',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<LoginResponse> {
    let result: CreatedLoginSession;
    try {
      result = await this.loginService.refresh(this.readRefreshCookie(request));
    }
    catch (error) {
      // A rejected refresh token is useless: remove it from the
      // browser (Decision 3). Other errors keep the cookie,
      // because the token may still be valid.
      if (error instanceof UnauthorizedException) {
        this.clearRefreshCookie(response);
      }
      throw error;
    }
    return this.deliverCredentials(response, result);
  }
  // T014: end the current session.

  // End the session represented by the refresh cookie and clear that cookie.
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('application/json')
  @ApiBody({
    required: true,
    schema: {
      type: 'object',
      properties: {},
      example: {},
    },
  })
  @ApiOperation({
    summary: 'End the current session and clear the refresh token cookie',
  })
  @ApiNoContentResponse({
    description: 'Logged out. The refresh token cookie is cleared.',
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<void> {
    // Clear the cookie first, so the browser is logged out
    // even if revoking the session fails (Decision 7).
    this.clearRefreshCookie(response);
    await this.loginService.logout(this.readRefreshCookie(request));
  }
  // T014: end every session of the authenticated user.

  // Use the verified user identity to revoke every session belonging to this user.
  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('application/json')
  @ApiBody({
    required: true,
    schema: {
      type: 'object',
      properties: {},
      example: {},
    },
  })
  @UseGuards(AuthGuard('login-access'))
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'End every session of the authenticated user (logout of all devices)',
  })
  @ApiNoContentResponse({
    description: 'All sessions revoked. The refresh token cookie is cleared.',
  })
  async logoutAll(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<void> {
    // Clear this browser's cookie first, like logout.
    this.clearRefreshCookie(response);
    // The login-access guard has verified the access token and
    // put the identity on request.user. The user ID is never
    // taken from the request body.
    const identity = request.user as VerifiedAccessIdentity;
    await this.loginService.logoutAll(identity.userId);
  }
  // One place for the refresh cookie's settings. Setting and
  // clearing must use the same options, or the browser keeps
  // the old cookie.

  // Centralize refresh cookie security attributes and path.
  private refreshCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV !== 'development',
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
    };
  }

  // Put the refresh token in the cookie and return the public login response.
  private deliverCredentials(response: Response, result: CreatedLoginSession): LoginResponse {
    response.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
      ...this.refreshCookieOptions(),
      expires: result.refreshExpiresAt,
    });
    // Never serialize the internal session result.
    return result.response;
  }

  // Extract the refresh token from parsed request cookies.
  private readRefreshCookie(request: Request): string | undefined {
    // cookie-parser fills request.cookies; treat anything
    // other than a string as "no cookie".
    const value: unknown = request.cookies?.[REFRESH_COOKIE_NAME];
    return typeof value === 'string' ? value : undefined;
  }

  // Remove the refresh cookie using its configured attributes.
  private clearRefreshCookie(response: Response): void {
    // The name and options must match deliverCredentials,
    // or the browser will not delete the cookie.
    response.clearCookie(REFRESH_COOKIE_NAME, this.refreshCookieOptions());
  }
}
