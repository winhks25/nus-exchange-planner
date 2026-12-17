"""Apply the verified institution-image manifest to the complete university directory.

Run explicitly with IMPORT_DATABASE_URL. Images remain at their source URLs;
source credits and provenance are retained in the manifest. The update checks
university IDs and names and commits every image link in a single transaction.
"""

import argparse
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

import psycopg

ROOT = Path(__file__).resolve().parents[2]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path,
                        default=ROOT / "data/exchange-enhancements/directory-images.json")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text())
    entries = manifest["universities"]
    expected = {(entry["id"], entry["name"]) for entry in entries}
    if len(expected) != len(entries):
        raise ValueError("Duplicate university identities in the image manifest")
    for entry in entries:
        image = urlsplit(entry["source_image"])
        if image.scheme != "https" or not image.hostname or image.username or image.password:
            raise ValueError("Image sources must be public HTTPS URLs without credentials")
        if not entry["image_attribution"].strip():
            raise ValueError("Every image needs source attribution")
    with psycopg.connect(
        os.environ["IMPORT_DATABASE_URL"], prepare_threshold=None
    ) as conn, conn.transaction():
        actual = set(conn.execute("select id, name from public.partner_universities").fetchall())
        if actual != expected:
            raise RuntimeError("The manifest must match the entire target university directory")
        for entry in entries:
            cursor = conn.execute(
                "update public.partner_universities set image = %s, image_attribution = %s "
                "where id = %s and name = %s",
                (entry["source_image"], entry["image_attribution"], entry["id"], entry["name"]),
            )
            if cursor.rowcount != 1:
                raise RuntimeError("University identity changed during update")
        images = set(conn.execute(
            "select id, image, image_attribution from public.partner_universities"
        ).fetchall())
        if images != {(e["id"], e["source_image"], e["image_attribution"]) for e in entries}:
            raise RuntimeError("Directory image verification failed")
    print(f"Committed and verified images for all {len(entries)} universities.")


if __name__ == "__main__":
    main()
