/**
 * FILE GUIDE
 * Receives registration, OTP verification and resend requests. Delegates business logic to
 * registration services and documents the HTTP responses for Swagger.
 */

import { Public } from './public.decorator';
import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiServiceUnavailableResponse,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ManualRegisterDto } from './dto/manual-register.dto';
import { VerifyRegistrationDto } from './dto/verify-registration.dto';
import { ResendRegistrationDto } from './dto/resend-registration.dto';
import { RegistrationService } from './registration.service';
import { RegistrationResendService } from './registration-resend.service';
import { RegistrationRateLimitGuard } from './registration-rate-limit.guard';
import type { RegistrationInitiationResponse, } from './registration.service';

@ApiTags('Authentication')
@Controller('auth')
@UseGuards(RegistrationRateLimitGuard)
export class RegistrationController {

  constructor(
    private readonly registrationService: RegistrationService,
    private readonly resendService: RegistrationResendService
  ) { }
  // T012.07 — Initiate student registration.
  // T012.11 — Enforce registration rate limits.

  // Begin registration; the response contains the temporary registration ID, not a
  // logged-in session.
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Initiate student registration',
    description: 'Validate registration details and send an email verification code.',
  })
  @ApiAcceptedResponse({
    description: 'Verification code sent',
    schema: {
      type: 'object',
      required: [
        'message',
        'registrationId',
        'expiresIn',
      ],
      properties: {
        message: {
          type: 'string',
          example: 'Verification code sent',
        },
        registrationId: {
          type: 'string',
          format: 'uuid',
          example: '550e8400-e29b-41d4-a716-446655440000',
        },
        expiresIn: {
          type: 'integer',
          example: 600,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid registration details',
  })
  @ApiConflictResponse({
    description: 'Account or registration request already exists',
  })
  @ApiTooManyRequestsResponse({
    description: 'Registration request rate limit reached',
  })
  @ApiServiceUnavailableResponse({
    description: 'Verification email could not be sent',
  })
  register(
    @Body() dto: ManualRegisterDto
  ): Promise<RegistrationInitiationResponse> {
    return this.registrationService.initiateRegistration(dto);
  }
  // T012.08 — Verify OTP and create student account.
  // T012.11 — Enforce verification request rate limits.

  // Verify the submitted OTP and return the created account.
  @Public()
  @Post('register/verify')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Verify registration OTP and create student account',
    description: 'Verify the email verification code and activate the student account.',
  })
  @ApiCreatedResponse({
    description: 'Student account created successfully',
    schema: {
      type: 'object',
      required: [
        'id',
        'name',
        'email',
        'globalRole',
        'status',
        'createdAt',
      ],
      properties: {
        id: {
          type: 'string',
          format: 'uuid',
        },
        name: {
          type: 'string',
          example: 'Test Student',
        },
        email: {
          type: 'string',
          example: 'student@inspiria.edu.in',
        },
        globalRole: {
          type: 'string',
          enum: ['STUDENT'],
        },
        status: {
          type: 'string',
          enum: ['ACTIVE'],
        },
        createdAt: {
          type: 'string',
          format: 'date-time',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid, expired or exhausted verification code',
  })
  @ApiConflictResponse({
    description: 'An account with this email already exists',
  })
  @ApiTooManyRequestsResponse({
    description: 'Registration request rate limit reached',
  })
  verify(
    @Body() dto: VerifyRegistrationDto
  ) {
    return this.registrationService.verifyRegistration(dto);
  }
  // T012.09 — Resend registration OTP.
  // T012.11 — Enforce durable rolling-window rate limits.

  // Request a replacement verification code for an existing challenge.
  @Public()
  @Post('register/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Resend registration verification code',
    description: 'Replace the previous OTP and send a new verification code.',
  })
  @ApiAcceptedResponse({
    description: 'Verification code sent',
    schema: {
      type: 'object',
      required: [
        'message',
        'registrationId',
        'expiresIn',
      ],
      properties: {
        message: {
          type: 'string',
          example: 'Verification code sent',
        },
        registrationId: {
          type: 'string',
          format: 'uuid',
          example: '550e8400-e29b-41d4-a716-446655440000',
        },
        expiresIn: {
          type: 'integer',
          example: 600,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid or exhausted registration challenge',
  })
  @ApiConflictResponse({
    description: 'An account with this email already exists',
  })
  @ApiTooManyRequestsResponse({
    description: 'Registration request rate limit, resend cooldown or verification email send limit reached',
  })
  @ApiServiceUnavailableResponse({
    description: 'Verification email could not be sent',
  })
  resend(
    @Body() dto: ResendRegistrationDto
  ): Promise<RegistrationInitiationResponse> {
    return this.resendService.resendRegistration(dto);
  }
}
