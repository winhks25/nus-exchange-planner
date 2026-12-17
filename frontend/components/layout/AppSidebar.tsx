"use client";

import { ArrowRightLeft, Search, University } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./app-shell.module.css";

// Lucide icons stay decorative; link labels provide the accessible names.
const NAV_ITEMS = [
  { href: "/", label: "Recommend", Icon: Search, iconClass: styles.searchIcon },
  { href: "/mappings", label: "Mappings", Icon: ArrowRightLeft, iconClass: styles.mappingsIcon },
  { href: "/universities", label: "Universities", Icon: University, iconClass: styles.universityIcon },
];

export default function AppSidebar() {
  // The current path is the single source of the active link state.
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className={styles.sideNav}>
      {NAV_ITEMS.map(({ href, label, Icon, iconClass }) => (
        <Link
          key={href}
          href={href}
          className={styles.navLink}
          aria-current={pathname === href ? "page" : undefined}
        >
          <Icon className={iconClass} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
