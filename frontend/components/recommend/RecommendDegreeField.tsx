import { useEffect, useRef, useState } from "react";
import DegreeCombobox from "@/components/DegreeCombobox";
import type { Degree } from "@/lib/types";
import styles from "./recommend.module.css";

type Props = {
  degrees: Degree[];
  selected: Degree | null;
  onSelect: (degree: Degree | null) => void;
  resultsLoading: boolean;
};

// Presentation frame; the page keeps selection and request state.
export default function RecommendDegreeField({ degrees, selected, onSelect, resultsLoading }: Props) {
  const fieldRef = useRef<HTMLDivElement>(null);

  const [scrollPending, setScrollPending] = useState(false);

  function selectDegree(degree: Degree | null) {
    onSelect(degree);
    setScrollPending(degree !== null);
  }

  useEffect(() => {
    if (!scrollPending || resultsLoading) return;

    // Wait for results to provide enough page height to align the field.
    const frame = requestAnimationFrame(() => {
      fieldRef.current?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
      setScrollPending(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollPending, resultsLoading]);

  return (
    <div ref={fieldRef} className={styles.degreeField}>
      <DegreeCombobox
        degrees={degrees}
        selected={selected}
        onSelect={selectDegree}
        label="Degree Programme"
        placeholder="Choose your degree programme"
      />
    </div>
  );
}
