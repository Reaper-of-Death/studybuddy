import ReactGA from "react-ga4";

export const GA_ID = (import.meta.env.VITE_GA_ID as string | undefined)?.trim();

let initialized = false;

export function initGA() {
  if (!GA_ID || initialized) return;
  ReactGA.initialize(GA_ID, {
    gaOptions: {
      send_page_view: false,
    },
  });
  initialized = true;
}

export function trackPageView(path: string, title?: string) {
  if (!GA_ID || !initialized) return;
  ReactGA.send({
    hitType: "pageview",
    page: path,
    title: title ?? document.title,
  });
}

export function trackEvent(name: string, params?: Record<string, unknown>) {
  if (!GA_ID || !initialized) return;
  ReactGA.event(name, params);
}