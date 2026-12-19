import { trackEvent } from "../analytics/ga4";

const ANON_KEY = "studybuddy_anon_id";

function getAnonId(): string {
  let id = localStorage.getItem(ANON_KEY);
  if (!id) {
    id = `anon_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    localStorage.setItem(ANON_KEY, id);
  }
  return id;
}

function hashString(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash << 5) - hash + s.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export type AbVariant = "A" | "B";

export function getVariant(experimentId: string, userId?: string): AbVariant {
  const key = `${experimentId}:${userId ?? getAnonId()}`;
  const saved = localStorage.getItem(`sb_exp_${key}`);
  if (saved === "A" || saved === "B") return saved;

  const bucket = hashString(key) % 2;
  const variant: AbVariant = bucket === 0 ? "A" : "B";
  localStorage.setItem(`sb_exp_${key}`, variant);
  return variant;
}

export function trackExposure(experimentId: string, variant: AbVariant) {
  const key = `sb_exp_exposed_${experimentId}_${variant}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "1");
  trackEvent("experiment_exposure", {
    experiment_id: experimentId,
    variant,
  });
}