import Link from "next/link";
import NotFoundAnimation from "@/components/404Animation";

export default function MappingsEmptyState() {
  return (
    <div className="empty-state text-center" role="status">
      <NotFoundAnimation />
      <p>
        No qualifying mappings for this degree and partner university.{" "}
        <Link href="/">back to recommend</Link>
      </p>
    </div>
  );
}
