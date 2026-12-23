import type { Prisma } from '../generated/prisma/client';

// Only public team/member summaries are returned; credentials and private
// account fields are never included. Active-project availability is derived.
export const TEAM_SUMMARY_SELECT = {
  id: true,
  name: true,
  description: true,
  leaderId: true,
  createdAt: true,
  updatedAt: true,
  leader: { select: { id: true, name: true } },
  memberships: {
    orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
    take: 3,
    select: { user: { select: { id: true, name: true } } },
  },
  projects: {
    where: { archivedAt: null },
    take: 1,
    select: { id: true, key: true, title: true },
  },
  _count: { select: { memberships: true } },
} satisfies Prisma.TeamSelect;

type TeamSummaryRow = Prisma.TeamGetPayload<{ select: typeof TEAM_SUMMARY_SELECT }>;

export function toTeamSummary(row: TeamSummaryRow) {
  const { memberships, projects, _count, ...team } = row;
  const activeProject = projects[0] ?? null;
  return {
    ...team,
    memberCount: _count.memberships,
    memberPreview: memberships.map((membership) => membership.user),
    activeProject,
    availability: activeProject ? 'OCCUPIED' as const : 'FREE' as const,
  };
}

// Team details include all membership records, not just the three previews.
export const TEAM_DETAILS_SELECT = {
  ...TEAM_SUMMARY_SELECT,
  memberships: {
    orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      userId: true,
      joinedAt: true,
      user: { select: { id: true, name: true, status: true } },
    },
  },
} satisfies Prisma.TeamSelect;

type TeamDetailsRow = Prisma.TeamGetPayload<{ select: typeof TEAM_DETAILS_SELECT }>;

export function toTeamDetails(row: TeamDetailsRow) {
  const { memberships, projects, _count, ...team } = row;
  const activeProject = projects[0] ?? null;
  return {
    ...team,
    memberCount: _count.memberships,
    members: memberships.map((member) => ({
      ...member,
      role: team.leaderId === member.userId ? 'LEADER' as const : 'MEMBER' as const,
    })),
    activeProject,
    availability: activeProject ? 'OCCUPIED' as const : 'FREE' as const,
  };
}
