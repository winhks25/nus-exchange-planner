import Link from "next/link";
import Image from "next/image";
import logo from "./study-abroad-logo.png";
import styles from "./app-shell.module.css";

// Shared branding appears on every route.
export default function AppHeader() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.logo} aria-label="NUS Exchange Planner home">
        <Image src={logo} alt="Study abroad globe logo" width={48} height={48} />
      </Link>
      <Link href="/" className={styles.brand}>
        NUS Exchange Planner
      </Link>
    </header>
  );
}
