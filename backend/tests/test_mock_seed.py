"""Validate the opt-in mock seed against the actual schema and read-only API."""

import json
from collections import Counter

import psycopg
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings
from scripts.catalog_preview import build_preview
from scripts.catalog_seed import seed_preview
from scripts.postgres_validation import REPO_ROOT


def test_mock_seed_is_additive_repeatable_and_visible(database):
    identities = json.loads((REPO_ROOT / "data" / "demo-universities.json").read_text())["universities"]
    names = {u["name"] for u in identities}
    seed_preview(database, build_preview())
    with psycopg.connect(database.owner_url) as conn:
        original = conn.execute("select * from public.module_mappings order by id").fetchall()

    seed = (REPO_ROOT / "supabase" / "mock_seed.sql").read_text()
    database.execute(seed)
    database.execute(seed)

    with psycopg.connect(database.owner_url) as conn:
        assert conn.execute(
            "select * from public.module_mappings where id = any(%s) order by id",
            ([row[0] for row in original],),
        ).fetchall() == original
        counts = conn.execute("""
            select u.name, count(distinct mm.nus_module_code), count(mm.id)
            from public.partner_universities u
            join public.pu_modules p on p.partner_university_id = u.id
            join public.module_mappings mm on mm.pu_module_id = p.id
            where p.code like 'MCK%'
            group by u.id
        """).fetchall()
        assert sorted(row[1] for row in counts) == list(range(10, 110))
        assert all(row[1] == row[2] for row in counts)
        assert sum(row[2] for row in counts) == 5950
        assert conn.execute(
            "select count(*) from public.nus_modules where code like 'MCK%'"
        ).fetchone()[0] == 500

    with TestClient(create_app(settings=Settings(database_url=database.reader_url))) as client:
        response = client.get("/api/v1/catalog")
        assert response.status_code == 200
        catalog = response.json()
        assert "[Mock]" not in response.text
        assert "synthetic degree programme" not in response.text
        faculties = catalog["faculties"]
        degrees = [d for d in catalog["degrees"] if d["name"].endswith(" (Honours)")]
        universities = [u for u in catalog["universities"] if u["name"] in names]
        assert len(faculties) == 10
        assert len(degrees) == 50
        assert Counter(f for d in degrees for f in d["faculty_ids"]) == {
            f["id"]: 5 for f in faculties
        }
        assert len(universities) == 100
        assert len({u["country"] for u in universities}) == 50
        assert len({u["city"] for u in universities}) == 98
        assert all(u["website"] for u in universities)
        assert "Exchange University" not in response.text
        assert len({u["continent"] for u in universities}) == 6
        assert all(len(u["faculty_ids"]) == 10 for u in universities)
        for degree in degrees:
            response = client.get("/api/v1/recommendations", params={"degree": degree["name"]})
            assert response.status_code == 200
            rankings = response.json()["recommendations"]
            coverage = {r["distinct_nus_module_count"] for r in rankings
                        if r["university"] in names}
            assert len(coverage) >= 3
        response = client.get("/api/v1/mappings", params={
            "degree": "Computer Science (Honours)",
            "uni": "The University of Tokyo",
        })
        assert response.status_code == 200
        assert response.json()["distinct_nus_module_count"] == 1

    # Exercise the hosted upgrade from the old invented names, preserving IDs.
    with psycopg.connect(database.owner_url) as conn:
        mappings = conn.execute("select * from public.module_mappings order by id").fetchall()
        rows = conn.execute("select * from public.partner_universities order by id").fetchall()
        for institution in identities:
            conn.execute("update public.partner_universities set name = %s where name = %s",
                         (institution["legacy_name"], institution["name"]))
    upgrade = (REPO_ROOT / "supabase" / "replace_demo_universities.sql").read_text()
    database.execute(upgrade)
    database.execute(upgrade)
    with psycopg.connect(database.owner_url) as conn:
        assert conn.execute("select * from public.partner_universities order by id").fetchall() == rows
        assert conn.execute("select * from public.module_mappings order by id").fetchall() == mappings
