import type { TeamMember } from '../../types'

export const memberInitials = (name: string) =>
  name.trim().split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase()

// Leader first, then the signed-in user, then API order. The API sends no teammate
// emails, so only the signed-in user's own email (from the session) can be shown.
export function teamRows(members: TeamMember[], me: { id: string; email: string }, query: string) {
  const needle = query.trim().toLowerCase()
  const rank = (member: TeamMember) => (member.isLeader ? 0 : member.id === me.id ? 1 : 2)
  return members
    .map((member) => ({
      id: member.id,
      name: member.name,
      email: member.email || (member.id === me.id ? me.email : ''),
      isLeader: Boolean(member.isLeader),
      isMe: member.id === me.id,
      rank: rank(member),
    }))
    .sort((a, b) => a.rank - b.rank)
    .filter((row) => `${row.name} ${row.email}`.toLowerCase().includes(needle))
}
