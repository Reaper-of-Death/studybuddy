import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    // В MVP реальная отправка письма со сбросом не реализована
    setSent(true);
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <form onSubmit={handleSubmit} style={{ width: 360, textAlign: "center" }}>
        <h1 style={{ marginBottom: 16, fontWeight: 500, fontSize: 24 }}>Восстановление пароля</h1>
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", marginBottom: 16 }}>
          Укажите email, на который зарегистрирован аккаунт. Мы отправим инструкцию по сбросу пароля.
        </p>

        <input
          className="input"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={{ marginBottom: 16 }}
        />

        {sent && (
          <p style={{ fontSize: 13, color: "var(--color-accent)", marginBottom: 12 }}>
            Если адрес зарегистрирован, инструкция отправлена. В MVP функция реализована как заглушка —
            обратитесь к администрации платформы.
          </p>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button className="btn-primary" type="submit">Отправить</button>
          <Link to="/login">
            <button className="btn-secondary" type="button">К входу</button>
          </Link>
        </div>
      </form>
    </div>
  );
}