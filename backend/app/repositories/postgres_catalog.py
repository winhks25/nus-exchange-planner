"""Read-only repository adapter backed by the core PostgreSQL catalog tables."""

import logging

from ..database import CatalogDatabase, DatabaseError
from ..models import (
    CatalogResponse,
    Course,
    DegreeOption,
    FacultyOption,
    Mapping,
    MappingResponse,
    Recommendation,
    RecommendationsResponse,
    UniversityOption,
)
from ..settings import Settings
from .base import CATALOG_UNAVAILABLE_MESSAGE, CatalogUnavailable, UnknownSelection

LOG = logging.getLogger(__name__)

# Parameterless core-readiness check: a catalog is ready when it has at least one
# degree, at least one university, and no degree with a null full_title. It reads
# only core tables (no metadata relation) and takes no parameters, so it can run
# inside every read transaction without per-request schema introspection.
CORE_READINESS_SQL = """
select
  exists (select 1 from public.degrees) as has_degrees,
  exists (select 1 from public.partner_universities) as has_universities,
  exists (select 1 from public.degrees where full_title is null) as has_null_full_title
"""

# JSON field access supports both the archived fixture schema and the cleaned live schema.
# Missing legacy keys become NULL instead of producing UndefinedColumn errors.
CATALOG_DEGREES_SQL = """
select d.id, d.name, d.full_title
from public.degrees d
order by (to_jsonb(d)->>'source_order')::integer nulls last, d.id
"""

CATALOG_UNIVERSITIES_SQL = """
select u.id, u.name, u.country, u.city, u.continent, u.image, u.website, u.image_attribution
from public.partner_universities u
order by (to_jsonb(u)->>'source_order')::integer nulls last, u.id
"""

# Faculties have no source order; the contract fixes name then id.
CATALOG_FACULTIES_SQL = """
select id, name
from public.faculties
order by name collate "C", id
"""

# Combined catalog query: fetch everything in a single round trip using JSON aggregation.
# Uses CTEs to build each data section and then combines them into a single JSONB row.
# The query uses COALESCE for source_order to handle both archived schema (with source_order)
# and cleaned schema (without source_order). Missing columns become NULL.
CATALOG_COMBINED_SQL = """
with
readiness as (
  select
    exists (select 1 from public.degrees) as has_degrees,
    exists (select 1 from public.partner_universities) as has_universities,
    exists (select 1 from public.degrees where full_title is null) as has_null_full_title
),
degrees_with_faculties as (
  select
    d.id as degree_id,
    d.name,
    d.full_title,
    coalesce((to_jsonb(d)->>'source_order')::integer, 9999) as source_order,
    (
      select coalesce(jsonb_agg(f.id order by f.name collate "C", f.id), '[]')
      from public.degree_faculties df
      join public.faculties f on f.id = df.faculty_id
      where df.degree_id = d.id
    ) as faculty_ids
  from public.degrees d
  order by coalesce((to_jsonb(d)->>'source_order')::integer, 9999) nulls last, d.id
),
universities_with_faculties as (
  select
    u.id as university_id,
    u.name,
    u.country,
    u.city,
    u.continent,
    u.image,
    u.website,
    u.image_attribution,
    coalesce((to_jsonb(u)->>'source_order')::integer, 9999) as source_order,
    (
      select coalesce(jsonb_agg(f.id order by f.name collate "C", f.id), '[]')
      from public.faculty_partner_universities fpu
      join public.faculties f on f.id = fpu.faculty_id
      where fpu.partner_university_id = u.id
    ) as faculty_ids
  from public.partner_universities u
  order by coalesce((to_jsonb(u)->>'source_order')::integer, 9999) nulls last, u.id
),
faculties_data as (
  select coalesce(
    jsonb_agg(
      jsonb_build_object('id', id, 'name', name)
      order by name collate "C", id
    ),
    '[]'
  ) as faculties
  from public.faculties
)
select jsonb_build_object(
  'degrees', (
    select jsonb_agg(
      jsonb_build_object(
        'id', degree_id,
        'name', name,
        'full_title', full_title,
        'faculty_ids', faculty_ids
      )
      order by source_order nulls last, degree_id
    )
    from degrees_with_faculties
  ),
  'universities', (
    select jsonb_agg(
      jsonb_build_object(
        'id', university_id,
        'name', name,
        'country', country,
        'city', city,
        'continent', continent,
        'image', image,
        'website', website,
        'image_attribution', image_attribution,
        'faculty_ids', faculty_ids
      )
      order by source_order nulls last, university_id
    )
    from universities_with_faculties
  ),
  'faculties', (select faculties from faculties_data),
  'readiness', (select jsonb_build_object('has_degrees', has_degrees, 'has_universities', has_universities, 'has_null_full_title', has_null_full_title) from readiness)
) as catalog;
"""

# Legacy membership queries kept for backward compatibility but not used in catalog().
# These are preserved because external tools may reference them.
DEGREE_FACULTY_IDS_SQL = """
select df.degree_id, f.id
from public.degree_faculties df
join public.faculties f on f.id = df.faculty_id
order by df.degree_id, f.name collate "C", f.id
"""

UNIVERSITY_FACULTY_IDS_SQL = """
select fpu.partner_university_id, f.id
from public.faculty_partner_universities fpu
join public.faculties f on f.id = fpu.faculty_id
order by fpu.partner_university_id, f.name collate "C", f.id
"""

DEGREE_ID_SQL = """
select id
from public.degrees
where name = %s
"""

RANKINGS_SQL = """
select
  u.name,
  u.country,
  coalesce(ranked.mapping_count, 0),
  coalesce(ranked.distinct_nus_count, 0),
  coalesce(ranked.partner_count, 0)
from public.partner_universities u
left join (
  select
    pm.partner_university_id as university_id,
    count(*) as mapping_count,
    count(distinct mm.nus_module_code) as distinct_nus_count,
    count(distinct upper(pm.code)) as partner_count
  from public.module_mappings mm
  join public.pu_modules pm on pm.id = mm.pu_module_id
  join public.degree_modules dm on dm.module_code = mm.nus_module_code
  where dm.degree_id = %s
  group by pm.partner_university_id
) ranked on ranked.university_id = u.id
order by coalesce(ranked.distinct_nus_count, 0) desc, u.name collate "C" asc
"""

DEGREE_UNIVERSITY_IDS_SQL = """
select d.id, u.id
from public.degrees d
cross join public.partner_universities u
where d.name = %s and u.name = %s
"""

MAPPINGS_SQL = """
select
  mm.nus_module_code,
  coalesce(to_jsonb(mm)->>'source_nus_title', nm.name),
  pm.code,
  coalesce(to_jsonb(mm)->>'source_partner_title', pm.name),
  coalesce(
    (to_jsonb(mm)->>'source_partner_units')::numeric,
    (to_jsonb(pm)->>'pu_units')::numeric,
    (to_jsonb(pm)->>'verified_units')::numeric
  ),
  case when to_jsonb(nm) ? 'units' then (to_jsonb(nm)->>'units')::numeric
       else 4 end
from public.module_mappings mm
join public.nus_modules nm on nm.code = mm.nus_module_code
join public.pu_modules pm on pm.id = mm.pu_module_id
where pm.partner_university_id = %s
  and mm.nus_module_code in (
    select dm.module_code
    from public.degree_modules dm
    where dm.degree_id = %s
  )
order by mm.nus_module_code collate "C" asc, (to_jsonb(mm)->>'source_order')::integer nulls last, mm.id asc
"""


# Keep the ID-based queries above usable by query-plan tooling. Runtime queries
# resolve names and readiness in the same statement/snapshot as the result data.
# Scalar aggregates retain status even for unknown selections and empty pairs.
# Aggregating directly over each ordered subquery preserves result ordering.
RECOMMENDATIONS_COMBINED_SQL = f"""
with readiness as ({CORE_READINESS_SQL}),
selection as ({DEGREE_ID_SQL})
select has_degrees, has_universities, has_null_full_title,
       exists (select 1 from selection),
       case when has_degrees and has_universities and not has_null_full_title
                  and exists (select 1 from selection)
            then (
              select coalesce(jsonb_agg(jsonb_build_array(
                name, country, mapping_count, distinct_nus_count, partner_count
              )), '[]'::jsonb)
              from (
                {RANKINGS_SQL.replace("%s", "(select id from selection)")}
              ) ranked(name, country, mapping_count, distinct_nus_count, partner_count)
            ) else '[]'::jsonb end
from readiness
"""

MAPPINGS_COMBINED_SQL = f"""
with readiness as ({CORE_READINESS_SQL}),
selection(degree_id, university_id) as (
  select d.id, u.id
  from (select nullif(%s, '') as name) requested
  cross join public.partner_universities u
  left join public.degrees d on d.name = requested.name
  where u.name = %s and (requested.name is null or d.id is not null)
)
select has_degrees, has_universities, has_null_full_title,
       exists (select 1 from selection),
       case when has_degrees and has_universities and not has_null_full_title
                  and exists (select 1 from selection)
            then (
              select coalesce(jsonb_agg(jsonb_build_array(
                nus_code, nus_title, partner_code, partner_title, partner_units, nus_units
              )), '[]'::jsonb)
              from (
                {MAPPINGS_SQL.replace("%s", "(select university_id from selection)", 1)
                             .replace(
                                 "dm.degree_id = %s",
                                 "((select degree_id from selection) is null "
                                 "or dm.degree_id = (select degree_id from selection))", 1
                             )}
              ) mapped(nus_code, nus_title, partner_code, partner_title, partner_units, nus_units)
            ) else '[]'::jsonb end
from readiness
"""


class PostgresCatalogRepository:
    """Serve catalog responses from the core tables when the catalog is ready."""

    def __init__(self, settings: Settings) -> None:
        self._database = CatalogDatabase(settings)

    def startup(self) -> None:
        """Start the bounded connection pool without opening a network connection."""

        try:
            self._database.open()
        except DatabaseError:
            raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE) from None

    def close(self) -> None:
        """Close the connection pool during application shutdown."""

        self._database.close()

    def catalog(self) -> CatalogResponse:
        """Return faculties, degree and university options in persisted source order."""

        try:
            with self._database.read_transaction("catalog") as conn:
                # Execute combined query that fetches everything in one round trip
                row = conn.execute(CATALOG_COMBINED_SQL).fetchone()
                if row is None:
                    LOG.error("Catalog query returned no results")
                    raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE)

                catalog_data = row[0]
                if not isinstance(catalog_data, dict):
                    # Convert JSONB dict-like to Python dict
                    catalog_data = dict(catalog_data)

                # Validate readiness first
                readiness = catalog_data.get('readiness', {})
                if not readiness.get('has_degrees') or not readiness.get('has_universities') or readiness.get('has_null_full_title'):
                    LOG.error("Catalog core tables are not ready to serve")
                    raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE)

                # Extract data arrays
                degrees = catalog_data.get('degrees', [])
                universities = catalog_data.get('universities', [])
                faculties_raw = catalog_data.get('faculties')
                # Handle None from JSONB when no rows exist
                faculties = faculties_raw if isinstance(faculties_raw, list) else []

                # Defensive check - if any array is empty, catalog is not ready
                if not degrees or not universities:
                    LOG.error("Catalog core tables have no degrees or universities")
                    raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE)

                # A null full_title means the core catalog is incomplete and not ready.
                if any(d.get('full_title') is None for d in degrees):
                    LOG.error("Catalog core tables have a degree without a full title")
                    raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE)

                # Extract faculty IDs from degree objects (already stored as list of ints)
                degree_faculty_ids: dict[int, list[int]] = {}
                for degree in degrees:
                    degree_id = int(degree['id'])
                    # faculty_ids is already a list from the JSON aggregation
                    degree_faculty_ids[degree_id] = list(degree.get('faculty_ids', []))

                # Extract faculty IDs from university objects (already stored as list of ints)
                university_faculty_ids: dict[int, list[int]] = {}
                for university in universities:
                    university_id = int(university['id'])
                    # faculty_ids is already a list from the JSON aggregation
                    university_faculty_ids[university_id] = list(university.get('faculty_ids', []))

                return CatalogResponse(
                    faculties=[
                        FacultyOption(id=int(f['id']), name=f['name']) for f in faculties
                    ],
                    degrees=[
                        DegreeOption(
                            name=d['name'],
                            degree=d['full_title'],
                            faculty_ids=degree_faculty_ids.get(int(d['id']), []),
                        )
                        for d in degrees
                    ],
                    universities=[
                        _university_option_from_data(u, university_faculty_ids) for u in universities
                    ],
                )
        except DatabaseError:
            raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE) from None

    def recommendations(self, degree: str) -> RecommendationsResponse:
        """Rank all universities by distinct NUS modules in one set-based query."""

        try:
            with self._database.read_transaction("recommendations") as conn:
                result = conn.execute(RECOMMENDATIONS_COMBINED_SQL, (degree,)).fetchone()
                rows = _selection_rows(result, "Unknown degree")
        except DatabaseError:
            raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE) from None

        return RecommendationsResponse(
            degree=degree,
            recommendations=[
                Recommendation(
                    university=university,
                    country=country,
                    partner_module_count=partner_count,
                    distinct_nus_module_count=distinct_nus_count,
                    mapping_count=mapping_count,
                )
                for university, country, mapping_count, distinct_nus_count, partner_count in rows
            ],
        )

    def mappings(self, degree: str, university: str) -> MappingResponse:
        """Return qualifying source rows, optionally filtered by degree."""

        try:
            with self._database.read_transaction("mappings") as conn:
                result = conn.execute(MAPPINGS_COMBINED_SQL, (degree, university)).fetchone()
                rows = _selection_rows(result, "Unknown degree or university")
        except DatabaseError:
            raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE) from None

        # Read canonical module values after cleanup; preserve the archived schema during rollout.
        mappings = [
            Mapping(
                nus_course=Course(code=nus_code, title=nus_title, units=_optional_float(nus_units)),
                partner_course=Course(
                    code=partner_code,
                    title=partner_title,
                    units=_optional_float(partner_units),
                ),
            )
            for nus_code, nus_title, partner_code, partner_title, partner_units, nus_units in rows
        ]
        return MappingResponse(
            degree=degree,
            university=university,
            partner_module_count=len({row.partner_course.code.upper() for row in mappings}),
            distinct_nus_module_count=len({row.nus_course.code.upper() for row in mappings}),
            mappings=mappings,
        )


def _selection_rows(result: tuple, unknown_message: str) -> list[list]:
    """Preserve readiness-before-selection errors, even when no data rows match."""

    has_degrees, has_universities, has_null_full_title, selected, rows = result
    if not has_degrees or not has_universities or has_null_full_title:
        LOG.error("Catalog core tables are not ready to serve")
        raise CatalogUnavailable(CATALOG_UNAVAILABLE_MESSAGE)
    if not selected:
        raise UnknownSelection(unknown_message)
    return rows


def _optional_float(value) -> float | None:
    """Convert a numeric database value while preserving unknown units as null."""

    return float(value) if value is not None else None


def _university_option(row, memberships: dict[int, list[int]]) -> UniversityOption:
    """Build one university option with its explicit faculty availability links."""

    university_id, name, country, city, continent, image, website, attribution = row
    return UniversityOption(
        id=int(university_id),
        name=name,
        country=country,
        city=city,
        continent=continent,
        faculty_ids=memberships.get(int(university_id), []),
        image=image,
        website=website,
        image_attribution=attribution,
    )


def _university_option_from_data(data: dict, memberships: dict[int, list[int]]) -> UniversityOption:
    """Build one university option from JSON data structure."""

    return UniversityOption(
        id=int(data['id']),
        name=data['name'],
        country=data['country'],
        city=data.get('city'),
        continent=data.get('continent'),
        faculty_ids=memberships.get(int(data['id']), []),
        image=data.get('image'),
        website=data.get('website'),
        image_attribution=data.get('image_attribution'),
    )
