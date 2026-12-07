
import pandas as pd
import json

from datetime import date

from data_engine.analytics import build_analysis_report


# -----------------------------------------
# 1. SAMPLE PROJECT TASK DATA
# -----------------------------------------

tasks = [

    {
        "task_id": 1,
        "task_name": "Login Page",
        "assigned_to": "Aarav",
        "sprint": "Sprint 1",
        "status": "Completed",
        "priority": "High",
        "story_points": 5,
        "due_date": date(2026, 11, 20)
    },

    {
        "task_id": 2,
        "task_name": "Dashboard Design",
        "assigned_to": "Priya",
        "sprint": "Sprint 1",
        "status": "In Progress",
        "priority": "Medium",
        "story_points": 8,
        "due_date": date(2026, 11, 25)
    },

    {
        "task_id": 3,
        "task_name": "Database Setup",
        "assigned_to": "Rahul",
        "sprint": "Sprint 1",
        "status": "Completed",
        "priority": "High",
        "story_points": 5,
        "due_date": date(2026, 11, 22)
    },

    {
        "task_id": 4,
        "task_name": "API Integration",
        "assigned_to": "Aarav",
        "sprint": "Sprint 1",
        "status": "Pending",
        "priority": "High",
        "story_points": 3,
        "due_date": date(2026, 11, 26)
    },

    {
        "task_id": 5,
        "task_name": "Testing",
        "assigned_to": "Priya",
        "sprint": "Sprint 2",
        "status": "Completed",
        "priority": "Medium",
        "story_points": 5,
        "due_date": date(2026, 11, 28)
    },

    {
        "task_id": 6,
        "task_name": "Bug Fixing",
        "assigned_to": "Rahul",
        "sprint": "Sprint 2",
        "status": "In Progress",
        "priority": "Low",
        "story_points": 3,
        "due_date": date(2026, 11, 30)
    }

]


# -----------------------------------------
# 2. CREATE DATAFRAME
# -----------------------------------------

df = pd.DataFrame(tasks)

print("\n========== PROJECT TASK DATA ==========")

print(df.to_string(index=False))

print("\nTotal Tasks:", len(df))


# -----------------------------------------
# 3. GENERATE COMPLETE ANALYSIS
# -----------------------------------------

report = build_analysis_report(df)


# -----------------------------------------
# 4. DISPLAY PROJECT SUMMARY
# -----------------------------------------

print("\n========== PROJECT SUMMARY ==========")

print(
    json.dumps(
        report["project_summary"],
        indent=4
    )
)


# -----------------------------------------
# 5. DISPLAY SPRINT PERFORMANCE
# -----------------------------------------

print("\n========== SPRINT PERFORMANCE ==========")

print(
    json.dumps(
        report["sprint_performance"],
        indent=4
    )
)


# -----------------------------------------
# 6. DISPLAY DEVELOPER WORKLOAD
# -----------------------------------------

print("\n========== DEVELOPER WORKLOAD ==========")

print(
    json.dumps(
        report["developer_workload"],
        indent=4
    )
)


# -----------------------------------------
# 7. DISPLAY PRIORITY ANALYSIS
# -----------------------------------------

print("\n========== PRIORITY ANALYSIS ==========")

print(
    json.dumps(
        report["priority_analysis"],
        indent=4
    )
)


# -----------------------------------------
# 8. DISPLAY OVERDUE TASKS
# -----------------------------------------

print("\n========== OVERDUE TASK ANALYSIS ==========")

print(
    json.dumps(
        report["overdue_task_analysis"],
        indent=4
    )
)


# -----------------------------------------
# 9. DISPLAY SPRINT COMPARISON
# -----------------------------------------

print("\n========== SPRINT COMPARISON ==========")

print(
    json.dumps(
        report["sprint_comparison"],
        indent=4
    )
)


# -----------------------------------------
# 10. COMPLETE JSON OUTPUT
# -----------------------------------------

print("\n========== COMPLETE AI INTEGRATION OUTPUT ==========")

print(
    json.dumps(
        report,
        indent=4
    )
)
