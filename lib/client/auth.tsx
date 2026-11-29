"use client";

import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { setAuthHeaderProvider } from "./api";
import { getGuestId } from "./storage";

export interface AppStatus {
  features: { openai: boolean; google: boolean; googleBrowserMap: boolean; supabase: boolean; osm: boolean };
  mode: "demo" | "partial" | "full";
  supabase: { url: string; anonKey: string } | null;
  googleMapsBrowserKey: string | null;
  curatedDestinations: { slug: string; name: string; region: string; tagline: string }[];
}

interface AuthValue {
  status: AppStatus | null;
  ready: boolean;
  /** true when Supabase auth is configured */
  authEnabled: boolean;
  user: { id: string; email: string } | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AuthValue["user"]>(null);
  const sb = useRef<SupabaseClient | null>(null);
  const session = useRef<Session | null>(null);

  // Identity headers for every API call
  useEffect(() => {
    setAuthHeaderProvider(async (): Promise<Record<string, string>> => {
      if (sb.current) {
        const { data } = await sb.current.auth.getSession();
        session.current = data.session;
        return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
      }
      return { "x-guest-id": getGuestId() };
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        const res = await fetch("/api/status", { cache: "no-store" });
        const s = (await res.json()) as AppStatus;
        if (cancelled) return;
        if (s.supabase) {
          sb.current = createClient(s.supabase.url, s.supabase.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
          const { data } = await sb.current.auth.getSession();
          session.current = data.session;
          setUser(data.session?.user ? { id: data.session.user.id, email: data.session.user.email ?? "" } : null);
          const sub = sb.current.auth.onAuthStateChange((_e, sess) => {
            session.current = sess;
            setUser(sess?.user ? { id: sess.user.id, email: sess.user.email ?? "" } : null);
          });
          unsub = () => sub.data.subscription.unsubscribe();
        }
        setStatus(s);
      } catch {
        setStatus(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!sb.current) throw new Error("Sign-in isn't enabled in this setup.");
    const { error } = await sb.current.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!sb.current) throw new Error("Sign-up isn't enabled in this setup.");
    const { data, error } = await sb.current.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    await sb.current?.auth.signOut();
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ status, ready, authEnabled: Boolean(status?.supabase), user, signIn, signUp, signOut }),
    [status, ready, user, signIn, signUp, signOut]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
