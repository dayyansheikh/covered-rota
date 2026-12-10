"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { CloseIcon } from "./icons";

export function AuthModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setErr(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setErr(error.message);
      setState("idle");
    } else setState("sent");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Sign in" onMouseDown={(e) => e.stopPropagation()} className="bubble-in w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">Sign in to Covered</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-100">
            <CloseIcon />
          </button>
        </div>
        <p className="mb-4 text-sm text-zinc-600">Signing in gives you a private copy of the sample team that only you can see.</p>
        {state === "sent" ? (
          <div className="rounded-xl bg-brand-soft p-4 text-sm font-medium text-brand">Check your inbox for the magic link.</div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <input
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@yourbar.co.uk"
              className="w-full rounded-xl border border-line px-3.5 py-2.5 text-sm outline-none transition focus:border-brand"
            />
            {err && <p className="text-xs text-red-600">{err}</p>}
            <button type="submit" disabled={state === "sending" || !email} className="w-full rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark active:scale-[0.98] disabled:opacity-50">
              {state === "sending" ? "Sending..." : "Email me a magic link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
