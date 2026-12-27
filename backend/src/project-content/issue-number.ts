import type { Prisma } from '../generated/prisma/client';

// Stories and future tasks share a single sequence per project.
// The atomic upsert serializes increments and also handles pre-existing issues.
export async function allocateIssueNumber(
  tx: Prisma.TransactionClient,
  projectId: string,
) {
  const [counter] = await tx.$queryRaw<{ issueNumber: number }[]>`
    INSERT INTO project_issue_counters (project_id, last_number)
    VALUES (
      ${projectId}::uuid,
      (SELECT COALESCE(MAX(issue_number), 0) + 1 FROM issues
       WHERE project_id = ${projectId}::uuid)
    )
    ON CONFLICT (project_id) DO UPDATE
    SET last_number = GREATEST(project_issue_counters.last_number + 1, EXCLUDED.last_number)
    RETURNING last_number AS "issueNumber"
  `;
  if (!counter) throw new Error('Issue number allocation failed');
  return counter.issueNumber;
}

export function issueKey(projectKey: string, issueNumber: number) {
  return `${projectKey}-${String(issueNumber).padStart(3, '0')}`;
}
