from collections.abc import Iterable

from .catalog import Catalog
from .course_codes import normalized_course_code
from .models import Mapping


def count_partner_modules(rows: Iterable[Mapping]) -> int:
    return len({row.partner_course.code.upper() for row in rows})


def count_distinct_nus_modules(rows: Iterable[Mapping]) -> int:
    return len({row.nus_course.code.upper() for row in rows})


def pair_mappings(catalog: Catalog, degree_name: str, university_name: str) -> tuple[Mapping, ...]:
    degree = catalog.degree(degree_name)
    university = catalog.university(university_name)
    if (degree_name and degree is None) or university is None:
        raise KeyError("Unknown degree or university")
    codes = degree.codes if degree else {code for item in catalog.degrees for code in item.codes}
    return tuple(
        row
        for row in university.mappings
        if normalized_course_code(row.nus_course.code) in codes
    )


def compare_rows(catalog: Catalog, degree_name: str, university_name: str) -> list[Mapping]:
    rows = pair_mappings(catalog, degree_name, university_name)
    return [
        row.model_copy(update={"nus_course": row.nus_course.model_copy(update={"units": 4})})
        for row in sorted(rows, key=lambda row: row.nus_course.code.upper())
    ]
