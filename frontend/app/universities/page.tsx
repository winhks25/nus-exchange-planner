"use client";

import { useMemo, useState } from "react";
import FacultyCombobox from "@/components/FacultyCombobox";
import GeographicFilters from "@/components/GeographicFilters";
import LoadingState from "@/components/loading/LoadingState";
import UniversityDirectoryCard from "@/components/universities/UniversityDirectoryCard";
import { UNAVAILABLE_MESSAGE } from "@/lib/api";
import {
  EMPTY_GEO_SELECTION,
  deriveGeoOptions,
  isGeoSelectionEmpty,
  reconcileGeography,
  type GeoSelection,
} from "@/lib/geography";
import { useCatalog } from "@/lib/queries";
import { filterUniversities } from "@/lib/university-filters";
import type { Faculty } from "@/lib/types";
import styles from "@/components/universities/universities.module.css";

export default function UniversitiesPage() {
  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data;
  const [faculty, setFaculty] = useState<Faculty | null>(null);
  const [geo, setGeo] = useState<GeoSelection>(EMPTY_GEO_SELECTION);
  // The directory is a client-side view of the complete catalog; no filters
  // return every partner, including partners without availability links.
  const visibleUniversities = useMemo(
    () => (catalog ? filterUniversities(catalog.universities, faculty, geo) : []),
    [catalog, faculty, geo]
  );

  const filtersActive = faculty !== null || !isGeoSelectionEmpty(geo);
  const filteredEmpty = filtersActive && visibleUniversities.length === 0;

  // Clearing the faculty restores partners with no recorded availability.
  function changeFaculty(value: Faculty | null) {
    setFaculty(value);
  }

  // Parent changes reconcile dependent selections in one transition (FR-07).
  function changeContinents(values: string[]) {
    if (!catalog) return;
    setGeo(current => reconcileGeography(catalog.universities, current, { continents: values }));
  }

  function changeCountries(values: string[]) {
    if (!catalog) return;
    setGeo(current => reconcileGeography(catalog.universities, current, { countries: values }));
  }

  function changeCities(values: string[]) {
    setGeo(current => ({ ...current, cities: values }));
  }

  function resetFilters() {
    setFaculty(null);
    setGeo(EMPTY_GEO_SELECTION);
  }

  return (
    <main>
      <div className="hero">
        <h1>Partner universities.</h1>
        <p>Browse every exchange partner, optionally restricted by faculty and location.</p>
      </div>

      {catalogQuery.isPending && (
        <LoadingState label="Loading partner universities…" />
      )}

      {catalogQuery.isError && (
        <div className={styles.errorState} role="alert">
          <p>{UNAVAILABLE_MESSAGE}</p>
          <button type="button" className={styles.retry} onClick={() => void catalogQuery.refetch()}>
            Retry
          </button>
        </div>
      )}

      {catalog && (
        <>
          <div className={styles.controls}>
            {/* Without recorded faculties there is nothing to filter by. */}
            {catalog.faculties.length > 0 && (
              <FacultyCombobox
                faculties={catalog.faculties}
                selected={faculty}
                onSelect={changeFaculty}
              />
            )}
            {catalog && (
              <GeographicFilters
                options={deriveGeoOptions(catalog.universities, geo)}
                selection={geo}
                onContinentsChange={changeContinents}
                onCountriesChange={changeCountries}
                onCitiesChange={changeCities}
              />
            )}
          </div>

          {catalog.universities.length === 0 ? (
            <p className={styles.empty}>No partner universities are recorded yet.</p>
          ) : filteredEmpty ? (
            <div className={styles.emptyState}>
              <p role="status">No universities match the selected filters.</p>
              <button type="button" className={styles.retry} onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          ) : (
            <section aria-label="Partner universities" className={styles.grid}>
              {visibleUniversities.map(university => (
                <UniversityDirectoryCard
                  key={university.name}
                  university={university}
                />
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
