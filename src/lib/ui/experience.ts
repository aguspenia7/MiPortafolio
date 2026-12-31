export type ExperienceLevel = "BEGINNER" | "INTERMEDIATE" | "PRO";

export const EXPERIENCE_STORAGE_KEY = "quantradar-experience-level";

export interface ExperienceLevelDef {
  id: ExperienceLevel;
  label: string;
  shortLabel: string;
  description: string;
}

export const EXPERIENCE_LEVELS: ExperienceLevelDef[] = [
  {
    id: "BEGINNER",
    label: "Simple",
    shortLabel: "Simple",
    description: "Solo lo esencial en lenguaje claro, sin indicadores técnicos",
  },
  {
    id: "INTERMEDIATE",
    label: "Moderado",
    shortLabel: "Moderado",
    description: "Resumen claro + precios objetivo y estudio en 4 pilares",
  },
  {
    id: "PRO",
    label: "Profesional",
    shortLabel: "Pro",
    description: "Modo avanzado: estrategias de gurús, patrones históricos, métricas y Radar",
  },
];

export function isValidExperienceLevel(value: unknown): value is ExperienceLevel {
  return value === "BEGINNER" || value === "INTERMEDIATE" || value === "PRO";
}
