"use client";

import { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "bhai-local-name";

type Access = {
  ready: boolean;
  name: string | null;
  signIn: (name: string) => void;
  signOut: () => void;
};

const AccessContext = createContext<Access | null>(null);

export function AccessProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    setName(window.sessionStorage.getItem(STORAGE_KEY));
    setReady(true);
  }, []);

  const signIn = (next: string) => {
    window.sessionStorage.setItem(STORAGE_KEY, next);
    setName(next);
  };

  const signOut = () => {
    window.sessionStorage.removeItem(STORAGE_KEY);
    setName(null);
  };

  return <AccessContext.Provider value={{ ready, name, signIn, signOut }}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const value = useContext(AccessContext);
  if (!value) throw new Error("useAccess must be used inside AccessProvider");
  return value;
}
