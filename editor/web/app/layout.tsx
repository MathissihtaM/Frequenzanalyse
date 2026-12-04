import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { LocaleProvider } from "@/lib/i18n/locale-context";
import { ZoneProvider } from "@/lib/zone/zone-context";
export const metadata = {
  icons: { icon: { url: "/branding/powermonitor-mark-light.png", type: "image/png" } },
};

export default function Layout({children}:{children:React.ReactNode}) {
 return <html lang="de"><body className="font-sans"><LocaleProvider><ZoneProvider><AuthProvider><main className="flex min-h-screen flex-col">{children}</main></AuthProvider></ZoneProvider></LocaleProvider></body></html>;
}

