import Link from "next/link";
import styles from "@/components/mappings/mappings-page.module.css";
import NotFoundAnimation from "@/components/404Animation";

export default function MappingsEmptyState({ hasDegree = true }: { hasDegree?: boolean }) {
  return (
    <div className={styles.empty} role="status">
      <NotFoundAnimation />
      <p>
        No qualifying mappings for {hasDegree ? "this degree and partner university" : "this partner university"}.{" "}
        <Link href="/">back to recommend</Link>
      </p>
    </div>
  );
}
