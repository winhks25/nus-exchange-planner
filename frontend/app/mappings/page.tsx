"use client";

import { Suspense, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import MappingsEmptyState from "@/components/MappingsEmptyState";
import DegreeCombobox from "@/components/DegreeCombobox";
import FacultyCombobox from "@/components/FacultyCombobox";
import LoadingState from "@/components/loading/LoadingState";
import MappingRows from "@/components/MappingRows";
import UniversityCombobox from "@/components/UniversityCombobox";
import { useMappingsSelection } from "@/components/mappings/MappingsSelectionProvider";
import { UNAVAILABLE_MESSAGE } from "@/lib/api";
import {
  degreeBelongsToFaculty,
  degreesForFaculty,
  facultyForDegree,
  selectDegree,
  selectFaculty,
} from "@/lib/faculty-selection";
import { useCatalog, useMappings } from "@/lib/queries";
import { mergeMappingsParams } from "@/lib/mappings-navigation";
import type { Degree, Faculty, University } from "@/lib/types";

function MappingsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { selection: savedSelection, setSelection: setSavedSelection } = useMappingsSelection();

  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data;
  const [degree, setDegree] = useState<Degree | null>(null);
  const [faculty, setFaculty] = useState<Faculty | null>(null);
  const [university, setUniversity] = useState<University | null>(null);
  const [note, setNote] = useState("");
  const appliedUrl = useRef<string | null>(null);

  const readSavedSelection = useEffectEvent(() => savedSelection);

  // Derive the effective degree/university pair from the URL plus remembered
  // state. Query keys depend only on these strings.
  const effective = useMemo(
    () => mergeMappingsParams(params, savedSelection),
    [params, savedSelection]
  );
  const effectiveDegreeName = effective.degreeName;
  const effectiveUniversityName = effective.universityName;

  // Fetch in parallel with the catalog, including on deep links.
  const mappingsQuery = useMappings(effectiveDegreeName, effectiveUniversityName);

  // Hydrate selections by merging URL search parameters with remembered selections.
  useEffect(() => {
    if (!catalog) return;
    const query = params.toString();
    if (appliedUrl.current === query) return;
    appliedUrl.current = query;

    // Merge URL query with remembered Mappings selections (US5).
    // Remembered state is a fallback when a URL changes, not a trigger to
    // rehydrate the old URL while a selector's router update is pending.
    const merged = mergeMappingsParams(params, readSavedSelection());

    // Lookup matching objects in the loaded catalog.
    const validDegree = merged.degreeName
      ? catalog.degrees.find(item => item.name === merged.degreeName) || null
      : null;
    const validFaculty = merged.facultyName
      ? catalog.faculties.find(item => item.name === merged.facultyName) || null
      : null;
    const validUniversity = merged.universityName
      ? catalog.universities.find(item => item.name === merged.universityName) || null
      : null;

    // Preserve an explicitly selected compatible faculty (FR-04).
    // Derive a faculty only when degree has memberships and faculty was not explicitly set or cleared.
    let nextFaculty = validFaculty;
    if (validDegree && nextFaculty && !degreeBelongsToFaculty(validDegree, nextFaculty)) {
      nextFaculty = null;
    } else if (validDegree && !nextFaculty && !merged.cleared.faculty && !merged.facultyName) {
      nextFaculty = facultyForDegree(validDegree, catalog.faculties);
    }

    // Apply selections together to avoid partial renders.
    setDegree(validDegree);
    setFaculty(nextFaculty);
    setUniversity(validUniversity);
    setSavedSelection({
      degree: validDegree,
      faculty: nextFaculty,
      university: validUniversity,
    });

    // Report stale or unknown selections without silently choosing another degree.
    const unknownSelection =
      (Boolean(merged.degreeName) && !validDegree) ||
      (Boolean(merged.universityName) && !validUniversity);
    setNote(
      unknownSelection
        ? "This link contains an unknown degree or partner university. Please choose a valid option."
        : Boolean(merged.facultyName) && !validFaculty
          ? "This link contains an unknown faculty. Please choose a valid option."
          : ""
    );

    // Sync URL if merged parameters expanded beyond the initial query string.
    const hasUnknownParams =
      unknownSelection || (Boolean(merged.facultyName) && !validFaculty);
    if (!hasUnknownParams) {
      const next = new URLSearchParams();
      if (nextFaculty) next.set("faculty", nextFaculty.name);
      else if (merged.cleared.faculty) next.set("faculty", "");
      if (validDegree) next.set("degree", validDegree.name);
      else if (merged.cleared.degree) next.set("degree", "");
      if (validUniversity) next.set("uni", validUniversity.name);
      else if (merged.cleared.uni) next.set("uni", "");
      for (const [key, value] of merged.otherParams.entries()) {
        next.append(key, value);
      }
      const nextQuery = next.toString();
      if (nextQuery !== query && (merged.degreeName || merged.facultyName || merged.universityName)) {
        appliedUrl.current = nextQuery;
        router.replace(`/mappings${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false });
      }
    }
  }, [catalog, params, router, setSavedSelection]);

  // All selector writes go through one update so the URL, state and the
  // request-invalidating pair stay consistent.
  function update(
    nextDegree: Degree | null,
    nextFaculty: Faculty | null,
    nextUniversity: University | null
  ) {
    setDegree(nextDegree);
    setFaculty(nextFaculty);
    setUniversity(nextUniversity);
    setSavedSelection({
      degree: nextDegree,
      faculty: nextFaculty,
      university: nextUniversity,
    });
    setNote("");

    const next = new URLSearchParams(params.toString());
    next.set("faculty", nextFaculty?.name ?? "");
    next.set("degree", nextDegree?.name ?? "");
    next.set("uni", nextUniversity?.name ?? "");
    appliedUrl.current = next.toString();
    router.replace(`/mappings${next.size ? `?${next.toString()}` : ""}`, { scroll: false });
  }

  // A faculty change reconciles the degree (FR-04) and keeps the university.
  function changeFaculty(faculty: Faculty | null) {
    const next = selectFaculty({ degree, faculty }, faculty);
    update(next.degree, next.faculty, university);
  }

  // A direct degree selection re-derives the faculty (FR-03) and keeps the university.
  function changeDegree(degreeValue: Degree | null) {
    const next = selectDegree({ degree, faculty }, degreeValue, catalog?.faculties ?? []);
    update(next.degree, next.faculty, university);
  }

  // The currently displayed pair is the catalog-validated selection.
  const ready = degree !== null && university !== null;
  const pairMatches = ready && degree.name === effectiveDegreeName &&
    university.name === effectiveUniversityName;
  const activeResult = pairMatches ? mappingsQuery.data : undefined;
  const activeError = pairMatches && mappingsQuery.isError;

  // Documented prompt when a partner university is chosen without a degree (FR-20).
  const noDegreePrompt =
    !note && university && !degree
      ? "Please select a degree programme to view course mappings for this partner university."
      : "";
  const displayNote = note || noDegreePrompt;

  return (
    <main>
      <div className="hero">
        <h1>Module Mappings</h1>
        
      </div>

      {!catalog ? (
        catalogQuery.isError ? (
          <p role="alert">{UNAVAILABLE_MESSAGE}</p>
        ) : (
          <LoadingState label="Loading choices…" />
        )
      ) : (
        <>
          {/* Catalog loading replaces page content until the selectors are ready. */}
          <div className="selectors">
            {/* Without recorded faculties there is nothing to filter by. */}
            {catalog.faculties.length > 0 && (
              <FacultyCombobox
                faculties={catalog.faculties}
                selected={faculty}
                onSelect={changeFaculty}
              />
            )}
            <DegreeCombobox
              degrees={degreesForFaculty(catalog.degrees, faculty)}
              selected={degree}
              onSelect={changeDegree}
            />
            <UniversityCombobox
              universities={catalog.universities}
              selected={university}
              onSelect={value => update(degree, faculty, value)}
            />
          </div>
          {displayNote && <p role="status" className="note">{displayNote}</p>}
          {/* Result loading keeps the hero and selectors available. */}
          {ready && !activeResult && !activeError && (
            <LoadingState variant="results" label="Loading mappings…" />
          )}
          {activeError && <p role="alert">{UNAVAILABLE_MESSAGE}</p>}
          {activeResult && (
            <section>
              <div className="result-summary" role="group" aria-label="Mapping counts">
                <p className="result-count">
                  <strong>{activeResult.partner_module_count}</strong> mappable partner modules ·{" "}
                  <strong>{activeResult.distinct_nus_module_count}</strong> distinct NUS modules ·{" "}
                  <strong>{activeResult.mappings.length}</strong> mappings
                </p>
                <p className="result-note">
                  One NUS module can have several partner mappings, and one partner module may appear
                  in more than one mapping row.
                </p>
              </div>
              {activeResult.mappings.length ? (
                <>
                  <div className="mapping-legend" aria-label="Module colors">
                    <span>
                      <span className="mapping-legend-dot mapping-legend-dot-nus" aria-hidden="true" />
                      NUS Module
                    </span>
                    <span>
                      <span className="mapping-legend-dot mapping-legend-dot-partner" aria-hidden="true" />
                      {university?.name} Module
                    </span>
                  </div>
                  <MappingRows mappings={activeResult.mappings} />
                </>
              ) : (
                <MappingsEmptyState />
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}

export default function MappingsPage() {
  // The Suspense fallback owns a single main landmark while the page suspends.
  return (
    <Suspense
      fallback={
        <main>
          <LoadingState label="Loading choices…" />
        </main>
      }
    >
      <MappingsContent />
    </Suspense>
  );
}
