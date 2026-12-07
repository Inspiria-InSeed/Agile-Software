
from data_engine.analytics import build_analysis_report
from data_engine.data_loader import load_project_data
from data_engine.postgres_loader import load_project_dataframe
from data_engine.integration import generate_integration_json


def run_analysis(source, today=None, project_id=None, use_postgres=False):
    """
    Run analysis using CSV/DataFrame or PostgreSQL.
    """

    if use_postgres:
        if not project_id:
            raise ValueError("Project ID is required for PostgreSQL analysis.")

        df = load_project_dataframe(source, project_id)

    else:
        df = load_project_data(source)

    return build_analysis_report(df, today)


def generate_json_report(
    source,
    today=None,
    project_id=None,
    use_postgres=False
):
    """
    Generate the final structured integration response.
    """

    report = run_analysis(
        source,
        today=today,
        project_id=project_id,
        use_postgres=use_postgres
    )

    return generate_integration_json(
        report,
        project_id=project_id
    )


if __name__ == "__main__":

    csv_path = "test_data/project_tasks.csv"

    print("\n========== FINAL DATA ENGINE RESPONSE ==========")

    result = generate_json_report(
        csv_path,
        project_id="sample-project-001",
        use_postgres=False
    )

    print(result)

    print("\nData Analysis Engine executed successfully!")
