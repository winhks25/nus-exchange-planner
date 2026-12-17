from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories.base import CATALOG_UNAVAILABLE_MESSAGE
from app.settings import PoolSettings, Settings
from scripts.postgres_validation import DatabaseTarget

APP_FIXTURE = """
insert into public.nus_modules (code) values ('CS2102');
insert into public.degrees (name, faculty, full_title, source_order)
values ('Test', 'School of Computing', 'Bachelor of Test', 0);
insert into public.degree_modules (degree_id, module_code, requirement_type)
select d.id, 'CS2102', null from public.degrees d where d.name = 'Test';
insert into public.partner_universities (name, country, source_order)
values ('One University', 'Japan', 0);
insert into public.pu_modules (code, partner_university_id)
select 'P1', u.id from public.partner_universities u where u.name = 'One University';
insert into public.module_mappings (nus_module_code, pu_module_id)
select 'CS2102', pm.id from public.pu_modules pm
where pm.code = 'P1' and pm.partner_university_id = (
  select id from public.partner_universities where name = 'One University'
);
"""


def test_postgres_mode_serves_routes_from_the_repository(database: DatabaseTarget):
    database.execute(APP_FIXTURE)
    settings = Settings(database_url=database.url)
    app = create_app(settings=settings)

    with TestClient(app) as client:
        assert client.get("/api/v1/catalog").json() == {
            "faculties": [],
            "degrees": [
                {"name": "Test", "degree": "Bachelor of Test", "faculty_ids": []}
            ],
            "universities": [
                {
                    "id": 1,
                    "name": "One University",
                    "country": "Japan",
                    "city": None,
                    "continent": None,
                    "faculty_ids": [],
                    "image": None,
                    "website": None,
                    "image_attribution": None,
                }
            ],
        }
        recommendations = client.get(
            "/api/v1/recommendations", params={"degree": "Test"}
        )
        assert recommendations.status_code == 200
        assert recommendations.json()["recommendations"] == [
            {
                "university": "One University",
                "country": "Japan",
                "partner_module_count": 1,
                "distinct_nus_module_count": 1,
                "mapping_count": 1,
            }
        ]
        mappings = client.get(
            "/api/v1/mappings", params={"degree": "Test", "uni": "One University"}
        )
        assert mappings.status_code == 200
        assert mappings.json() == {
            "degree": "Test",
            "university": "One University",
            "partner_module_count": 1,
            "distinct_nus_module_count": 1,
            "mappings": [
                {
                    "nus_course": {"code": "CS2102", "units": 4},
                    "partner_course": {"code": "P1"},
                }
            ],
        }
        assert (
            client.get(
                "/api/v1/mappings", params={"degree": "Test", "uni": "Missing"}
            ).status_code
            == 404
        )


def test_database_outage_returns_503_without_json_fallback():
    settings = Settings(
        database_url="postgresql://postgres@127.0.0.1:1/postgres",
        pool=PoolSettings(timeout=0.1, connect_timeout=1),
    )
    app = create_app(settings=settings)

    with TestClient(app) as client:
        for path in (
            "/api/v1/catalog",
            "/api/v1/recommendations?degree=Computer%20Science",
            "/api/v1/mappings?degree=Computer%20Science&uni=Kyoto%20University",
        ):
            response = client.get(path)
            assert response.status_code == 503
            assert response.json() == {"detail": CATALOG_UNAVAILABLE_MESSAGE}


def test_default_app_uses_database_and_never_imports_json(monkeypatch):
    from app.repositories.postgres_catalog import PostgresCatalogRepository

    monkeypatch.delenv("CATALOG_BACKEND", raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgresql://catalog_reader@127.0.0.1:1/postgres")
    assert isinstance(create_app().state.repository, PostgresCatalogRepository)


# --- T13 [P] [US1]: runtime independence from the metadata tables ---
# Seeds valid core data, revokes the runtime reader role's access to every
# metadata table, then drives the public API with the actual reader role. The
# endpoints must return complete responses using only core tables. This test
# would fail against the original publication-marker query because that query
# selects from public.catalog_import_batches, which the reader can no longer read.

# Core-only dataset: one degree, one university, one mapping. No import batch row.
CORE_ONLY_FIXTURE = """
insert into public.nus_modules (code) values ('CS2102');
insert into public.degrees (name, faculty, full_title, source_order)
values ('Test', 'School of Computing', 'Bachelor of Test', 0);
insert into public.degree_modules (degree_id, module_code, requirement_type)
select d.id, 'CS2102', null from public.degrees d where d.name = 'Test';
insert into public.partner_universities (name, country, source_order)
values ('One University', 'Japan', 0);
insert into public.pu_modules (code, partner_university_id)
select 'P1', u.id from public.partner_universities u where u.name = 'One University';
insert into public.module_mappings (nus_module_code, pu_module_id)
select 'CS2102', pm.id from public.pu_modules pm
where pm.code = 'P1' and pm.partner_university_id = (
  select id from public.partner_universities where name = 'One University'
);
"""

# In the final schema, all metadata tables have been dropped. The PostgreSQL runtime
# serves catalog requests entirely from the 8 core tables with no publication marker.
def test_postgres_runtime_is_independent_of_metadata_tables(database: DatabaseTarget):
    # Seed core data as the database owner on the final schema.
    database.execute(CORE_ONLY_FIXTURE)

    # Start the API with the least-privilege reader role, exactly as deployed.
    settings = Settings(database_url=database.reader_url)
    app = create_app(settings=settings)

    with TestClient(app) as client:
        # Catalog is served entirely from core tables.
        assert client.get("/api/v1/catalog").json() == {
            "faculties": [],
            "degrees": [
                {"name": "Test", "degree": "Bachelor of Test", "faculty_ids": []}
            ],
            "universities": [
                {
                    "id": 1,
                    "name": "One University",
                    "country": "Japan",
                    "city": None,
                    "continent": None,
                    "faculty_ids": [],
                    "image": None,
                    "website": None,
                    "image_attribution": None,
                }
            ],
        }

        # Recommendations rank from core data without touching metadata tables.
        recommendations = client.get(
            "/api/v1/recommendations", params={"degree": "Test"}
        )
        assert recommendations.status_code == 200
        assert recommendations.json()["recommendations"] == [
            {
                "university": "One University",
                "country": "Japan",
                "partner_module_count": 1,
                "distinct_nus_module_count": 1,
                "mapping_count": 1,
            }
        ]

        # Mappings are served and existing 404 behavior is preserved.
        mappings = client.get(
            "/api/v1/mappings", params={"degree": "Test", "uni": "One University"}
        )
        assert mappings.status_code == 200
        assert mappings.json()["mappings"] == [
            {
                "nus_course": {"code": "CS2102", "units": 4},
                "partner_course": {"code": "P1"},
            }
        ]
        assert (
            client.get(
                "/api/v1/mappings", params={"degree": "Test", "uni": "Missing"}
            ).status_code
            == 404
        )


def test_partner_only_mappings_include_multiple_degrees(database: DatabaseTarget):
    database.execute(APP_FIXTURE)
    database.execute("""
        insert into public.nus_modules (code) values ('MA2001');
        insert into public.degrees (name, faculty, full_title, source_order)
        values ('Mathematics', 'Science', 'Bachelor of Mathematics', 1);
        insert into public.degree_modules (degree_id, module_code)
        select id, 'MA2001' from public.degrees where name = 'Mathematics';
        insert into public.module_mappings (nus_module_code, pu_module_id)
        select 'MA2001', id from public.pu_modules where code = 'P1';
    """)
    with TestClient(create_app(settings=Settings(database_url=database.url))) as client:
        for degree_params in ({}, {"degree": ""}):
            response = client.get(
                "/api/v1/mappings", params={"uni": "One University", **degree_params}
            )
            assert response.status_code == 200
            result = response.json()
            assert [row["nus_course"]["code"] for row in result["mappings"]] == [
                "CS2102", "MA2001"
            ]
            assert result["partner_module_count"] == 1
            assert result["distinct_nus_module_count"] == 2
        filtered = client.get(
            "/api/v1/mappings", params={"uni": "One University", "degree": "Test"}
        ).json()
        assert len(filtered["mappings"]) == 1
        assert client.get("/api/v1/mappings", params={"uni": "Missing"}).status_code == 404
