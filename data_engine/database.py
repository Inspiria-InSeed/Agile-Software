
import os

import psycopg
from dotenv import load_dotenv


# Load environment variables from the project's .env file
load_dotenv()


def get_connection():
    """
    Creates a read-only PostgreSQL connection.

    DATABASE_URL must be configured in the project's .env file.
    """

    database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise ValueError(
            "DATABASE_URL is missing. "
            "Please configure it in the .env file."
        )

    connection = psycopg.connect(
        database_url,
        connect_timeout=10,
        options="-c default_transaction_read_only=on"
    )

    return connection


def test_connection():
    """
    Tests whether PostgreSQL is reachable.
    """

    connection = None

    try:
        connection = get_connection()

        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database(), current_user")
            result = cursor.fetchone()

        print("PostgreSQL connection successful!")
        print("Database:", result[0])
        print("Connected user:", result[1])

        return True

    except Exception as error:
        print("PostgreSQL connection failed:", error)
        return False

    finally:
        if connection:
            connection.close()


if __name__ == "__main__":
    test_connection()
