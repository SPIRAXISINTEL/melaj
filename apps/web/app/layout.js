import "./globals.css";
import { cookies } from "next/headers";
import ToastHost from "@/components/toast";

export const metadata = {
  title: {
    default: "Melaj — Email marketing, fully self-hosted",
    template: "%s · Melaj",
  },
  description:
    "Melaj is a white-label, self-hosted mail server, newsletter and email marketing suite.",
  icons: { icon: "/logo.png" },
};

export const viewport = {
  themeColor: "#17161f",
  width: "device-width",
  initialScale: 1,
};

/* No-flash theme: the server renders data-theme from the melaj_theme cookie;
   this head script re-applies it (and falls back to the OS preference when
   no cookie exists) before first paint. */
const THEME_BOOT = `try{var m=document.cookie.match(/(?:^|;\\s*)melaj_theme=(dark|light)/);var t=m?m[1]:(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t;}catch(e){}`;

export default async function RootLayout({ children }) {
  const theme =
    (await cookies()).get("melaj_theme")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="en" data-theme={theme}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
