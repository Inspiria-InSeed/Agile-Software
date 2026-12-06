
import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { ManualRegisterDto } from './dto/manual-register.dto';
import { VerifyRegistrationDto } from './dto/verify-registration.dto';
import { RegistrationService } from './registration.service';
import type {
  RegistrationInitiationResponse,
} from './registration.service';

@ApiTags('Authentication')
@Controller('auth')
export class RegistrationController {
  constructor(
    private readonly registrationService: RegistrationService,
  ) {}

  // Initiate student registration.
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Initiate student registration',
    description:
      'Validate registration details and send an email verification code.',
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
          example:
            '550e8400-e29b-41d4-a716-446655440000',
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
    description:
      'Account or registration request already exists',
  })
  @ApiServiceUnavailableResponse({
    description:
      'Verification email could not be sent',
  })
  register(
    @Body() dto: ManualRegisterDto,
  ): Promise<RegistrationInitiationResponse> {
    return this.registrationService.initiateRegistration(
      dto,
    );
  }

  // Verify OTP and create student account.
  @Post('register/verify')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Verify registration OTP and create student account',
    description:
      'Verify the email verification code and activate the student account.',
  })
  @ApiCreatedResponse({
    description:
      'Student account created successfully',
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
    description:
      'Invalid, expired or exhausted verification code',
  })
  @ApiConflictResponse({
    description:
      'An account with this email already exists',
  })
  verify(@Body() dto: VerifyRegistrationDto) {
    return this.registrationService.verifyRegistration(
      dto,
    );
  }
}
