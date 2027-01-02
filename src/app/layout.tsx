import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://miportafolio-ar.vercel.app"),
  title: "MiPortafolio — El mayor rendimiento de tu plata",
  description:
    "Armá y seguí carteras de inversión en pesos con CEDEARs desde Argentina o en dólares. Oportunidades reales de compra, resultados históricos causales y notificaciones automáticas en horario regular de mercado.",
  keywords: [
    "inversiones argentina",
    "CEDEARs",
    "carteras de inversión",
    "BYMA",
    "acciones",
    "dividendos",
    "dólar CCL",
    "MiPortafolio",
  ],
  openGraph: {
    type: "website",
    locale: "es_AR",
    url: "https://miportafolio-ar.vercel.app",
    siteName: "MiPortafolio",
    title: "MiPortafolio — El mayor rendimiento de tu plata",
    description:
      "Armá y seguí carteras de inversión en pesos con CEDEARs desde Argentina o en dólares. Oportunidades reales de compra y notificaciones automáticas en horario regular de mercado.",
    images: [
      {
        url: "/images/hero-cordoba-real.jpg",
        width: 1200,
        height: 630,
        alt: "MiPortafolio — Inversiones desde Argentina",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MiPortafolio — El mayor rendimiento de tu plata",
    description:
      "Carteras modelo, seguimiento 2027 en vivo, calculadora de dividendos y notificaciones automáticas en horario regular de mercado.",
    images: ["/images/hero-cordoba-real.jpg"],
  },
};

const themeInitScript = `
(function(){
  try {
    var t = localStorage.getItem('quantradar-theme');
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${ibmPlexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
