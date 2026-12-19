import { useEffect, useState } from "react";
import { initGA } from "./ga4";

const STORAGE_KEY = "studybuddy_cookie_consent";

export function getCookieConsent(): "accepted" | "declined" | null {
  const v = localStorage.getItem(STORAGE_KEY);
  return v === "accepted" || v === "declined" ? v : null;
}

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = getCookieConsent();
    if (consent === null) {
      setVisible(true);
    } else if (consent === "accepted") {
      initGA();
    }
  }, []);

  const choose = (value: "accepted" | "declined") => {
    localStorage.setItem(STORAGE_KEY, value);
    setVisible(false);
    if (value === "accepted") {
      initGA();
    }
    window.dispatchEvent(new Event("studybuddy:consent-changed"));
  };

  if (!visible) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 16,
        left: 16,
        right: 16,
        maxWidth: 640,
        margin: "0 auto",
        background: "#111827",
        color: "#fff",
        borderRadius: 12,
        padding: 16,
        boxShadow: "0 12px 32px rgba(0,0,0,0.25)",
        zIndex: 1000,
        display: "flex",
        gap: 12,
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <div style={{ flex: 1, fontSize: 13, lineHeight: 1.5 }}>
        Мы используем cookie для аналитики Google Analytics, чтобы улучшать платформу. Подробнее — в{" "}
        <a href="/legal/privacy" style={{ color: "#93C5FD" }}>
          Политике конфиденциальности
        </a>
        .
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn-primary" type="button" onClick={() => choose("accepted")}>
          Принять
        </button>
        <button
          type="button"
          onClick={() => choose("declined")}
          style={{
            background: "transparent",
            border: "1px solid #6B7280",
            color: "#fff",
            borderRadius: 10,
            padding: "8px 16px",
            fontSize: 14,
          }}
        >
          Отклонить
        </button>
      </div>
    </div>
  );
}