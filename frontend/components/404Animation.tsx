"use client";

import { useEffect, useRef } from "react";
import type { AnimationItem } from "lottie-web";
import styles from "./404Animation.module.css";

export default function NotFoundAnimation({ className }: { className?: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let animation: AnimationItem | undefined;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => {
      if (reducedMotion.matches) animation?.goToAndStop(0, true);
      else animation?.play();
    };

    void import("lottie-web").then(({ default: lottie }) => {
      if (disposed || !container.current) return;
      animation = lottie.loadAnimation({
        container: container.current,
        renderer: "svg",
        loop: true,
        autoplay: !reducedMotion.matches,
        path: "/animations/404Animation.json",
        rendererSettings: { focusable: false },
      });
      reducedMotion.addEventListener("change", updateMotion);
    });

    return () => {
      disposed = true;
      reducedMotion.removeEventListener("change", updateMotion);
      animation?.destroy();
    };
  }, []);

  return <div ref={container} className={[styles.animation, className].filter(Boolean).join(" ")} aria-hidden="true" data-testid="404-animation" />;
}
