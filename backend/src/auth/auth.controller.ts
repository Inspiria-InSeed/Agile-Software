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
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiConflictResponse,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register a student using Google authentication',
  })
  @ApiCreatedResponse({
    description: 'Student account created successfully',
  })
  @ApiBadRequestResponse({
    description: 'Invalid request body',
  })
  @ApiUnauthorizedResponse({
    description: 'Invalid or expired Google ID token',
  })
  @ApiForbiddenResponse({
    description: 'Unauthorized Google account',
  })
  @ApiConflictResponse({
    description: 'Account already exists',
  })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }
}