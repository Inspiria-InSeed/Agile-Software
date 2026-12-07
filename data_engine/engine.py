
import json

from data_engine.analytics import build_analysis_report
from data_engine.data_loader import load_project_data
from data_engine.postgres_loader import load_project_dataframe


def run_analysis(source, today=None, project_id=None):
    """
    Run analysis using either CSV/DataFrame data
    or PostgreSQL project data.
    """

    if project_id is not None:
        df = load_project_dataframe(source, project_id)
    else:
        df = load_project_data(source)

    return build_analysis_report(df, today)


def generate_json_report(source, today=None, project_id=None):
    report = run_analysis(source, today, project_id)

    return json.dumps(
        report,
        indent=4,
        ensure_ascii=False,
        default=str
    )


if __name__ == "__main__":
    csv_path = "test_data/project_tasks.csv"

    print("\n========== CSV ANALYSIS ENGINE ==========")

    result = generate_json_report(csv_path)
    print(result)

    print("\nCSV analysis completed successfully!")
