
from psycopg.rows import dict_row


# Fetch project issues with their assigned developers
# and current sprint information.

FETCH_PROJECT_ISSUES_QUERY = """
SELECT
    i.issue_number AS task_id,
    i.title AS task_name,
    u.name AS assigned_to,
    COALESCE(s.name, 'Backlog') AS sprint,
    i.status AS status,
    i.priority AS priority,
    i.story_points AS story_points,
    i.due_date AS due_date,
    i.type AS issue_type

FROM projects p

JOIN issues i
    ON i.project_id = p.id

LEFT JOIN users u
    ON u.id = i.assignee_id

LEFT JOIN sprint_issues si
    ON si.issue_id = i.id
    AND si.removed_at IS NULL

LEFT JOIN sprints s
    ON s.id = si.sprint_id

WHERE
    p.id = %s
    AND p.archived_at IS NULL
    AND i.archived_at IS NULL

ORDER BY i.issue_number;
"""


def fetch_project_issues(connection, project_id):
    """
    Fetches issues belonging to one project.

    Parameters:
        connection: Active PostgreSQL connection
        project_id: UUID of the required project

    Returns:
        List of dictionaries containing issue information.
    """

    if not project_id:
        raise ValueError("Project ID is required.")

    with connection.cursor(row_factory=dict_row) as cursor:

        cursor.execute(
            FETCH_PROJECT_ISSUES_QUERY,
            (project_id,)
        )

        records = cursor.fetchall()

    return records


if __name__ == "__main__":

    print("PostgreSQL query module loaded successfully.")

    print("Available query:")
    print("FETCH_PROJECT_ISSUES_QUERY")

    print("\nAvailable function:")
    print("fetch_project_issues()")
