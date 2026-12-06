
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
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { ManualRegisterDto } from './dto/manual-register.dto';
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
    description: 'Account or registration request already exists',
  })
  @ApiServiceUnavailableResponse({
    description: 'Verification email could not be sent',
  })
  register(
    @Body() dto: ManualRegisterDto,
  ): Promise<RegistrationInitiationResponse> {
    return this.registrationService.initiateRegistration(
      dto,
    );
  }
}
