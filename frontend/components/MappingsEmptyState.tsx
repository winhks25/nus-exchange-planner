import Link from "next/link";
import styles from "@/components/mappings/mappings-page.module.css";
import NotFoundAnimation from "@/components/404Animation";

export default function MappingsEmptyState() {
  return (
    <div className={styles.empty} role="status">
      <NotFoundAnimation />
      <p>
        No qualifying mappings for this degree and partner university.{" "}
        <Link href="/">back to recommend</Link>
      </p>
    </div>
  );
}
