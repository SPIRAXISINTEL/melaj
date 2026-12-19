"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "./toast";

export default function AuthScreen({ mode, brandName, tagline, logoPath }) {
  const router = useRouter();
  const isLogin = mode === "login";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/auth/${isLogin ? "login" : "signup"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong");
        setBusy(false);
        return;
      }
      toast(isLogin ? "Welcome back 👋" : "Workspace created 🎉", "success");
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error — please try again");
      setBusy(false);
    }
  }

  async function useDemo() {
    setBusy(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "demo@melaj.app", password: "demo1234" }),
    });
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
    } else {
      setBusy(false);
      setError("Could not start demo session");
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* brand panel */}
      <div className="relative hidden overflow-hidden bg-[#17161f] lg:block">
        <div
          className="absolute -left-32 -top-32 h-96 w-96 rounded-full opacity-40 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, var(--color-brand-from), transparent 65%)",
          }}
        />
        <div
          className="absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full opacity-35 blur-3xl"
          style={{
            background:
              "radial-gradient(circle, var(--color-brand-to), transparent 65%)",
          }}
        />
        <div className="grid-dots absolute inset-0 opacity-[0.12]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-surface shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoPath} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              {brandName}
            </span>
          </div>
          <div className="max-w-md">
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight text-white">
              Own your email.
              <br />
              <span
                className="bg-clip-text text-transparent"
                style={{
                  backgroundImage:
                    "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))",
                }}
              >
                No monthly fees.
              </span>
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-white/60">
              {tagline}
            </p>
            <ul className="mt-8 space-y-3 text-sm text-white/75">
              {[
                "Mail server + newsletters in one suite",
                "Unlimited sending on your own infrastructure",
                "Advanced analytics, automations and templates",
                "Your data never leaves your server",
              ].map((f) => (
                <li key={f} className="flex items-center gap-2.5">
                  <span
                    className="flex h-5 w-5 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white"
                    style={{
                      background:
                        "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))",
                    }}
                  >
                    ✓
                  </span>
                  {f}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-white/35">
            White-label edition · built on the spirit of open-source mail
          </p>
        </div>
      </div>

      {/* form panel */}
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-surface ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoPath} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="text-base font-bold">{brandName}</span>
          </div>

          <h2 className="text-2xl font-bold tracking-tight">
            {isLogin ? "Welcome back" : "Create your workspace"}
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            {isLogin
              ? "Sign in to your self-hosted dashboard."
              : "Start sending in minutes — free forever."}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            {!isLogin && (
              <div>
                <label className="label" htmlFor="name">
                  Full name
                </label>
                <input
                  id="name"
                  className="input"
                  placeholder="Sam Rivera"
                  value={form.name}
                  onChange={set("name")}
                  required
                />
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                className="input"
                placeholder="you@company.com"
                value={form.email}
                onChange={set("email")}
                required
                autoComplete="email"
              />
            </div>
            <div>
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                className="input"
                placeholder={isLogin ? "Your password" : "At least 6 characters"}
                value={form.password}
                onChange={set("password")}
                required
                minLength={6}
                autoComplete={isLogin ? "current-password" : "new-password"}
              />
            </div>

            {error && (
              <p className="rounded-xl bg-[var(--color-fail-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-fail-fg)]">
                {error}
              </p>
            )}

            <button className="btn btn-primary w-full" disabled={busy}>
              {busy
                ? "Please wait…"
                : isLogin
                  ? "Sign in"
                  : "Create workspace"}
            </button>
          </form>

          {isLogin && (
            <>
              <button
                onClick={useDemo}
                disabled={busy}
                className="btn btn-secondary mt-3 w-full"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    background:
                      "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))",
                  }}
                />
                Explore the demo workspace
              </button>
              <p className="mt-2.5 text-center text-xs text-muted">
                demo@melaj.app · demo1234
              </p>
            </>
          )}

          <p className="mt-7 text-center text-sm text-muted">
            {isLogin ? "New to Melaj? " : "Already have an account? "}
            <Link
              href={isLogin ? "/signup" : "/login"}
              className="font-semibold"
              style={{ color: "var(--color-brand)" }}
            >
              {isLogin ? "Create a workspace" : "Sign in"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
