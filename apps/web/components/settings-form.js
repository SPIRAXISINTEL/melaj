"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "./toast";

function Section({ title, sub, children, footer }) {
  return (
    <section className="card card-pad">
      <div className="mb-4">
        <h2 className="section-title">{title}</h2>
        <p className="section-sub">{sub}</p>
      </div>
      {children}
      {footer}
    </section>
  );
}

export default function SettingsForm({ settings, user, brands, accents }) {
  const router = useRouter();
  const fileRef = useRef(null);

  const [brand, setBrand] = useState({
    name: settings.name || settings.brand_name || "Melaj",
    tagline: settings.tagline || "",
    accent: settings.accent || "orchid",
    logo_path: settings.logo_path || "/logo.png",
  });
  const [newBrand, setNewBrand] = useState("");
  const [sender, setSender] = useState({
    sender_name: settings.sender_name || "",
    sender_email: settings.sender_email || "",
    reply_to: settings.reply_to || "",
    support_email: settings.support_email || "",
  });
  const [account, setAccount] = useState({
    name: user?.name || "",
    email: user?.email || "",
    current_password: "",
    password: "",
  });
  const [busy, setBusy] = useState("");

  async function post(url, body, okMsg) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Save failed");
    if (okMsg) toast(okMsg, "success");
    router.refresh();
    return data;
  }

  function previewAccent(key) {
    const a = accents[key];
    if (!a) return;
    const root = document.documentElement;
    root.style.setProperty("--color-brand", a.solid);
    root.style.setProperty("--color-brand-from", a.from);
    root.style.setProperty("--color-brand-to", a.to);
  }

  async function switchBrand(id) {
    try {
      await post("/api/brands/active", { id }, "Brand switched");
    } catch (e) {
      toast(e.message, "error");
    }
  }

  async function createBrand(e) {
    e.preventDefault();
    if (!newBrand.trim()) return;
    setBusy("create");
    try {
      const data = await post(
        "/api/settings",
        { __create: true, name: newBrand.trim() },
        `Brand “${newBrand.trim()}” created`
      );
      setNewBrand("");
      if (data.id) await post("/api/brands/active", { id: data.id });
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy("");
    }
  }

  async function saveBrand(e) {
    e.preventDefault();
    setBusy("brand");
    try {
      await post("/api/settings", brand, "Branding saved — whole app re-skinned ✨");
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy("");
    }
  }

  async function saveSender(e) {
    e.preventDefault();
    setBusy("sender");
    try {
      await post("/api/settings", sender, "Sender identity saved");
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy("");
    }
  }

  async function saveAccount(e) {
    e.preventDefault();
    setBusy("account");
    try {
      const body = { name: account.name, email: account.email };
      if (account.password) {
        body.current_password = account.current_password;
        body.password = account.password;
      }
      await post("/api/settings/account", body, "Account updated");
      setAccount({ ...account, current_password: "", password: "" });
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy("");
    }
  }

  async function uploadLogo(file) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/settings/logo", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setBrand((b) => ({ ...b, logo_path: data.path }));
      toast("Logo updated", "success");
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
    }
  }

  async function resetLogo() {
    setBrand((b) => ({ ...b, logo_path: "/logo.png" }));
    try {
      await post("/api/settings", { logo_path: "/logo.png" }, "Logo reset");
    } catch (e) {
      toast(e.message, "error");
    }
  }

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Multi-tenant white-label: create brands, switch between them, and
          configure sender identity per brand.
        </p>
      </div>

      {/* ---------- brands ---------- */}
      <Section
        title="Brands"
        sub="One install, many white-label identities. The active brand drives the whole UI."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {brands.map((b) => (
            <button
              key={b.id}
              onClick={() => switchBrand(b.id)}
              className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                b.id === settings.id
                  ? "border-transparent bg-[var(--color-active)]"
                  : "border-line hover:border-[var(--color-line-strong)]"
              }`}
              style={
                b.id === settings.id
                  ? { boxShadow: "inset 0 0 0 2px var(--color-brand)" }
                  : undefined
              }
            >
              <span className="flex h-10 w-10 flex-none items-center justify-center overflow-hidden rounded-xl bg-surface ring-1 ring-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.logo_path} alt="" className="h-full w-full object-cover" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-ink">{b.name}</span>
                <span className="block truncate text-xs text-muted">
                  {b.sender_email || "no sender set"}
                </span>
              </span>
              {b.id === settings.id && (
                <span className="badge badge-brand ml-auto">Active</span>
              )}
            </button>
          ))}
        </div>
        <form onSubmit={createBrand} className="mt-3.5 flex gap-2">
          <input
            className="input"
            placeholder="New brand name (e.g. Acme Mail)"
            value={newBrand}
            onChange={(e) => setNewBrand(e.target.value)}
          />
          <button disabled={busy === "create"} className="btn btn-primary flex-none">
            {busy === "create" ? "Creating…" : "+ Create"}
          </button>
        </form>
      </Section>

      {/* ---------- branding ---------- */}
      <Section
        title="Branding"
        sub="Applied instantly across nav, buttons, charts, badges and gradients."
        footer={
          <div className="mt-4 flex justify-end">
            <button
              onClick={saveBrand}
              disabled={busy === "brand"}
              className="btn btn-primary"
            >
              {busy === "brand" ? "Saving…" : "Save branding"}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-5">
            <div className="text-center">
              <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-surface ring-1 ring-line shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={brand.logo_path}
                  alt="Current logo"
                  className="h-full w-full object-cover"
                />
              </span>
              <div className="mt-2 flex justify-center gap-2">
                <button
                  onClick={() => fileRef.current?.click()}
                  className="text-[11px] font-bold"
                  style={{ color: "var(--color-brand)" }}
                >
                  Upload
                </button>
                <button
                  onClick={resetLogo}
                  className="text-[11px] font-bold text-muted hover:text-ink"
                >
                  Reset
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => uploadLogo(e.target.files?.[0])}
              />
            </div>

            <div className="grid min-w-[260px] flex-1 gap-4">
              <div>
                <label className="label">Brand name</label>
                <input
                  className="input"
                  value={brand.name}
                  onChange={(e) => setBrand({ ...brand, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Tagline</label>
                <input
                  className="input"
                  value={brand.tagline}
                  onChange={(e) => setBrand({ ...brand, tagline: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="label">Accent theme</label>
            <div className="flex flex-wrap gap-2.5">
              {Object.entries(accents).map(([key, a]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setBrand({ ...brand, accent: key });
                    previewAccent(key);
                  }}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                    brand.accent === key
                      ? "border-transparent"
                      : "border-line bg-surface text-ink-soft hover:border-[var(--color-line-strong)]"
                  }`}
                  style={
                    brand.accent === key
                      ? { boxShadow: "inset 0 0 0 2px var(--color-brand)", background: "var(--color-active)" }
                      : undefined
                  }
                >
                  <span
                    className="h-5 w-5 rounded-full"
                    style={{ background: `linear-gradient(135deg, ${a.from}, ${a.to})` }}
                  />
                  {a.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted">
              Selecting a theme previews it live — hit “Save branding” to keep it.
            </p>
          </div>
        </div>
      </Section>

      {/* ---------- sender identity ---------- */}
      <Section
        title="Sender identity"
        sub="The from-address recipients see for this brand."
        footer={
          <div className="mt-4 flex justify-end">
            <button
              onClick={saveSender}
              disabled={busy === "sender"}
              className="btn btn-primary"
            >
              {busy === "sender" ? "Saving…" : "Save identity"}
            </button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">From name</label>
            <input
              className="input"
              value={sender.sender_name}
              onChange={(e) => setSender({ ...sender, sender_name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">From email</label>
            <input
              type="email"
              className="input"
              value={sender.sender_email}
              onChange={(e) => setSender({ ...sender, sender_email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Reply-to</label>
            <input
              type="email"
              className="input"
              value={sender.reply_to}
              onChange={(e) => setSender({ ...sender, reply_to: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Support email</label>
            <input
              type="email"
              className="input"
              value={sender.support_email}
              onChange={(e) => setSender({ ...sender, support_email: e.target.value })}
            />
          </div>
        </div>
      </Section>

      {/* ---------- account ---------- */}
      <Section
        title="Account"
        sub="Your login details. Leave password fields empty to keep them as-is."
        footer={
          <div className="mt-4 flex justify-end">
            <button
              onClick={saveAccount}
              disabled={busy === "account"}
              className="btn btn-primary"
            >
              {busy === "account" ? "Saving…" : "Update account"}
            </button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Full name</label>
            <input
              className="input"
              value={account.name}
              onChange={(e) => setAccount({ ...account, name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              className="input"
              value={account.email}
              onChange={(e) => setAccount({ ...account, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Current password</label>
            <input
              type="password"
              className="input"
              placeholder="••••••••"
              value={account.current_password}
              onChange={(e) =>
                setAccount({ ...account, current_password: e.target.value })
              }
              autoComplete="current-password"
            />
          </div>
          <div>
            <label className="label">New password</label>
            <input
              type="password"
              className="input"
              placeholder="At least 6 characters"
              value={account.password}
              onChange={(e) => setAccount({ ...account, password: e.target.value })}
              autoComplete="new-password"
            />
          </div>
        </div>
      </Section>
    </div>
  );
}
