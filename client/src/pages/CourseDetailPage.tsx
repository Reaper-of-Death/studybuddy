import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { apiFetch } from "../api";
import { trackEvent } from "../analytics/ga4";
import { getVariant, trackExposure, type AbVariant } from "../experiments/ab";

type Competency = { name: string; description: string };
type AvailabilitySlot = { dayOfWeek: number; startTime: string; endTime: string; isActive?: boolean };
type Review = { id: string; rating: number; comment: string; createdAt: string; authorName: string };

type TutorDetail = {
  id: string;
  firstName: string;
  lastName: string;
  patronymic?: string;
  email: string;
  bio?: string;
  isTutor: boolean;
  hourlyRate: number | null;
  ratingStatus?: string;
  avgRating: number | null;
  reviewsCount: number;
  competencies: Competency[];
  availability: AvailabilitySlot[];
  reviews: Review[];
};

const DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const FORMAT_LABELS: Record<string, string> = {
  online_call: "Онлайн-звонок",
  chat: "Текстовый чат",
  offline: "Оффлайн-договорённость",
};

export default function CourseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [tutor, setTutor] = useState<TutorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [time, setTime] = useState("18:00");
  const [format, setFormat] = useState("chat");
  const [booking, setBooking] = useState(false);
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);
  const [bookingErr, setBookingErr] = useState<string | null>(null);

  const [complaintOpen, setComplaintOpen] = useState(false);
  const [complaintReason, setComplaintReason] = useState("");
  const [complaintMsg, setComplaintMsg] = useState<string | null>(null);

  // A/B-тест AB-001
  const [variant, setVariant] = useState<AbVariant>("A");

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch<TutorDetail>(`/api/tutors/${id}`)
      .then((data) => {
        setTutor(data);

        const fullName = `${data.lastName} ${data.firstName} ${data.patronymic ?? ""}`.trim();
        trackEvent("view_item", {
          item_id: data.id,
          item_name: fullName,
          price: data.hourlyRate ?? 0,
        });

        const v = getVariant("AB-001", user?.id);
        setVariant(v);
        trackExposure("AB-001", v);
      })
      .catch((e) => setError(e?.message ?? "Ошибка загрузки"))
      .finally(() => setLoading(false));
  }, [id, user?.id]);

  if (loading) return <div style={{ padding: 24 }}>Загрузка...</div>;
  if (error || !tutor) {
    return <div style={{ padding: 24, color: "var(--color-danger)" }}>{error || "Репетитор не найден"}</div>;
  }

  const fullName = `${tutor.lastName} ${tutor.firstName} ${tutor.patronymic ?? ""}`.trim();

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    setBookingMsg(null);
    setBookingErr(null);

    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/courses/${id}`)}`);
      return;
    }

    setBooking(true);
    try {
      const start = new Date(`${date}T${time}:00`);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      if (Number.isNaN(start.getTime())) throw new Error("Некорректная дата/время");

      await apiFetch("/api/lessons", {
        method: "POST",
        body: JSON.stringify({
          tutorId: tutor.id,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          format,
        }),
      });

      trackEvent("begin_checkout", {
        item_id: tutor.id,
        value: tutor.hourlyRate ?? 0,
        experiment_id: "AB-001",
        variant,
      });
      trackEvent("generate_lead", {
        item_id: tutor.id,
        value: tutor.hourlyRate ?? 0,
        experiment_id: "AB-001",
        variant,
      });

      setBookingMsg("Заявка отправлена! Проверьте раздел «Календарь» в личном кабинете.");
    } catch (err: any) {
      setBookingErr(err?.message ?? "Ошибка записи");
    } finally {
      setBooking(false);
    }
  };

  const handleComplaint = async () => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/courses/${id}`)}`);
      return;
    }
    if (!complaintReason.trim()) {
      setComplaintMsg("Укажите причину жалобы");
      return;
    }
    try {
      await apiFetch("/api/complaints", {
        method: "POST",
        body: JSON.stringify({ targetId: tutor.id, reason: complaintReason.trim() }),
      });
      trackEvent("complaint_submit");
      setComplaintMsg("Жалоба отправлена модератору");
      setComplaintReason("");
      setComplaintOpen(false);
    } catch (err: any) {
      setComplaintMsg(err?.message ?? "Ошибка отправки");
    }
  };

  return (
    <div style={{ maxWidth: 760, margin: "24px auto", padding: 16 }}>
      <div style={{ background: "#fff", border: "1px solid var(--color-border)", borderRadius: 10, padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
          <div>
            <h1 style={{ fontSize: 22, marginBottom: 4 }}>{fullName || "Репетитор"}</h1>
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
              {tutor.bio || "Описание не заполнено"}
            </p>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              <strong>Рейтинг:</strong>{" "}
              {tutor.avgRating ? `${tutor.avgRating} / 5 (${tutor.reviewsCount} отз.)` : "Пока нет отзывов"}
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{tutor.hourlyRate ?? "—"} ₽</div>
            <div style={{ fontSize: 12, color: "var(--color-text-muted)" }}>за занятие</div>
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <h3 style={{ fontSize: 14, marginBottom: 6 }}>Компетенции</h3>
          {tutor.competencies?.length ? (
            <ul style={{ paddingLeft: 18, fontSize: 13 }}>
              {tutor.competencies.map((c, i) => (
                <li key={i}>
                  <strong>{c.name}</strong>
                  {c.description ? ` — ${c.description}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Не указаны</p>
          )}
        </div>

        <div style={{ marginTop: 12 }}>
          <h3 style={{ fontSize: 14, marginBottom: 6 }}>Доступность</h3>
          {tutor.availability?.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {tutor.availability.map((s, i) => (
                <span
                  key={i}
                  style={{ fontSize: 12, background: "#F3F4F6", padding: "4px 10px", borderRadius: 8 }}
                >
                  {DAYS[s.dayOfWeek] ?? "?"} {s.startTime}–{s.endTime}
                </span>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Расписание не указано</p>
          )}
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          {user && user.id !== tutor.id && (
            <button
              className="btn-secondary"
              onClick={() =>
                navigate(`/cabinet/messages?with=${tutor.id}&name=${encodeURIComponent(fullName)}`)
              }
            >
              Задать вопрос (чат)
            </button>
          )}
          {user && user.id !== tutor.id && (
            <button className="btn-secondary" onClick={() => setComplaintOpen((v) => !v)}>
              Пожаловаться
            </button>
          )}
        </div>

        {complaintOpen && (
          <div
            style={{
              marginTop: 12,
              background: "#FEF2F2",
              border: "1px solid #FECACA",
              borderRadius: 8,
              padding: 12,
            }}
          >
            <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 6 }}>
              Причина жалобы
            </label>
            <textarea
              className="input"
              rows={2}
              value={complaintReason}
              onChange={(e) => setComplaintReason(e.target.value)}
              placeholder="Опишите проблему"
            />
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="btn-primary" type="button" onClick={handleComplaint}>
                Отправить жалобу
              </button>
              <button className="btn-secondary" type="button" onClick={() => setComplaintOpen(false)}>
                Отмена
              </button>
            </div>
          </div>
        )}
        {complaintMsg && (
          <p style={{ fontSize: 13, marginTop: 8, color: "var(--color-text-secondary)" }}>{complaintMsg}</p>
        )}

        <div style={{ marginTop: 16 }}>
          <h3 style={{ fontSize: 14, marginBottom: 6 }}>Отзывы ({tutor.reviews?.length ?? 0})</h3>
          {tutor.reviews?.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {tutor.reviews.map((r) => (
                <div
                  key={r.id}
                  style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: 10 }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600 }}>
                    {r.authorName} · {r.rating}/5
                  </div>
                  {r.comment && <p style={{ fontSize: 13, marginTop: 4 }}>{r.comment}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>Пока нет отзывов</p>
          )}
        </div>
      </div>

      {/* Блок записи */}
      <div
        style={{
          background: "#fff",
          border: "1px solid var(--color-border)",
          borderRadius: 10,
          padding: 20,
          marginTop: 16,
        }}
      >
        <h2 style={{ fontSize: 18, marginBottom: 12 }}>Записаться на занятие</h2>

        {/* A/B-вариант B: бейдж + рейтинг */}
        {variant === "B" && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <span
              style={{
                fontSize: 12,
                background: "var(--color-primary-light)",
                color: "var(--color-primary-dark)",
                padding: "2px 8px",
                borderRadius: 999,
                fontWeight: 600,
              }}
            >
              Рекомендовано
            </span>
            {tutor.avgRating != null && (
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                ★ {tutor.avgRating} ({tutor.reviewsCount})
              </span>
            )}
          </div>
        )}

        {!user && (
          <p style={{ fontSize: 13, marginBottom: 12 }}>
            <Link to={`/login?next=${encodeURIComponent(`/courses/${id}`)}`}>Войдите</Link>, чтобы записаться.
          </p>
        )}

        {user && user.id === tutor.id && (
          <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
            Это ваш профиль репетитора.
          </p>
        )}

        {(!user || user.id !== tutor.id) && (
          <form onSubmit={handleBook} style={{ display: "grid", gap: 10, maxWidth: 420 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                Дата
              </label>
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                Время начала
              </label>
              <input
                className="input"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 4 }}>
                Формат
              </label>
              <select className="input" value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="chat">{FORMAT_LABELS.chat}</option>
                <option value="online_call">{FORMAT_LABELS.online_call}</option>
                <option value="offline">{FORMAT_LABELS.offline}</option>
              </select>
            </div>

            {bookingMsg && <p style={{ color: "var(--color-accent)", fontSize: 13 }}>{bookingMsg}</p>}
            {bookingErr && <p style={{ color: "var(--color-danger)", fontSize: 13 }}>{bookingErr}</p>}

            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button className="btn-primary" type="submit" disabled={booking}>
                {booking ? "Отправляем..." : "Записаться"}
              </button>

              {/* Для варианта B дублируем рейтинг рядом с кнопкой */}
              {variant === "B" && tutor.avgRating != null && (
                <span style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                  ★ {tutor.avgRating} ({tutor.reviewsCount})
                </span>
              )}

              {bookingMsg && (
                <Link to="/cabinet/calendar">
                  <button className="btn-secondary" type="button">
                    Перейти в календарь
                  </button>
                </Link>
              )}
            </div>
          </form>
        )}
      </div>

      <div style={{ marginTop: 16 }}>
        <Link to="/">← Назад к списку</Link>
      </div>
    </div>
  );
}