import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { trackEvent } from "../analytics/ga4";

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [patronymic, setPatronymic] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await register({ email, password, firstName, lastName, patronymic });
      trackEvent("sign_up", { method: "email" });
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Ошибка регистрации");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <form onSubmit={handleSubmit} style={{ width: 340, textAlign: "center" }}>
        <h1 style={{ marginBottom: 24, fontWeight: 500, fontSize: 28 }}>Регистрация</h1>
        <div style={{ display: "grid", gap: 12 }}>
          <input
            className="input"
            placeholder="Фамилия"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Имя"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Отчество"
            value={patronymic}
            onChange={(e) => setPatronymic(e.target.value)}
          />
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
            minLength={6}
          />
        </div>
        {error && (
          <p style={{ color: "var(--color-danger)", fontSize: 13, marginTop: 10 }}>{error}</p>
        )}
        <button className="btn-primary" type="submit" style={{ marginTop: 20, width: 200 }} disabled={busy}>
          {busy ? "Регистрируем..." : "Зарегистрироваться"}
        </button>
        <div style={{ marginTop: 12, fontSize: 12 }}>
          <Link to="/login">Уже есть аккаунт? Войти</Link>
        </div>
      </form>
    </div>
  );
}