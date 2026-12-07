
from datetime import date


# -----------------------------------------
# 1. SPRINT PERFORMANCE ANALYSIS
# -----------------------------------------

def calculate_sprint_metrics(df):
    sprint_results = []

    if df.empty:
        return sprint_results

    for sprint in df["sprint"].dropna().unique():

        sprint_data = df[df["sprint"] == sprint]

        total_tasks = len(sprint_data)

        completed_data = sprint_data[
            sprint_data["status"] == "Completed"
        ]

        in_progress_data = sprint_data[
            sprint_data["status"] == "In Progress"
        ]

        pending_data = sprint_data[
            sprint_data["status"] == "Pending"
        ]

        completed_tasks = len(completed_data)
        in_progress_tasks = len(in_progress_data)
        pending_tasks = len(pending_data)

        total_story_points = int(
            sprint_data["story_points"].fillna(0).sum()
        )

        completed_story_points = int(
            completed_data["story_points"].fillna(0).sum()
        )

        completion_rate = (
            completed_tasks / total_tasks * 100
            if total_tasks else 0
        )

        story_point_completion_rate = (
            completed_story_points / total_story_points * 100
            if total_story_points else 0
        )

        sprint_results.append({
            "sprint": str(sprint),
            "total_tasks": int(total_tasks),
            "completed_tasks": int(completed_tasks),
            "in_progress_tasks": int(in_progress_tasks),
            "pending_tasks": int(pending_tasks),
            "completion_rate": round(completion_rate, 2),
            "total_story_points": total_story_points,
            "completed_story_points": completed_story_points,
            "story_point_completion_rate": round(
                story_point_completion_rate, 2
            )
        })

    return sprint_results


# -----------------------------------------
# 2. DEVELOPER WORKLOAD ANALYSIS
# -----------------------------------------

def calculate_developer_workload(df):
    workload_results = []

    if df.empty:
        return workload_results

    for developer in df["assigned_to"].dropna().unique():

        developer_data = df[
            df["assigned_to"] == developer
        ]

        workload_results.append({
            "developer": str(developer),
            "total_tasks": int(len(developer_data)),
            "completed_tasks": int(
                len(developer_data[
                    developer_data["status"] == "Completed"
                ])
            ),
            "pending_tasks": int(
                len(developer_data[
                    developer_data["status"] == "Pending"
                ])
            ),
            "in_progress_tasks": int(
                len(developer_data[
                    developer_data["status"] == "In Progress"
                ])
            )
        })

    return workload_results


# -----------------------------------------
# 3. PRIORITY ANALYSIS
# -----------------------------------------

def calculate_priority_analysis(df):
    priority_results = []

    if df.empty:
        return priority_results

    for priority in df["priority"].dropna().unique():

        priority_data = df[
            df["priority"] == priority
        ]

        priority_results.append({
            "priority": str(priority),
            "total_tasks": int(len(priority_data)),
            "completed_tasks": int(
                len(priority_data[
                    priority_data["status"] == "Completed"
                ])
            ),
            "pending_tasks": int(
                len(priority_data[
                    priority_data["status"] == "Pending"
                ])
            ),
            "in_progress_tasks": int(
                len(priority_data[
                    priority_data["status"] == "In Progress"
                ])
            )
        })

    return priority_results


# -----------------------------------------
# 4. OVERDUE TASK ANALYSIS
# -----------------------------------------

def calculate_overdue_tasks(df, today=None):

    if today is None:
        today = date.today()

    overdue_results = []

    if df.empty:
        return overdue_results

    for _, task in df.iterrows():

        due_date = task["due_date"]

        if due_date is None or str(due_date) == "NaT":
            continue

        if hasattr(due_date, "date"):
            due_date = due_date.date()

        if (
            due_date < today
            and task["status"] != "Completed"
        ):
            overdue_results.append({
                "task_id": int(task["task_id"]),
                "task_name": str(task["task_name"]),
                "assigned_to": str(task["assigned_to"]),
                "sprint": str(task["sprint"]),
                "status": str(task["status"]),
                "due_date": due_date.isoformat()
            })

    return overdue_results


# -----------------------------------------
# 5. SPRINT COMPARISON
# -----------------------------------------

def calculate_sprint_comparison(df):

    sprint_metrics = calculate_sprint_metrics(df)

    if not sprint_metrics:
        return {
            "sprint_metrics": [],
            "highest_completion_rate": None,
            "most_completed_story_points": None,
            "most_pending_tasks": None
        }

    highest_completion = max(
        sprint_metrics,
        key=lambda x: x["completion_rate"]
    )

    highest_story_points = max(
        sprint_metrics,
        key=lambda x: x["completed_story_points"]
    )

    highest_pending = max(
        sprint_metrics,
        key=lambda x: x["pending_tasks"]
    )

    return {
        "sprint_metrics": sprint_metrics,
        "highest_completion_rate": highest_completion["sprint"],
        "most_completed_story_points": highest_story_points["sprint"],
        "most_pending_tasks": highest_pending["sprint"]
    }


# -----------------------------------------
# 6. COMPLETE ANALYSIS REPORT
# -----------------------------------------

def build_analysis_report(df, today=None):

    sprint_metrics = calculate_sprint_metrics(df)

    developer_workload = calculate_developer_workload(df)

    priority_analysis = calculate_priority_analysis(df)

    overdue_tasks = calculate_overdue_tasks(df, today)

    sprint_comparison = calculate_sprint_comparison(df)

    total_tasks = int(len(df))

    completed_tasks = int(
        len(df[df["status"] == "Completed"])
    ) if not df.empty else 0

    overall_completion_rate = (
        completed_tasks / total_tasks * 100
        if total_tasks else 0
    )

    report = {
        "project_summary": {
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "pending_tasks": int(
                len(df[df["status"] == "Pending"])
            ) if not df.empty else 0,
            "in_progress_tasks": int(
                len(df[df["status"] == "In Progress"])
            ) if not df.empty else 0,
            "overdue_tasks": len(overdue_tasks),
            "overall_completion_rate": round(
                overall_completion_rate, 2
            )
        },

        "sprint_performance": sprint_metrics,

        "developer_workload": developer_workload,

        "priority_analysis": priority_analysis,

        "overdue_task_analysis": overdue_tasks,

        "sprint_comparison": sprint_comparison
    }

    return report
