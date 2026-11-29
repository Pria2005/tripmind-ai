"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Topo } from "@/components/Topo";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/client/auth";

export default function LoginPage() {
  const { ready, authEnabled, user, signIn, signUp } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (ready && user) router.replace("/dashboard");
  }, [ready, user, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Use at least 8 characters for your password.");
    setBusy(true);
    try {
      if (mode === "in") {
        await signIn(email, password);
        router.replace("/dashboard");
      } else {
        const r = await signUp(email, password);
        if (r.needsConfirmation) setNotice("Check your inbox to confirm your email, then sign in.");
        else router.replace("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative overflow-hidden">
      <Topo seed={91} rings={14} size={900} className="pointer-events-none absolute inset-0 h-full w-full text-moss-700/10" />
      <div className="container-page relative grid min-h-[70vh] place-items-center py-20">
        <div className="ticket ticket-notch w-full max-w-md p-8 sm:p-10">
          <p className="eyebrow">{authEnabled ? (mode === "in" ? "Welcome back" : "Create an account") : "Accounts"}</p>
          <h1 className="mt-2 font-display text-[36px] font-medium leading-tight text-ink">{authEnabled ? (mode === "in" ? "Sign in to TripMind" : "Start your travel drawer") : "No sign-in needed"}</h1>

          {!ready ? (
            <p className="mt-8 flex items-center gap-2 text-ink-muted"><Loader2 className="animate-spin" size={16} /> Loading…</p>
          ) : !authEnabled ? (
            <div className="mt-5 space-y-4 text-[14.5px] leading-relaxed text-ink-muted">
              <p>This copy of TripMind is running in local mode, so your trips are stored on this machine under an anonymous guest id. To enable real accounts, add your Supabase keys to <code className="rounded bg-paper-200 px-1.5 py-0.5 text-[13px]">.env.local</code>.</p>
              <Button onClick={() => router.push("/planner")}>Start planning</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Email</span>
                <input className="field" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold">Password</span>
                <input className="field" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              {error && <p className="rounded-xl bg-clay-50 px-3.5 py-2.5 text-[13px] text-clay-700" role="alert">{error}</p>}
              {notice && <p className="rounded-xl bg-moss-50 px-3.5 py-2.5 text-[13px] text-moss-800" role="status">{notice}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" size={18} /> : null}{mode === "in" ? "Sign in" : "Create account"}</Button>
              <p className="text-center text-[13px] text-ink-muted">
                {mode === "in" ? "New here?" : "Already have an account?"}{" "}
                <button type="button" className="font-semibold text-clay-600 hover:underline" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); setNotice(""); }}>{mode === "in" ? "Create an account" : "Sign in"}</button>
              </p>
            </form>
          )}
          <p className="mt-8 border-t border-dashed border-ink/20 pt-5 text-[12px] text-ink-faint"><Link href="/" className="hover:text-ink">← Back to the front page</Link></p>
        </div>
      </div>
    </div>
  );
}
