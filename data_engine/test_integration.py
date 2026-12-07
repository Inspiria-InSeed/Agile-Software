
import json

from data_engine.engine import generate_json_report


def test_analysis_integration():

    print("\n========== INTEGRATION TESTING ==========")

    csv_path = "test_data/project_tasks.csv"

    # Generate the final JSON response
    response = generate_json_report(
        csv_path,
        project_id="sample-project-001",
        use_postgres=False
    )

    # Test 1: Check valid JSON
    data = json.loads(response)
    print("TEST 1 PASSED: Valid JSON response")

    # Test 2: Check success status
    assert data["success"] is True
    print("TEST 2 PASSED: Success status verified")

    # Test 3: Check module name
    assert data["module"] == "data_analysis_engine"
    print("TEST 3 PASSED: Module name verified")

    # Test 4: Check project ID
    assert data["project_id"] == "sample-project-001"
    print("TEST 4 PASSED: Project ID verified")

    # Test 5: Check analytics sections
    expected_sections = [
        "project_summary",
        "sprint_performance",
        "developer_workload",
        "priority_analysis",
        "overdue_task_analysis",
        "sprint_comparison"
    ]

    for section in expected_sections:
        assert section in data["data"], f"Missing section: {section}"

    print("TEST 5 PASSED: All analytics sections present")

    # Test 6: Verify task count
    assert data["data"]["project_summary"]["total_tasks"] == 6
    print("TEST 6 PASSED: Task count verified")

    # Test 7: Verify completion rate
    assert data["data"]["project_summary"]["overall_completion_rate"] == 50.0
    print("TEST 7 PASSED: Completion rate verified")

    print("\nALL 7 INTEGRATION TESTS PASSED!")
    print("Data Analysis Engine is ready for integration testing.")


if __name__ == "__main__":
    test_analysis_integration()
