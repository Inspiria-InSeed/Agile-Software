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
import type { Request } from 'express';
import {
  CreateAccountDto,
  ListAccountsQueryDto,
  UpdateAccountRoleDto,
  UpdateAccountStatusDto,
} from './dto/teacher-account.dto';
import {
  AuthenticatedUser,
  TeacherRoleGuard,
} from './guards/teacher-role.guard';
import { TeacherAccountsService } from './teacher-accounts.service';

type AuthenticatedRequest = Request & { user: AuthenticatedUser };

@Controller('teacher/accounts')
@UseGuards(AuthGuard('jwt'), TeacherRoleGuard)
export class TeacherAccountsController {
  constructor(
    private readonly teacherAccountsService: TeacherAccountsService,
  ) {}

  @Get()
  listAccounts(@Query() query: ListAccountsQueryDto) {
    return this.teacherAccountsService.listAccounts(query);
  }

  @Get(':id')
  getAccountById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.teacherAccountsService.getAccountById(id);
  }

  @Post()
  createAccount(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateAccountDto,
  ) {
    // Pass your project's existing password hashing helper from auth if password is supplied
    return this.teacherAccountsService.createAccount(req.user.id, dto);
  }

  @Patch(':id/status')
  updateAccountStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAccountStatusDto,
  ) {
    return this.teacherAccountsService.updateAccountStatus(
      req.user.id,
      id,
      dto,
    );
  }

  @Patch(':id/role')
  updateAccountRole(
    @Req() req: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAccountRoleDto,
  ) {
    return this.teacherAccountsService.updateAccountRole(
      req.user.id,
      id,
      dto,
    );
  }
}