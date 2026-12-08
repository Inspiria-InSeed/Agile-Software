import {
  Controller,
  Post,
  Body,
  Headers,
  Header,
  Res,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiOkResponse,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import type { Response } from 'express';
import { LoginService } from './login.service';
import {
  AuthRateLimitGuard,
} from './auth-rate-limit.guard';
import {
  AuthOriginGuard,
} from './auth-origin.guard';
import { LoginDto } from './dto/login.dto';
import {
  GoogleIdTokenDto,
} from './dto/google-id-token.dto';
import type {
  CreatedLoginSession,
  LoginResponse,
} from './session.service';
import type {
  GoogleLinkResponse,
} from './google-link.service';

export const REFRESH_COOKIE_NAME =
  'refresh_token';

export const REFRESH_COOKIE_PATH =
  '/api/auth';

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
  constructor(
    private readonly loginService: LoginService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Authenticate using email and password',
  })
  @ApiOkResponse({
    description:
      'Access token and account details. Refresh token is delivered through an HttpOnly cookie.',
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
    @Res({ passthrough: true })
    response: Response,
  ): Promise<LoginResponse> {
    const result =
      await this.loginService.loginWithPassword(dto);

    return this.deliverCredentials(
      response,
      result,
    );
  }

  @Post('login/google')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Authenticate an existing linked Google account',
  })
  @ApiOkResponse({
    description:
      'Access token and account details. Refresh token is delivered through an HttpOnly cookie.',
  })
  async loginWithGoogle(
    @Body() dto: GoogleIdTokenDto,
    @Res({ passthrough: true })
    response: Response,
  ): Promise<LoginResponse> {
    const result =
      await this.loginService.loginWithGoogle(dto);

    return this.deliverCredentials(
      response,
      result,
    );
  }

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
    @Headers('authorization')
    authorization: string | undefined,
    @Body() dto: GoogleIdTokenDto,
  ): Promise<GoogleLinkResponse> {
    return this.loginService.linkGoogleAccount(
      authorization,
      dto,
    );
  }

  private deliverCredentials(
    response: Response,
    result: CreatedLoginSession,
  ): LoginResponse {
    response.cookie(
      REFRESH_COOKIE_NAME,
      result.refreshToken,
      {
        httpOnly: true,
        secure:
          process.env.NODE_ENV !== 'development',
        sameSite: 'strict',
        path: REFRESH_COOKIE_PATH,
        expires: result.refreshExpiresAt,
      },
    );

    // Never serialize the internal session result.
    return result.response;
  }
}