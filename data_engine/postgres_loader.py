
import pandas as pd

from data_engine.queries import fetch_project_issues
from data_engine.data_loader import load_project_data


def load_project_dataframe(connection, project_id):
    """
    Fetch project issues from PostgreSQL and convert
    them into a cleaned Pandas DataFrame.
    """

    records = fetch_project_issues(connection, project_id)

    if not records:
        raise ValueError(
            "No issues found for this project. "
            "Check the project ID and database records."
        )

    # Convert PostgreSQL records into a DataFrame
    df = pd.DataFrame(records)

    # Use the existing validation and cleaning logic
    df = load_project_data(df)

    return df


if __name__ == "__main__":
    print("PostgreSQL data loader imported successfully!")
    print("Available function: load_project_dataframe()")
