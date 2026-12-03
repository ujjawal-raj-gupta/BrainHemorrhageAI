"use client";

import { Globals } from "@react-spring/web";
import { useEffect } from "react";

/** Skip spring frames when the reader asks for reduced motion. */
export function ReducedMotion() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => Globals.assign({ skipAnimation: media.matches });
    apply();
    media.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      Globals.assign({ skipAnimation: false });
    };
  }, []);
  return null;
}
