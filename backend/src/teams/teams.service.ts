import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTeamDto } from './dto/create-team.dto';
import { AddStudentsDto } from './dto/add-students.dto';
import { AppointLeaderDto } from './dto/appoint-leader.dto';
import { ListTeamsQueryDto } from './dto/list-teams-query.dto';
import { TEAM_DETAILS_SELECT, TEAM_SUMMARY_SELECT, toTeamDetails, toTeamSummary } from './team-view';
import { TeamScopeService } from '../auth/team-scope.service';

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teamScope: TeamScopeService,
  ) {}

  async listTeams(query: ListTeamsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip) || skip > 2147483647) {
      throw new BadRequestException('Page number is too large');
    }

    const where: Prisma.TeamWhereInput = {};
    if (query.search) {
      where.name = { contains: query.search, mode: 'insensitive' };
    }
    if (query.availability === 'FREE') {
      where.projects = { none: { archivedAt: null } };
    } else if (query.availability === 'OCCUPIED') {
      where.projects = { some: { archivedAt: null } };
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.team.findMany({
        where,
        select: TEAM_SUMMARY_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.team.count({ where }),
    ], { isolationLevel: 'RepeatableRead' });

    return { items: rows.map(toTeamSummary), total, page, limit };
  }

  async getTeamDetails(userId: string, teamId: string) {
    const visibility = await this.teamScope.teamReadFilter(userId);
    const team = await this.prisma.team.findFirst({
      where: { AND: [{ id: teamId }, visibility] },
      select: TEAM_DETAILS_SELECT,
    });
    if (!team) {
      throw new NotFoundException('Resource not found');
    }
    return toTeamDetails(team);
  }

  async createTeam(actorId: string, dto: CreateTeamDto) {
    return this.prisma.$transaction(
      (tx) => this.createTeamInTransaction(tx, actorId, dto),
      { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 },
    );
  }

  // Shared so create-and-assign can use one atomic transaction later.
  async createTeamInTransaction(
    tx: Prisma.TransactionClient,
    actorId: string,
    dto: CreateTeamDto,
  ) {
    const studentIds = dto.studentIds ?? [];
    await this.requireAvailableStudents(tx, studentIds);

    const team = await tx.team.create({
      data: { name: dto.name, leaderId: null },
    });

    if (studentIds.length > 0) {
      await this.insertMemberships(tx, team.id, studentIds);
    }

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'TEAM_CREATED',
        targetType: 'TEAM',
        targetId: team.id,
        metadata: { name: team.name, studentIds },
      },
    });

    return {
      ...team,
      memberCount: studentIds.length,
      availability: 'FREE' as const,
      activeProject: null,
    };
  }

  // All membership changes serialize on the team row, including leader changes.
  private async lockTeam(tx: Prisma.TransactionClient, teamId: string) {
    const rows = await tx.$queryRaw<{ id: string; leaderId: string | null }[]>`
      SELECT id, leader_id AS "leaderId"
      FROM teams
      WHERE id = ${teamId}::uuid
      FOR UPDATE
    `;
    if (!rows[0]) throw new NotFoundException('Resource not found');
    return rows[0];
  }

  async addStudents(actorId: string, teamId: string, dto: AddStudentsDto) {
    return this.prisma.$transaction(async (tx) => {
      const team = await this.lockTeam(tx, teamId);
      const studentIds = dto.studentIds;
      await this.requireAvailableStudents(tx, studentIds);
      await this.insertMemberships(tx, team.id, studentIds);

      await tx.auditLog.create({
        data: {
          actorId, action: 'TEAM_MEMBERS_ADDED', targetType: 'TEAM',
          targetId: team.id, metadata: { studentIds },
        },
      });
      return { teamId: team.id, addedStudentIds: studentIds };
    }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 });
  }

  async removeStudent(actorId: string, teamId: string, studentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const team = await this.lockTeam(tx, teamId);
      const userId = studentId.toLowerCase();

      // Task assignment and claiming take a shared lock on the same team.
      const open = await tx.issue.count({
        where: {
          assigneeId: userId, type: 'TASK', status: { not: 'DONE' }, archivedAt: null,
          project: { owningTeamId: team.id, archivedAt: null },
        },
      });
      if (open > 0) {
        throw new ConflictException(
          `This member has ${open} unfinished task${open === 1 ? '' : 's'}. Ask the team leader to reassign the work before removing them.`,
        );
      }

      const deleted = await tx.teamMembership.deleteMany({
        where: { teamId: team.id, userId },
      });
      if (deleted.count !== 1) throw new NotFoundException('Team member not found');

      // Removing an appointed leader also clears the authoritative appointment.
      const leaderRemoved = team.leaderId === userId;
      if (leaderRemoved) {
        await tx.team.update({ where: { id: team.id }, data: { leaderId: null } });
      }

      await tx.auditLog.create({
        data: {
          actorId, action: 'TEAM_MEMBER_REMOVED', targetType: 'TEAM',
          targetId: team.id, metadata: { studentId: userId, leaderRemoved },
        },
      });
    }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 });
  }

  async appointLeader(actorId: string, teamId: string, dto: AppointLeaderDto) {
    return this.prisma.$transaction(async (tx) => {
      const team = await this.lockTeam(tx, teamId);
      const studentId = dto.studentId;
      const membership = await tx.teamMembership.findUnique({
        where: { teamId_userId: { teamId: team.id, userId: studentId } },
        select: { id: true },
      });
      if (!membership) {
        throw new BadRequestException('The leader must already be a member of this team');
      }
      await this.requireActiveStudents(tx, [studentId]);

      // Keep the membership role consistent with the authoritative team leaderId.
      // This also removes any stale leader role left by previous appointments.
      await tx.teamMembership.updateMany({
        where: { teamId: team.id, role: 'LEADER', userId: { not: studentId } },
        data: { role: 'MEMBER' },
      });
      await tx.teamMembership.update({
        where: { teamId_userId: { teamId: team.id, userId: studentId } },
        data: { role: 'LEADER' },
      });
      await tx.team.update({
        where: { id: team.id },
        data: { leaderId: studentId },
      });

      await tx.auditLog.create({
        data: {
          actorId, action: 'TEAM_LEADER_APPOINTED', targetType: 'TEAM',
          targetId: team.id,
          metadata: { previousLeaderId: team.leaderId, leaderId: studentId },
        },
      });
      return { teamId: team.id, leaderId: studentId };
    }, { isolationLevel: 'ReadCommitted', maxWait: 10000, timeout: 10000 });
  }

  // Reuse the account locks for creation, create-and-assign and member additions.
  // A membership in any team (including a free team) makes a student unavailable.
  private async requireAvailableStudents(
    tx: Prisma.TransactionClient,
    studentIds: string[],
  ): Promise<void> {
    await this.requireActiveStudents(tx, studentIds);
    if (studentIds.length === 0) return;

    const existing = await tx.teamMembership.findMany({
      where: { userId: { in: studentIds } },
      select: { userId: true },
    });
    if (existing.length > 0) {
      throw new ConflictException('One or more students already belong to a team');
    }
  }

  // The unique database index is the final safeguard against competing writes.
  private async insertMemberships(
    tx: Prisma.TransactionClient,
    teamId: string,
    studentIds: string[],
  ): Promise<void> {
    await tx.teamMembership.createMany({
      data: studentIds.map((userId) => ({ teamId, userId, role: 'MEMBER' })),
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('One or more students already belong to a team');
      }
      throw error;
    });
  }

  // Lock selected accounts in a stable order so a concurrent role/status
  // change cannot invalidate the students while the operation is running.
  private async requireActiveStudents(
    tx: Prisma.TransactionClient,
    studentIds: string[],
  ): Promise<void> {
    if (studentIds.length === 0) return;
    const ids = studentIds.map((id) => Prisma.sql`${id}::uuid`);
    const users = await tx.$queryRaw<{
      id: string;
      globalRole: string;
      status: string;
    }[]>`
      SELECT id, global_role AS "globalRole", status
      FROM users
      WHERE id IN (${Prisma.join(ids)})
      ORDER BY id
      FOR UPDATE
    `;

    if (users.length !== studentIds.length ||
      users.some((user) => user.globalRole !== 'STUDENT' || user.status !== 'ACTIVE')) {
      throw new BadRequestException('All selected accounts must be active students');
    }
  }
}
