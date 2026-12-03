"use client";

import { animated, useInView, useSpring } from "@react-spring/web";
import type { ReactNode } from "react";

import { restrained } from "@/lib/motion/physics";

export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const [ref, springs] = useInView(
    () => ({
      from: { opacity: 0, y: 10 },
      to: { opacity: 1, y: 0 },
      delay,
      config: restrained,
    }),
    { once: true, rootMargin: "0px 0px -8% 0px" },
  );

  return (
    <animated.div
      ref={ref}
      className={className}
      style={{
        opacity: springs.opacity,
        transform: springs.y.to((y) => `translate3d(0, ${y}px, 0)`),
      }}
    >
      {children}
    </animated.div>
  );
}

/** Press feedback on a control. Transform only. */
export function usePressSpring() {
  const [springs, api] = useSpring(() => ({ scale: 1, config: restrained }), []);
  return {
    style: { transform: springs.scale.to((scale) => `scale(${scale})`) },
    onPointerDown: () => api.start({ scale: 0.98 }),
    onPointerUp: () => api.start({ scale: 1 }),
    onPointerLeave: () => api.start({ scale: 1 }),
    animated,
  };
}
