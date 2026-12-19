import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { apiFetch, API_BASE } from "../api";
import { trackEvent } from "../analytics/ga4";
import A11ySwitcher from "../a11y/A11ySwitcher";

type Tutor = {
  id: string;
  name: string;
  description: string;
  price: number | null;
  date: string;
  ratingStatus?: string;
  avgRating?: number | null;
  reviewsCount?: number;
  competencies: string[];
};

export default function MainPage() {
  const { user, logout } = useAuth();
  const [params, setParams] = useSearchParams();

  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [recommended, setRecommended] = useState<Tutor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState(params.get("q") ?? "");
  const [competency, setCompetency] = useState(params.get("competency") ?? "");
  const [minPrice, setMinPrice] = useState(params.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(params.get("maxPrice") ?? "");
  const [sort, setSort] = useState(params.get("sort") ?? "newest");

  const load = async (query?: {
    q?: string;
    competency?: string;
    minPrice?: string;
    maxPrice?: string;
    sort?: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      const v = query ?? { q, competency, minPrice, maxPrice, sort };
      if (v.q) sp.set("q", v.q);
      if (v.competency) sp.set("competency", v.competency);
      if (v.minPrice) sp.set("minPrice", v.minPrice);
      if (v.maxPrice) sp.set("maxPrice", v.maxPrice);
      if (v.sort) sp.set("sort", v.sort);

      const res = await fetch(`${API_BASE}/api/tutors?${sp.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTutors(data);
    } catch (e: any) {
      setError(e?.message ?? "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    if (user) {
      apiFetch<Tutor[]>("/api/tutors/recommended")
        .then((data) => setRecommended(data))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const applyFilters = (e: FormEvent) => {
    e.preventDefault();
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (competency) sp.set("competency", competency);
    if (minPrice) sp.set("minPrice", minPrice);
    if (maxPrice) sp.set("maxPrice", maxPrice);
    if (sort) sp.set("sort", sort);
    setParams(sp);

    trackEvent("search", {
      search_term: [q, competency].filter(Boolean).join(" ") || "all",
    });

    load({ q, competency, minPrice, maxPrice, sort });
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", padding: 16, gap: 16 }}>
      <aside style={{ width: 220, background: "#F3F4F6", padding: 12, borderRadius: 8 }}>
        <h3 style={{ fontSize: 14, marginBottom: 12 }}>Фильтры</h3>
        <form onSubmit={applyFilters} style={{ display: "grid", gap: 10 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
              Поиск
            </label>
            <input
              className="input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Имя, тема..."
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
              Компетенция
            </label>
            <input
              className="input"
              value={competency}
              onChange={(e) => setCompetency(e.target.value)}
              placeholder="Математика"
            />
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                Цена от
              </label>
              <input
                className="input"
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="300"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                до
              </label>
              <input
                className="input"
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="1500"
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
              Сортировка
            </label>
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="newest">Сначала новые</option>
              <option value="rating_desc">По рейтингу</option>
              <option value="price_asc">Цена: по возрастанию</option>
              <option value="price_desc">Цена: по убыванию</option>
            </select>
          </div>

          <button className="btn-primary" type="submit" style={{ width: "100%" }}>
            Применить
          </button>
        </form>
      </aside>

      <main style={{ flex: 1 }}>
        <div style={{ display: "flex", gap: 12, marginBottom: 16, alignItems: "center" }}>
          <input
            className="input"
            placeholder="Search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters(e as any);
              }
            }}
            style={{ flex: 1 }}
          />
          {user ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Link
                to="/cabinet/profile"
                className="btn-secondary"
                style={{ padding: "8px 12px", borderRadius: 8 }}
              >
                {user.firstName} {user.lastName}
              </Link>
              <button className="btn-secondary" onClick={logout}>
                Выйти
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn-primary" style={{ padding: "8px 12px", borderRadius: 8 }}>
              Войти
            </Link>
          )}
        </div>

        {user && recommended.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 14, marginBottom: 8 }}>Рекомендовано для вас</h3>
            <div style={{ display: "grid", gap: 8 }}>
              {recommended.map((t) => (
                <div
                  key={t.id}
                  style={{
                    background: "#EFF6FF",
                    border: "1px solid #BFDBFE",
                    borderRadius: 10,
                    padding: 12,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <strong>{t.name}</strong>
                    <p style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>{t.description}</p>
                  </div>
                  <Link to={`/courses/${t.id}`}>
                    <button className="btn-primary">Подробнее</button>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        {loading && <p style={{ color: "var(--color-text-secondary)" }}>Загрузка...</p>}
        {error && <p style={{ color: "var(--color-danger)" }}>Ошибка загрузки: {error}</p>}
        {!loading && !error && tutors.length === 0 && (
          <p style={{ color: "var(--color-text-secondary)" }}>Репетиторы не найдены</p>
        )}

        <div style={{ display: "grid", gap: 12 }}>
          {tutors.map((t) => (
            <div
              key={t.id}
              style={{
                background: "#fff",
                border: "1px solid var(--color-border)",
                borderRadius: 10,
                padding: 16,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div>
                  <strong>{t.name || "Без имени"}</strong>
                  <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>{t.description}</p>
                  {t.price != null && <p style={{ fontSize: 12, marginTop: 4 }}>Цена: {t.price} ₽</p>}
                  {t.avgRating != null && (
                    <p style={{ fontSize: 12, marginTop: 2 }}>
                      ★ {t.avgRating} ({t.reviewsCount ?? 0} отз.)
                    </p>
                  )}
                  {t.competencies?.length > 0 && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                      {t.competencies.map((c, idx) => (
                        <span
                          key={idx}
                          style={{
                            fontSize: 11,
                            background: "var(--color-primary-light)",
                            color: "var(--color-primary-dark)",
                            padding: "2px 8px",
                            borderRadius: 999,
                          }}
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>
                  {t.date ? new Date(t.date).toLocaleDateString("ru-RU") : ""}
                </span>
              </div>
              <div style={{ textAlign: "right", marginTop: 12 }}>
                <Link to={`/courses/${t.id}`}>
                  <button className="btn-primary">Подробнее</button>
                </Link>
              </div>
            </div>
          ))}
        </div>

        <footer
          style={{
            marginTop: 24,
            paddingTop: 12,
            borderTop: "1px solid var(--color-border)",
            fontSize: 12,
            color: "var(--color-text-secondary)",
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <Link to="/legal/privacy">Политика конфиденциальности</Link>
          <Link to="/legal/terms">Пользовательское соглашение</Link>
          <Link to="/legal/code">Кодекс поведения</Link>
          <span style={{ flex: 1 }} />
          <A11ySwitcher />
        </footer>
      </main>
    </div>
  );
}