import type { MetadataRoute } from "next";
import { PRESET_PORTFOLIOS } from "@/lib/paper/presets";

const BASE_URL = "https://miportafolio-ar.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/?vista=dividendos`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/?vista=carteras-2027`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  const portfolioRoutes: MetadataRoute.Sitemap = PRESET_PORTFOLIOS.map((p) => ({
    url: `${BASE_URL}/?cartera=${encodeURIComponent(p.id)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticRoutes, ...portfolioRoutes];
}
