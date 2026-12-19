import "./globals.css";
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

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-canvas text-ink antialiased">
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
