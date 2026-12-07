
import pandas as pd
import os


# Required columns for project analysis
REQUIRED_COLUMNS = [
    "task_id",
    "task_name",
    "assigned_to",
    "sprint",
    "status",
    "priority",
    "story_points",
    "due_date"
]


def validate_project_data(df):
    """
    Checks whether the project dataset
    contains all required columns.
    """

    if not isinstance(df, pd.DataFrame):
        raise TypeError("Input must be a Pandas DataFrame.")

    missing_columns = [
        column for column in REQUIRED_COLUMNS
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Missing required columns: {missing_columns}"
        )

    if df.empty:
        raise ValueError("Project dataset is empty.")

    return True


def clean_project_data(df):
    """
    Cleans and prepares project data
    before sending it to analytics.
    """

    validate_project_data(df)

    df = df.copy()

    # Clean text columns
    text_columns = [
        "task_id",
        "task_name",
        "assigned_to",
        "sprint",
        "status",
        "priority"
    ]

    for column in text_columns:
        df[column] = df[column].astype("string").str.strip()

    # Convert story points into numeric values
    df["story_points"] = pd.to_numeric(
        df["story_points"],
        errors="coerce"
    )

    # Convert due dates into datetime format
    df["due_date"] = pd.to_datetime(
        df["due_date"],
        errors="coerce"
    )

    return df


def load_project_data(source):
    """
    Loads project data from either:
    1. A CSV file path
    2. An existing Pandas DataFrame
    """

    if isinstance(source, pd.DataFrame):
        df = source.copy()

    elif isinstance(source, str):
        if not os.path.exists(source):
            raise FileNotFoundError(
                f"File not found: {source}"
            )

        if not source.lower().endswith(".csv"):
            raise ValueError("Only CSV files are supported currently.")

        df = pd.read_csv(source)

    else:
        raise TypeError(
            "Source must be a CSV file path or Pandas DataFrame."
        )

    return clean_project_data(df)


if __name__ == "__main__":

    from data_engine.sample_data import df

    print("\n========== DATA INPUT LAYER TEST ==========")

    cleaned_df = load_project_data(df)

    print("\nData loaded successfully!")

    print("\nDataset Preview:")
    print(cleaned_df.head())

    print("\nDataset Information:")
    print(cleaned_df.info())

    print("\nTotal Records:", len(cleaned_df))

    print("\nData validation successful!")
