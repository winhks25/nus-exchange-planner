import AirplaneAnimation from "./AirplaneAnimation";
import styles from "./recommend.module.css";

export default function RecommendHero() {
  return (
    <div className={styles.hero} data-testid="recommend-hero">
      <div className={styles.composition}>
        <h1 className={styles.heading}>
          <span className={styles.intro}>Ready to</span>{" "}
          <span className={styles.title}>Study <span className={styles.underline}>Abroad?</span></span>
        </h1>

        <AirplaneAnimation />

      </div>
    </div>
  );
}
