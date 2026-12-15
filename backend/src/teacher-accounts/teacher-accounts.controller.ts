/**
 * FILE GUIDE
 * Teacher administration HTTP routes. Uses the existing login-access JWT strategy,
 * TeacherRoleGuard, Swagger Bearer authorization and the service for operations. Supplies
 * Argon2id hashing when creating an account.
 */

import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import argon2 from 'argon2';
import { ApiBearerAuth, ApiQuery, ApiBody } from '@nestjs/swagger';
import type { Request } from 'express';
import type { VerifiedAccessIdentity, } from '../auth/access-token-verification.service';
import {
  CreateAccountDto,
  ListAccountsQueryDto,
  UpdateAccountRoleDto,
  UpdateAccountStatusDto,
} from './dto/teacher-account.dto';
import { TeacherRoleGuard, } from './guards/teacher-role.guard';
import { TeacherAccountsService, } from './teacher-accounts.service';

type AuthenticatedRequest = Request & {
  user: VerifiedAccessIdentity;
};

@Controller('teacher/accounts')
@UseGuards(AuthGuard('login-access'), TeacherRoleGuard)
@ApiBearerAuth('access-token')
export class TeacherAccountsController {

  constructor(private readonly teacherAccountsService: TeacherAccountsService) { }

  // GET /api/teacher/accounts: pass optional filters and pagination to the service.
  @Get()
  @ApiQuery({
    name: 'role',
    required: false,
    enum: ['STUDENT', 'TEACHER'],
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['PENDING', 'ACTIVE', 'SUSPENDED'],
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Search by name or email',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      default: 1,
    },
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: 100,
      default: 20,
    },
  })
  listAccounts(
    @Query() query: ListAccountsQueryDto
  ) {
    return this.teacherAccountsService.listAccounts(query);
  }

  // GET /api/teacher/accounts/:id: validate the UUID and retrieve one account.
  @Get(':id')
  getAccountById(
    @Param('id', new ParseUUIDPipe()) id: string
  ) {
    return this.teacherAccountsService.getAccountById(id);
  }

  // POST /api/teacher/accounts: pass the acting Teacher ID, validated data and
  // password-hashing callback.
  @Post()
  @ApiBody({ type: CreateAccountDto })
  createAccount(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateAccountDto
  ) {
    return this.teacherAccountsService.createAccount(req.user.userId, dto, (password: string) => argon2.hash(password, {
      type: argon2.argon2id,
    }));
  }

  // PATCH /api/teacher/accounts/:id/status: pass the acting Teacher and target IDs for
  // status management.
  @Patch(':id/status')
  updateAccountStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAccountStatusDto
  ) {
    return this.teacherAccountsService.updateAccountStatus(req.user.userId, id, dto);
  }

  // PATCH /api/teacher/accounts/:id/role: pass the acting Teacher and target IDs for role
  // management.
  @Patch(':id/role')
  updateAccountRole(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAccountRoleDto
  ) {
    return this.teacherAccountsService.updateAccountRole(req.user.userId, id, dto);
  }
}
