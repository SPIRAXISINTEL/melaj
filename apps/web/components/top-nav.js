"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const ICONS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7.5" height="8.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="5" rx="2" />
      <rect x="13.5" y="10.5" width="7.5" height="10.5" rx="2" />
      <rect x="3" y="14" width="7.5" height="7" rx="2" />
    </>
  ),
  campaigns: (
    <>
      <path d="M4 10.5v3a1.5 1.5 0 0 0 1.5 1.5H8l7 4.5V6L8 10.5H5.5A1.5 1.5 0 0 0 4 12z" />
      <path d="M18.5 9.5a4.5 4.5 0 0 1 0 5" />
    </>
  ),
  contacts: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19.5c.7-3 3-4.8 5.5-4.8s4.8 1.8 5.5 4.8" />
      <path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.3M17.5 15.2c2 .7 3.4 2.3 3.9 4.3" />
    </>
  ),
  automations: (
    <>
      <path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8z" />
    </>
  ),
  analytics: (
    <>
      <path d="M4 20V10" />
      <path d="M10 20V4" />
      <path d="M16 20v-7" />
      <path d="M21 20H3" />
    </>
  ),
  templates: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
      <path d="M3.5 9h17M9 9v11" />
    </>
  ),
  domains: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7.5h10M18 7.5h2M4 16.5h4M12 16.5h8" />
      <circle cx="16" cy="7.5" r="2.2" />
      <circle cx="10" cy="16.5" r="2.2" />
    </>
  ),
  verify: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.6 7.5 9 4.4-1.4 7.5-4.6 7.5-9V6L12 3z" />
      <path d="m8.8 11.8 2.3 2.3 4.2-4.6" strokeLinecap="round" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13h4.5l1.5 2.5h4L15.5 13H20" strokeLinejoin="round" />
      <path d="M4 13 6.8 5.6A2 2 0 0 1 8.7 4.2h6.6a2 2 0 0 1 1.9 1.4L20 13v4.8A2.2 2.2 0 0 1 17.8 20H6.2A2.2 2.2 0 0 1 4 17.8V13z" />
    </>
  ),
  reports: (
    <>
      <path d="M6 3.5h9l3.5 3.5v13.5H6z" strokeLinejoin="round" />
      <path d="M14.5 3.5V7.5H18M9 11h6M9 14.5h6M9 18h4" strokeLinecap="round" />
    </>
  ),
};

const ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/verify", label: "Verify", icon: "verify" },
  { href: "/inbox-lab", label: "Inbox Lab", icon: "inbox" },
  { href: "/campaigns", label: "Campaigns", icon: "campaigns" },
  { href: "/contacts", label: "Contacts", icon: "contacts" },
  { href: "/automations", label: "Automations", icon: "automations" },
  { href: "/analytics", label: "Analytics", icon: "analytics" },
  { href: "/templates", label: "Templates", icon: "templates" },
  { href: "/domains", label: "Domains", icon: "domains" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

function Icon({ name, className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

export default function TopNav({ user, settings, brands = [] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState("light");

  // sync icon with the applied theme after mount (cookie/OS set it in <head>)
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `melaj_theme=${next};path=/;max-age=31536000;samesite=lax`;
    setTheme(next);
  }
  const profileRef = useRef(null);
  const brandRef = useRef(null);
  const brand = settings.brand_name || settings.name;
  const logo = settings.logo_path;
  const initials = (user?.name || user?.email || "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  useEffect(() => {
    setMenuOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDoc = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
      if (brandRef.current && !brandRef.current.contains(e.target)) {
        setBrandOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  async function switchBrand(id) {
    try {
      const res = await fetch("/api/brands/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Switch failed");
      setBrandOpen(false);
      router.refresh();
    } catch {
      /* toast host not guaranteed in nav — silent fail is fine here */
    }
  }

  function onSearch(e) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/contacts?search=${encodeURIComponent(q)}` : "/contacts");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const isActive = (href) =>
    href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4">
        {/* brand switcher (multi-tenant) */}
        <div className="relative flex-none" ref={brandRef}>
          <button
            onClick={() => setBrandOpen((v) => !v)}
            className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 transition hover:bg-[var(--color-hover)]"
            aria-label="Switch brand"
            aria-expanded={brandOpen}
          >
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-[11px] bg-surface ring-1 ring-line shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="hidden text-[17px] font-bold tracking-tight text-ink sm:block">
              {brand}
            </span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-muted">
              <path d="m6 9 6 6 6-6" strokeLinecap="round" />
            </svg>
          </button>
          {brandOpen && (
            <div className="fade-up absolute left-0 top-12 z-50 w-60 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
              <p className="border-b border-line px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                White-label brands
              </p>
              <div className="max-h-64 overflow-y-auto p-1.5">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => switchBrand(b.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                      b.id === settings.id
                        ? "bg-[var(--color-hover)] text-ink"
                        : "text-ink-soft hover:bg-[var(--color-hover)] hover:text-ink"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 flex-none rounded-full"
                      style={{
                        background: `linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))`,
                        opacity: b.id === settings.id ? 1 : 0.35,
                      }}
                    />
                    <span className="truncate">{b.name}</span>
                    {b.id === settings.id && (
                      <span className="ml-auto text-[10px] font-bold text-muted">ACTIVE</span>
                    )}
                  </button>
                ))}
              </div>
              <Link
                href="/settings"
                className="block border-t border-line px-4 py-2.5 text-xs font-bold text-ink-soft hover:bg-[var(--color-hover)] hover:text-ink"
              >
                + Create / manage brands
              </Link>
            </div>
          )}
        </div>

        {/* desktop nav */}
        <nav className="ml-2 hidden flex-1 items-center gap-1 overflow-x-auto lg:flex">
          {ITEMS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              className={`nav-link ${isActive(it.href) ? "active" : ""}`}
            >
              <Icon name={it.icon} />
              {it.label}
            </Link>
          ))}
        </nav>

        {/* right cluster */}
        <div className="ml-auto flex items-center gap-2">
          <form onSubmit={onSearch} className="hidden md:block">
            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search…"
                className="input !w-44 !rounded-full !py-2 !pl-9 !pr-3 text-sm xl:!w-56"
                aria-label="Search contacts"
              />
            </div>
          </form>

          <span className="hidden rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px] font-bold text-ink-soft xl:inline-flex">
            ENG
          </span>

          {/* black / light theme toggle */}
          <button
            onClick={toggleTheme}
            className="relative hidden h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-[var(--color-hover)] md:flex"
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? (
              <svg
                viewBox="0 0 24 24"
                className="h-[18px] w-[18px]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-[18px] w-[18px]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            )}
          </button>

          <button
            className="relative hidden h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-[var(--color-hover)] md:flex"
            aria-label="Notifications"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9z"
                strokeLinejoin="round"
              />
              <path d="M10 18.5a2 2 0 0 0 4 0" strokeLinecap="round" />
            </svg>
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e93bf5] ring-2 ring-surface" />
          </button>

          {/* profile */}
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => setProfileOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-surface transition hover:brightness-110"
              style={{
                background:
                  "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))",
                boxShadow: "0 0 0 1px var(--color-line)",
              }}
              aria-label="Account menu"
            >
              {initials}
            </button>
            {profileOpen && (
              <div className="fade-up absolute right-0 top-11 w-60 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
                <div className="border-b border-line px-4 py-3">
                  <p className="truncate text-sm font-bold text-ink">
                    {user?.name}
                  </p>
                  <p className="truncate text-xs text-muted">{user?.email}</p>
                </div>
                <div className="p-1.5">
                  <Link
                    href="/settings"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft hover:bg-[var(--color-hover)] hover:text-ink"
                  >
                    <Icon name="settings" /> Workspace settings
                  </Link>
                  <button
                    onClick={logout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--color-danger)] hover:bg-[var(--color-fail-bg)]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    >
                      <path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7" />
                      <path d="m17 8 4 4-4 4M21 12H10" />
                    </svg>
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* mobile hamburger */}
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft hover:bg-[var(--color-hover)] lg:hidden"
            aria-label="Menu"
            aria-expanded={menuOpen}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            >
              {menuOpen ? (
                <path d="M6 6l12 12M18 6 6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* mobile menu */}
      {menuOpen && (
        <div className="fade-up border-t border-line bg-surface px-4 pb-4 pt-3 lg:hidden">
          <form onSubmit={onSearch} className="mb-3">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search contacts…"
              className="input"
            />
          </form>
          <nav className="grid grid-cols-2 gap-1.5">
            {ITEMS.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                className={`nav-link ${isActive(it.href) ? "active" : ""}`}
              >
                <Icon name={it.icon} />
                {it.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
