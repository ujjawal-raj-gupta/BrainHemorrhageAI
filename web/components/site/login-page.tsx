"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { useAccess } from "@/components/site/access";
import { Atmosphere } from "@/components/site/marks";

export function LoginPage() {
  const { signIn } = useAccess();
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (next.length < 2 || password.length < 8) {
      setNotice("Enter your name and a password of at least 8 characters.");
      return;
    }
    signIn(next);
    setPassword("");
    router.replace("/");
  };

  return (
    <section className="bp-gate">
      <Atmosphere />
      <span className="bp-orbit bp-orbit-a" aria-hidden />
      <span className="bp-orbit bp-orbit-b" aria-hidden />
      <form className="bp-gate-form" onSubmit={submit} noValidate>
        <div className="bp-welcome">
          <BrainMark />
          <p className="bp-welcome-kicker">Welcome to BrainHemorrhageAI</p>
          <h1>Every pixel holds a possibility.</h1>
          <p className="bp-welcome-line">Intelligent imaging. Meaningful insights. Advancing hemorrhage research.</p>
        </div>
        <label className="bp-field">
          <span>Name</span>
          <input
            name="name"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <label className="bp-field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={8}
          />
        </label>
        {notice ? <p className="bp-alert" role="alert">{notice}</p> : null}
        <button type="submit" className="bp-fill">Enter</button>
        <Link className="bp-link on-dark" href="/terms">Read the terms →</Link>
      </form>
    </section>
  );
}

function BrainMark() {
  return (
    <svg className="bp-brain" width="44" height="44" viewBox="0 0 44 44" aria-hidden>
      <path
        d="M22 8c-3 0-5 2-6 4-2-1-5 0-6 3s0 5 2 6c-1 2-1 5 1 7 2 2 5 2 7 1 1 3 4 5 7 4 3 1 6-1 7-4 2 1 5 0 6-3s-1-5-3-6c1-2 2-4 1-6s-4-3-6-2c-1-3-4-4-6-4h-4z"
        fill="none"
        stroke="#3D5A73"
        strokeWidth="1.4"
      />
      <path d="M18 16h4M16 22h6M22 16v12M28 18v6M26 24h4" fill="none" stroke="#3D5A73" strokeWidth="1.2" />
      <circle cx="18" cy="16" r="1.2" fill="#C17C5A" />
      <circle cx="28" cy="18" r="1.2" fill="#C17C5A" />
      <circle cx="30" cy="24" r="1.2" fill="#C17C5A" />
    </svg>
  );
}
