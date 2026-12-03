"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { RESEARCH_DISCLAIMER } from "@/lib/constants";

import { AccessProvider, useAccess } from "@/components/site/access";
import { Emblem, RailIcon } from "@/components/site/marks";
import { RunKeeper } from "@/components/site/run-keeper";

const NAV = [
  { href: "/", label: "Opening", icon: "home" },
  { href: "/upload", label: "Upload a scan", icon: "upload", upload: true },
  { href: "/analyse", label: "Analyse a scan", icon: "scan" },
  { href: "/running", label: "Running", icon: "brain" },
  { href: "/report", label: "Report", icon: "terms" },
  { href: "/published", label: "Published results", icon: "bars" },
  { href: "/external", label: "External check", icon: "out" },
  { href: "/methods", label: "Methods", icon: "rule" },
  { href: "/terms", label: "Terms", icon: "terms" },
] as const;

const OPEN = new Set(["/login", "/terms"]);

export function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <AccessProvider>
      <FrameBody>{children}</FrameBody>
    </AccessProvider>
  );
}

function backdropIsLight(start: Element | null): boolean {
  let node: Element | null = start;
  while (node && node !== document.documentElement) {
    const color = getComputedStyle(node).backgroundColor;
    const match = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
    if (match) {
      const alpha = match[4] === undefined ? 1 : Number(match[4]);
      if (alpha > 0.35) {
        const red = Number(match[1]);
        const green = Number(match[2]);
        const blue = Number(match[3]);
        const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
        return luminance > 0.62;
      }
    }
    node = node.parentElement;
  }
  return false;
}

function FrameBody({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  const [onLight, setOnLight] = useState(false);
  const whoRef = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  const router = useRouter();
  const { ready, name, signOut } = useAccess();

  useEffect(() => {
    const node = whoRef.current;
    if (!node) return;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = node.getBoundingClientRect();
        const x = Math.min(window.innerWidth - 2, Math.max(2, rect.left + rect.width / 2));
        const y = Math.min(window.innerHeight - 2, Math.max(2, rect.top + rect.height / 2));
        const previous = node.style.pointerEvents;
        node.style.pointerEvents = "none";
        const hit = document.elementFromPoint(x, y);
        node.style.pointerEvents = previous;
        setOnLight(backdropIsLight(hit));
      });
    };
    read();
    document.addEventListener("scroll", read, { passive: true, capture: true });
    window.addEventListener("resize", read);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", read, true);
      window.removeEventListener("resize", read);
    };
  }, [path, name]);

  useEffect(() => {
    if (!ready) return;
    if (!name && !OPEN.has(path)) router.replace("/login");
    if (name && path === "/login") router.replace("/");
  }, [ready, name, path, router]);

  if (!ready || (!name && !OPEN.has(path))) {
    return <div className="bp bp-gate" aria-busy="true" />;
  }

  if (!name) {
    return <div className="bp">{children}</div>;
  }

  return (
    <div className={`bp bp-stage ${open ? "is-open" : "is-shut"} ${path === "/" ? "is-opening" : ""}`}>
      <RunKeeper />
      <button type="button" ref={whoRef} className={`bp-who${onLight ? " is-on-light" : ""}`} onClick={signOut} aria-label={`Sign out ${name}`}>
        {name}
      </button>
      <aside className={`bp-rail ${open ? "is-open" : "is-shut"}`} aria-label="Index">
        <button
          type="button"
          className="bp-rail-toggle"
          aria-expanded={open}
          aria-controls="bp-rail-nav"
          onClick={() => setOpen((value) => !value)}
        >
          <RailIcon name="fold" />
          {open ? <span>Index</span> : <span className="sr-only">Open index</span>}
        </button>
        <nav id="bp-rail-nav">
          {NAV.map((item) => {
            const current = item.href === "/" ? path === "/" : path.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={`${current ? "is-current" : ""} ${"upload" in item ? "is-upload" : ""}`}
              >
                <RailIcon name={item.icon} />
                {open ? <span className="label">{item.label}</span> : <span className="sr-only">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>
      {children}
      <footer className="bp-foot">
        <Emblem small />
        <p className="invite">Measure the bleed. Do not diagnose it.</p>
        <p className="bp-proof">Macro Dice <b>0.489</b> · ensemble</p>
        <div className="bp-meta">
          <span>Local research build</span>
          <span className="center">
            <Link className="bp-pill" href="/upload">Upload a scan</Link>
            <Link className="bp-pill" href="/published">Published results</Link>
          </span>
          <span className="right">Not a medical device</span>
        </div>
        <div className="bp-dir">
          <div>
            <h3>Workspace</h3>
            <Link href="/upload">Upload a scan</Link>
            <Link href="/analyse">Analyse a scan</Link>
          </div>
          <div>
            <h3>Evidence</h3>
            <Link href="/published">Published results</Link>
            <Link href="/external">External check</Link>
            <Link href="/methods">Methods</Link>
          </div>
          <div>
            <h3>Sources</h3>
            <Link href="/published">BHSD, Wu et al.</Link>
            <Link href="/external">Seg-CQ500, Spahr et al.</Link>
            <Link href="/terms">Terms and conditions</Link>
          </div>
        </div>
        <p className="bp-legal">{RESEARCH_DISCLAIMER}</p>
      </footer>
    </div>
  );
}
