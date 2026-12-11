import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Proxy Address | Private Stellar payments",
  description: "Create payment codes, send XLM, and claim privately on Stellar testnet.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
