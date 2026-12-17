"""Start a disposable PostgreSQL catalog and serve the real API for browser tests.

The reviewed source preview seeds the core catalog tables into a temporary
database, then the read-only runtime role backs uvicorn. Nothing here can target
Supabase; the seeder refuses any non-local target.
"""

import argparse
import os
import signal
import subprocess
import sys
from pathlib import Path

import psycopg

from scripts.catalog_preview import build_preview
from scripts.catalog_seed import seed_preview
from scripts.json_catalog_fixture import JsonCatalogRepository
from scripts.postgres_validation import DatabaseTarget, PostgresCluster, require_local_database_url

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def seed_directory_metadata(database: DatabaseTarget) -> None:
    """Add reviewed geography and faculties to the disposable browser fixture."""
    require_local_database_url(database.owner_url, "browser fixture")
    catalog = JsonCatalogRepository().catalog()
    with psycopg.connect(database.owner_url) as connection:
        faculty_ids = {}
        for faculty in catalog.faculties:
            row = connection.execute(
                "insert into public.faculties (name) values (%s) returning id",
                (faculty.name,),
            ).fetchone()
            faculty_ids[faculty.id] = row[0]
        for degree in catalog.degrees:
            for faculty_id in degree.faculty_ids:
                connection.execute(
                    "insert into public.degree_faculties (degree_id, faculty_id) "
                    "select id, %s from public.degrees where name = %s",
                    (faculty_ids[faculty_id], degree.name),
                )
        for university in catalog.universities:
            connection.execute(
                "update public.partner_universities set city = %s, continent = %s "
                "where name = %s",
                (university.city, university.continent, university.name),
            )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=18765)
    parser.add_argument(
        "--mock-data", action="store_true",
        help="add 10 synthetic faculties, 50 degrees, and 100 universities",
    )
    args = parser.parse_args()

    cluster = PostgresCluster()
    cluster.start()
    child: subprocess.Popen[bytes] | None = None
    try:
        database = cluster.create_database()
        seed_preview(database, build_preview())
        seed_directory_metadata(database)
        if args.mock_data:
            seed_sql = BACKEND_ROOT.parent / "supabase" / "mock_seed.sql"
            database.execute(seed_sql.read_text())

        # The API inherits only runtime credentials; the owner URL never leaves this process.
        # Exclude importer credentials from the spawned subprocess environment.
        env = {
            **os.environ,
            "DATABASE_URL": database.reader_url,
            "CORS_ORIGINS": "http://127.0.0.1:18766",
            "DB_POOL_MIN_SIZE": "0",
            "DB_POOL_MAX_SIZE": "4",
            "DB_CONNECT_TIMEOUT": "2",
            "DB_STATEMENT_TIMEOUT_MS": "5000",
        }
        env.pop("IMPORT_DATABASE_URL", None)
        child = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app.main:create_app",
                "--factory",
                "--host",
                args.host,
                "--port",
                str(args.port),
            ],
            cwd=BACKEND_ROOT,
            env=env,
        )

        def stop_child(*_args: object) -> None:
            if child.poll() is None:
                child.terminate()

        for signal_name in (signal.SIGINT, signal.SIGTERM):
            signal.signal(signal_name, stop_child)

        returncode = child.wait()
        if returncode != 0:
            raise SystemExit(returncode)
    except KeyboardInterrupt:
        pass
    finally:
        if child is not None and child.poll() is None:
            child.terminate()
            try:
                child.wait(timeout=10)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()
        cluster.stop()


if __name__ == "__main__":
    main()
