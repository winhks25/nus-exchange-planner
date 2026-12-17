"use client";

import { useMemo, useState } from "react";
import RecommendDegreeField from "@/components/recommend/RecommendDegreeField";
import RecommendHero from "@/components/recommend/RecommendHero";
import FacultyCombobox from "@/components/FacultyCombobox";
import GeographicFilters from "@/components/GeographicFilters";
import LoadingState from "@/components/loading/LoadingState";
import NotFoundAnimation from "@/components/404Animation";
import UniversityCards from "@/components/UniversityCards";
import { UNAVAILABLE_MESSAGE } from "@/lib/api";
import { useCatalog, useRecommendations } from "@/lib/queries";
import {
  EMPTY_SELECTION,
  degreesForFaculty,
  selectDegree,
  selectFaculty,
  type Selection,
} from "@/lib/faculty-selection";
import {
  EMPTY_GEO_SELECTION,
  deriveGeoOptions,
  geoIdentityMatches,
  isGeoSelectionEmpty,
  reconcileGeography,
  type GeoIdentity,
  type GeoSelection,
} from "@/lib/geography";
import type { Degree, Faculty } from "@/lib/types";
import styles from "@/components/recommend/recommend.module.css";

export default function RecommendPage() {
  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data;
  const [selection, setSelection] = useState<Selection>(EMPTY_SELECTION);
  const [geo, setGeo] = useState<GeoSelection>(EMPTY_GEO_SELECTION);
  const [touched, setTouched] = useState(false);
  const recommendationsQuery = useRecommendations(selection.degree?.name ?? null);
  const results = useMemo(
    () => recommendationsQuery.data?.recommendations.filter(
      recommendation => recommendation.partner_module_count > 0,
    ),
    [recommendationsQuery.data],
  );

  // Catalog metadata supplies each recommendation university's geography.
  const universityGeo = useMemo(() => {
    const byName = new Map<string, GeoIdentity>();
    for (const university of catalog?.universities ?? []) {
      byName.set(university.name, {
        country: university.country,
        city: university.city,
        continent: university.continent,
      });
    }
    return byName;
  }, [catalog]);

  // Immediate client-side filter (FR-09/FR-10): the API rank order and the
  // per-university counts are untouched; only non-matching cards are hidden.
  const visibleResults = useMemo(() => {
    if (!results || isGeoSelectionEmpty(geo)) return results;
    return results.filter(recommendation => {
      const identity =
        universityGeo.get(recommendation.university) ?? {
          country: recommendation.country,
          city: null,
          continent: null,
        };
      return geoIdentityMatches(identity, geo);
    });
  }, [results, geo, universityGeo]);

  // True when loaded results exist but the active geography matches none.
  const geoFilteredEmpty = (results?.length ?? 0) > 0 && (visibleResults?.length ?? 0) === 0;

  // Query keys select cached results for the new degree.
  function applyTransition(next: Selection) {
    setSelection(next);
    setTouched(true);
  }

  // Direct degree selection re-derives its faculty (FR-03).
  function changeDegree(degree: Degree | null) {
    applyTransition(selectDegree(selection, degree, catalog?.faculties ?? []));
  }

  // A faculty change keeps a compatible degree and clears an incompatible one.
  function changeFaculty(faculty: Faculty | null) {
    applyTransition(selectFaculty(selection, faculty));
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

  return (
    <main className={styles.page}>
      <RecommendHero />

      {/* Catalog loading replaces page content but keeps the hero visible. */}
      {catalogQuery.isPending ? (
        <LoadingState label="Loading degree programmes…" />
      ) : catalog && (
        <>
          <div className={styles.academicFields}>
            {/* Without recorded faculties there is nothing to filter by. */}
            {catalog.faculties.length > 0 && (
              <div className={styles.facultyField}>
                <FacultyCombobox
                  faculties={catalog.faculties}
                  selected={selection.faculty}
                  onSelect={changeFaculty}
                />
              </div>
            )}
            {/* The page owns selection state; the field only presents it. */}
            <RecommendDegreeField
              degrees={degreesForFaculty(catalog.degrees, selection.faculty)}
              selected={selection.degree}
              onSelect={changeDegree}
              resultsLoading={recommendationsQuery.isLoading}
            />
          </div>
          {/* Geographic filters apply to the loaded results immediately. */}
          {catalog && (
            <div className={styles.geoFilters}>
              <GeographicFilters
                options={deriveGeoOptions(catalog.universities, geo)}
                selection={geo}
                onContinentsChange={changeContinents}
                onCountriesChange={changeCountries}
                onCitiesChange={changeCities}
              />
            </div>
          )}
        </>
      )}
      {/* Result loading keeps the hero and degree selector available. */}
      {recommendationsQuery.isLoading && (
        <LoadingState variant="results" label="Finding partner universities…" />
      )}
      {(catalogQuery.isError || recommendationsQuery.isError) && <p role="alert">{UNAVAILABLE_MESSAGE}</p>}
      {catalog && !selection.degree && touched && (
        <p className="mt-2 text-center">Choose a degree to see results.</p>
      )}
      {selection.degree && results && !recommendationsQuery.isError && (
        results.length === 0 ? (
          <div className={styles.degreeEmpty} role="status">
            <NotFoundAnimation />
            <p>Sorry, there is no university you can map your degree modules to.</p>
          </div>
        ) : geoFilteredEmpty ? (
          // Distinguish geography-matched-nothing from a degree with no results.
          <div className={styles.geoEmpty}>
            <p role="status">No universities match the selected geography.</p>
            <button
              type="button"
              className={styles.geoReset}
              onClick={() => setGeo(EMPTY_GEO_SELECTION)}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <UniversityCards
            degree={selection.degree.name}
            recommendations={visibleResults ?? results}
          />
        )
      )}
    </main>
  );
}
