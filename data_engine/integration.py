
import json
from datetime import datetime, date


def prepare_analysis_response(report, project_id=None):
    """
    Prepare analysis results in a consistent JSON format
    for the LLM/API integration.
    """

    response = {
        "success": True,
        "module": "data_analysis_engine",
        "project_id": str(project_id) if project_id else None,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "data": report
    }

    return response


def generate_integration_json(report, project_id=None):
    """
    Convert the integration response into JSON.
    """

    response = prepare_analysis_response(report, project_id)

    return json.dumps(
        response,
        indent=4,
        ensure_ascii=False,
        default=lambda value: (
            value.isoformat()
            if isinstance(value, (datetime, date))
            else str(value)
        )
    )


if __name__ == "__main__":
    sample_report = {
        "project_summary": {
            "total_tasks": 6,
            "completed_tasks": 3,
            "overall_completion_rate": 50.0
        }
    }

    print("\n========== INTEGRATION RESPONSE ==========")

    result = generate_integration_json(
        sample_report,
        project_id="sample-project-001"
    )

    print(result)
