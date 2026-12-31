import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const sans = IBM_Plex_Sans({ subsets: ["latin"], variable: "--font-plex-sans" });
const mono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-plex-mono" });
export const metadata: Metadata = { title: { default: "Tarnfield Underwriting", template: "%s · Tarnfield" }, description: "Submission intake and underwriting triage" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}<Toaster position="bottom-center" toastOptions={{ className: "font-sans rounded-item" }} /></body>
    </html>
  );
}
