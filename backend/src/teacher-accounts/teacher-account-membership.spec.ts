import { TeacherAccountsService } from './teacher-accounts.service';
import { GlobalRole, UserStatus } from './dto/teacher-account.dto';
import type { PrismaService } from '../prisma/prisma.service';

describe('Account changes preserve team membership rules', () => {
  function fixture({ member = false, leader = false } = {}) {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'student', global_role: 'STUDENT', status: 'ACTIVE' }]),
      teamMembership: { findUnique: jest.fn().mockResolvedValue(member ? { id: 'membership' } : null) },
      team: { findFirst: jest.fn().mockResolvedValue(leader ? { id: 'team' } : null) },
      user: { update: jest.fn().mockResolvedValue({ id: 'student' }) },
      authSession: { updateMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const prisma = { $transaction: (callback: (value: typeof tx) => unknown) => callback(tx) };
    return { service: new TeacherAccountsService(prisma as unknown as PrismaService), tx };
  }

  it('rejects promotion of an existing team member', async () => {
    const { service, tx } = fixture({ member: true });
    await expect(service.updateAccountRole('teacher', 'student', { globalRole: GlobalRole.TEACHER })).rejects.toThrow('Remove this student from their team');
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('allows promotion after team removal', async () => {
    const { service, tx } = fixture();
    await service.updateAccountRole('teacher', 'student', { globalRole: GlobalRole.TEACHER });
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: { globalRole: 'TEACHER' } }));
  });

  it('requires a replacement before suspending a team leader', async () => {
    const { service, tx } = fixture({ leader: true });
    await expect(service.updateAccountStatus('teacher', 'student', { status: UserStatus.SUSPENDED })).rejects.toThrow('Appoint a replacement team leader');
    expect(tx.authSession.updateMany).not.toHaveBeenCalled();
  });

  it('still suspends and revokes sessions for an ordinary team member', async () => {
    const { service, tx } = fixture({ member: true });
    await service.updateAccountStatus('teacher', 'student', { status: UserStatus.SUSPENDED });
    expect(tx.authSession.updateMany).toHaveBeenCalled();
  });
});
