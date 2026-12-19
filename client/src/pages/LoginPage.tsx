import { type FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { trackEvent } from "../analytics/ga4";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
      trackEvent("login", { method: "email" });
      const next = params.get("next") || "/";
      navigate(next, { replace: true });
    } catch (err: any) {
      setError(err?.message || "Ошибка входа");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <form onSubmit={handleSubmit} style={{ width: 340, textAlign: "center" }}>
        <h1 style={{ marginBottom: 24, fontWeight: 500, fontSize: 28 }}>Вход</h1>
        <div style={{ display: "grid", gap: 12 }}>
          <input
            className="input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && (
          <p style={{ color: "var(--color-danger)", fontSize: 13, marginTop: 10 }}>{error}</p>
        )}
        <div style={{ display: "flex", gap: 12, justifyContent: "center", margin: "12px 0 20px", fontSize: 12 }}>
          <Link to="/forgot">Восстановление пароля</Link>
          <Link to="/register">Регистрация</Link>
        </div>
        <button className="btn-primary" type="submit" style={{ width: 120 }} disabled={busy}>
          {busy ? "Входим..." : "Войти"}
        </button>
      </form>
    </div>
  );
}