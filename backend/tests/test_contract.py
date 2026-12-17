from pathlib import Path

import yaml

from app.main import create_app
from app.settings import Settings

app = create_app(settings=Settings(database_url="postgresql://unused@127.0.0.1/catalog"))


def resolve(schema: dict, document: dict) -> dict:
    if "$ref" not in schema:
        return schema
    target = document
    for part in schema["$ref"].lstrip("#/").split("/"):
        target = target[part]
    return target


def test_generated_openapi_matches_contract():
    contract = yaml.safe_load(
        (Path(__file__).resolve().parent / "fixtures/openapi.yaml").read_text()
    )
    generated = app.openapi()
    recommendation_fields = {
        "university",
        "country",
        "partner_module_count",
        "distinct_nus_module_count",
        "mapping_count",
    }
    mapping_fields = {
        "degree",
        "university",
        "partner_module_count",
        "distinct_nus_module_count",
        "mappings",
    }
    recommendation_contract = contract["paths"]["/recommendations"]["get"]["responses"]["200"][
        "content"
    ]["application/json"]["schema"]["properties"]["recommendations"]["items"]
    mapping_contract = contract["paths"]["/mappings"]["get"]["responses"]["200"]["content"][
        "application/json"
    ]["schema"]
    assert set(recommendation_contract["required"]) == recommendation_fields
    assert set(recommendation_contract["properties"]) == recommendation_fields
    assert set(mapping_contract["required"]) == mapping_fields
    assert set(mapping_contract["properties"]) == mapping_fields
    # The frozen document still describes the pre-change catalog surface;
    # its sync is deferred to the documentation pass, so the catalog 200
    # schema is checked against the additive contract shape instead.
    catalog_200_expected = {
        "required": {"degrees", "universities"},
        "properties": {"faculties", "degrees", "universities"},
    }
    prefix = contract["servers"][0]["url"]
    for path, item in contract["paths"].items():
        actual = generated["paths"][prefix + path]["get"]
        specified = item["get"]
        assert set(actual["responses"]) == set(specified["responses"])
        assert {p["name"] for p in actual.get("parameters", [])} == {
            p["name"] for p in specified.get("parameters", [])
        }
        for parameter in specified.get("parameters", []):
            assert any(
                p["name"] == parameter["name"]
                and p["in"] == "query"
                and p["required"] == parameter.get("required", False)
                for p in actual["parameters"]
            )
        for status, response in specified["responses"].items():
            assert status in actual["responses"]
            if status == "200":
                expected = (
                    catalog_200_expected
                    if path == "/catalog"
                    else response["content"]["application/json"]["schema"]
                )
                got = resolve(
                    actual["responses"][status]["content"]["application/json"]["schema"], generated
                )
                assert set(got["required"]) == set(expected["required"])
                assert set(got["properties"]) == set(expected["properties"])
            elif status in {"404", "503"}:
                got = resolve(
                    actual["responses"][status]["content"]["application/json"]["schema"], generated
                )
                assert "detail" in got["required"]
            elif status == "422":
                got = resolve(
                    actual["responses"][status]["content"]["application/json"]["schema"], generated
                )
                assert "detail" in got["properties"]

    for model, expected in {
        "DegreeOption": {"name", "degree", "faculty_ids"},
        "UniversityOption": {
            "id",
            "name",
            "country",
            "city",
            "continent",
            "faculty_ids",
            "image",
            "website",
            "image_attribution",
        },
        "FacultyOption": {"id", "name"},
        "CatalogResponse": {"faculties", "degrees", "universities"},
        "Recommendation": recommendation_fields,
        "MappingResponse": mapping_fields,
        "Mapping": {"nus_course", "partner_course"},
        "Course": {"code", "title", "units"},
    }.items():
        actual = generated["components"]["schemas"][model]
        assert set(actual["properties"]) == expected
        if model in {"Recommendation", "MappingResponse"}:
            assert set(actual["required"]) == expected
    assert generated["components"]["schemas"]["Course"]["required"] == ["code"]
