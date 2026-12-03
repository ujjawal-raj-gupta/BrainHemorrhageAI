"use client";

import { animated, useSpring } from "@react-spring/web";

import { sweep } from "@/lib/motion/physics";

/** Indeterminate bar while a stage has no known length. */
export function StageSweep() {
  const springs = useSpring({
    from: { x: -110 },
    to: { x: 260 },
    loop: true,
    config: sweep,
  });

  return (
    <animated.div
      aria-hidden
      className="absolute inset-y-0 w-2/5 bg-primary/70"
      style={{ transform: springs.x.to((x) => `translate3d(${x}%, 0, 0)`) }}
    />
  );
}

export function PulseBlock({ className }: { className?: string }) {
  const springs = useSpring({
    from: { opacity: 0.35 },
    to: { opacity: 0.85 },
    loop: { reverse: true },
    config: { tension: 80, friction: 20, precision: 0.01 },
  });

  return <animated.div aria-hidden className={className} style={{ opacity: springs.opacity }} />;
}
