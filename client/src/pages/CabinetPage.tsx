import { type FormEvent, useEffect, useState } from "react";
import {
  NavLink,
  Routes,
  Route,
  Navigate,
  Link,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useAuth, type UserCompetency, type AvailabilitySlot } from "../auth/AuthContext";
import { apiFetch } from "../api";
import A11ySwitcher from "../a11y/A11ySwitcher";
import { trackEvent } from "../analytics/ga4";

const tabStyle = ({ isActive }: { isActive: boolean }) => ({
  display: "block",
  textAlign: "center" as const,
  padding: "8px 12px",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 500,
  background: isActive ? "#DBEAFE" : "#D1D5DB",
  color: "#111827",
  marginBottom: 8,
  textDecoration: "none",
});

const DAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const FORMAT_LABELS: Record<string, string> = {
  online_call: "Онлайн-звонок",
  chat: "Чат",
  offline: "Оффлайн",
};
const STATUS_LABELS: Record<string, string> = {
  pending: "Ожидает подтверждения",
  confirmed: "Подтверждено",
  completed: "Завершено",
  cancelled: "Отменено",
};

export default function CabinetPage() {
  const { user } = useAuth();
  return (
    <div style={{ display: "flex", minHeight: "100vh", padding: 16, gap: 16 }}>
      <aside
        style={{
          width: 190,
          background: "#F3F4F6",
          padding: 12,
          borderRadius: 8,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div>
          <h3 style={{ fontSize: 14, marginBottom: 12 }}>Навигация</h3>
          <NavLink to="/cabinet/profile" style={tabStyle}>Профиль</NavLink>
          <NavLink to="/cabinet/teacher" style={tabStyle}>Учитель</NavLink>
          {user?.isTutor && (
            <NavLink to="/cabinet/students" style={tabStyle}>Ученики</NavLink>
          )}
          <NavLink to="/cabinet/calendar" style={tabStyle}>Календарь</NavLink>
          <NavLink to="/cabinet/messages" style={tabStyle}>Сообщения</NavLink>
          {user?.isModerator && (
            <NavLink to="/cabinet/moderation" style={tabStyle}>Модерация</NavLink>
          )}
          <NavLink to="/cabinet/settings" style={tabStyle}>Настройки</NavLink>
        </div>
        <Link to="/">
          <button className="btn-primary" style={{ width: "100%" }}>Основная страница</button>
        </Link>
      </aside>

      <main style={{ flex: 1, background: "#F3F4F6", borderRadius: 8, padding: 24 }}>
        <Routes>
          <Route index element={<Navigate to="profile" replace />} />
          <Route path="profile" element={<ProfileView />} />
          <Route path="teacher" element={<TeacherView />} />
          <Route path="students" element={<StudentsView />} />
          <Route path="calendar" element={<CalendarView />} />
          <Route path="messages" element={<MessagesView />} />
          <Route path="moderation" element={<ModerationView />} />
          <Route path="settings" element={<SettingsView />} />
        </Routes>
      </main>
    </div>
  );
}

// ==================== ПРОФИЛЬ ====================
function ProfileView() {
  const { user, refreshUser, logout } = useAuth();

  const [bio, setBio] = useState(user?.bio ?? "");
  const [interestsText, setInterestsText] = useState(
    (user?.interests ?? []).map((i) => i.name).join(", ")
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBio(user?.bio ?? "");
    setInterestsText((user?.interests ?? []).map((i) => i.name).join(", "));
  }, [user]);

  if (!user) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const interests = interestsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch("/api/me/profile", {
        method: "PUT",
        body: JSON.stringify({ bio, interests }),
      });
      await refreshUser();
      setMessage("Профиль сохранён");
    } catch (err: any) {
      setError(err?.message ?? "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 600 }}>
      <h2 style={{ marginBottom: 16 }}>Профиль</h2>

      <div style={{ background: "#fff", borderRadius: 10, padding: 16, marginBottom: 16 }}>
        <p><strong>ФИО:</strong> {user.lastName} {user.firstName} {user.patronymic}</p>
        <p><strong>Email:</strong> {user.email}</p>
        <p><strong>Роль:</strong> {user.isTutor ? "Ученик и репетитор" : "Ученик"}</p>
        {user.isModerator && <p><strong>Права:</strong> модератор</p>}
        {user.isTutor && (
          <p>
            <strong>Ставка:</strong> {user.hourlyRate} ₽ · статус: {user.ratingStatus}
          </p>
        )}
        {!user.isTutor && (
          <div style={{ marginTop: 10 }}>
            <Link to="/cabinet/teacher">
              <button className="btn-primary" type="button">Стать репетитором</button>
            </Link>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} style={{ background: "#fff", borderRadius: 10, padding: 16 }}>
        <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
          О себе
        </label>
        <textarea
          className="input"
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Краткое описание"
          style={{ resize: "vertical", marginBottom: 12 }}
        />

        <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
          Чему хочу научиться (через запятую)
        </label>
        <input
          className="input"
          value={interestsText}
          onChange={(e) => setInterestsText(e.target.value)}
          placeholder="Математика, Английский, Программирование"
          style={{ marginBottom: 16 }}
        />

        {message && <p style={{ color: "var(--color-accent)", fontSize: 13, marginBottom: 8 }}>{message}</p>}
        {error && <p style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 8 }}>{error}</p>}

        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-primary" type="submit" disabled={saving}>
            {saving ? "Сохраняем..." : "Сохранить"}
          </button>
          <button className="btn-secondary" type="button" onClick={logout}>Выйти</button>
        </div>
      </form>
    </div>
  );
}

// ==================== УЧИТЕЛЬ ====================
function TeacherView() {
  const { user, refreshUser } = useAuth();

  const [bio, setBio] = useState(user?.bio ?? "");
  const [hourlyRate, setHourlyRate] = useState<string>(
    user?.hourlyRate != null ? String(user.hourlyRate) : ""
  );
  const [competencies, setCompetencies] = useState<UserCompetency[]>(
    user?.competencies?.length
      ? user.competencies.map((c) => ({ name: c.name, description: c.description }))
      : [{ name: "", description: "" }]
  );
  const [availability, setAvailability] = useState<AvailabilitySlot[]>(
    user?.availability?.length
      ? user.availability.map((a) => ({
          dayOfWeek: a.dayOfWeek,
          startTime: a.startTime,
          endTime: a.endTime,
        }))
      : [{ dayOfWeek: 1, startTime: "18:00", endTime: "20:00" }]
  );

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setBio(user.bio ?? "");
    setHourlyRate(user.hourlyRate != null ? String(user.hourlyRate) : "");
    if (user.competencies?.length) {
      setCompetencies(user.competencies.map((c) => ({ name: c.name, description: c.description })));
    }
    if (user.availability?.length) {
      setAvailability(
        user.availability.map((a) => ({
          dayOfWeek: a.dayOfWeek,
          startTime: a.startTime,
          endTime: a.endTime,
        }))
      );
    }
  }, [user]);

  if (!user) return null;

  const limits = user.priceLimits ?? { min: 300, max: 1500 };

  const updateComp = (idx: number, field: "name" | "description", value: string) => {
    setCompetencies((prev) => prev.map((c, i) => (i === idx ? { ...c, [field]: value } : c)));
  };
  const addComp = () => setCompetencies((prev) => [...prev, { name: "", description: "" }]);
  const removeComp = (idx: number) => setCompetencies((prev) => prev.filter((_, i) => i !== idx));

  const updateSlot = (idx: number, field: keyof AvailabilitySlot, value: any) => {
    setAvailability((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));
  };
  const addSlot = () =>
    setAvailability((prev) => [...prev, { dayOfWeek: 1, startTime: "18:00", endTime: "20:00" }]);
  const removeSlot = (idx: number) => setAvailability((prev) => prev.filter((_, i) => i !== idx));

  const handleSave = async (e: FormEvent) => {
  e.preventDefault();
  setSaving(true);
  setMessage(null);
  setError(null);
  try {
    const cleanComps = competencies
      .map((c) => ({ name: c.name.trim(), description: c.description.trim() }))
      .filter((c) => c.name.length > 0);

    if (cleanComps.length === 0) {
      throw new Error("Добавьте хотя бы одну компетенцию");
    }

    const cleanSlots = availability.filter((s) => s.startTime && s.endTime);

    await apiFetch("/api/me/tutor", {
      method: "PUT",
      body: JSON.stringify({
        bio,
        hourlyRate: Number(hourlyRate),
        competencies: cleanComps,
        availability: cleanSlots,
      }),
    });
    await refreshUser();

    if (!user.isTutor) {
      trackEvent("become_tutor");
    }

    setMessage(user.isTutor ? "Данные репетитора обновлены" : "Поздравляем! Теперь вы репетитор");
  } catch (err: any) {
    setError(err?.message ?? "Ошибка сохранения");
  } finally {
    setSaving(false);
  }
};

  return (
    <div style={{ maxWidth: 680 }}>
      <h2 style={{ marginBottom: 8 }}>
        {user.isTutor ? "Данные репетитора" : "Стать репетитором"}
      </h2>
      {!user.isTutor && (
        <p style={{ fontSize: 13, color: "var(--color-text-secondary)", marginBottom: 16 }}>
          Заполните компетенции, цену и доступность — после сохранения вы сможете принимать учеников.
        </p>
      )}

      <form onSubmit={handleSave} style={{ background: "#fff", borderRadius: 10, padding: 16 }}>
        <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
          О себе (для карточки репетитора)
        </label>
        <textarea
          className="input"
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Опыт, подход к обучению"
          style={{ resize: "vertical", marginBottom: 14 }}
        />

        <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
          Цена за занятие, ₽ (от {limits.min} до {limits.max} для статуса «{user.ratingStatus}»)
        </label>
        <input
          className="input"
          type="number"
          min={limits.min}
          max={limits.max}
          value={hourlyRate}
          onChange={(e) => setHourlyRate(e.target.value)}
          placeholder={`${limits.min}–${limits.max}`}
          required
          style={{ marginBottom: 16 }}
        />

        <h3 style={{ fontSize: 14, marginBottom: 8 }}>Компетенции</h3>
        <div style={{ display: "grid", gap: 8, marginBottom: 8 }}>
          {competencies.map((c, idx) => (
            <div key={idx} style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                placeholder="Название (например, Математика)"
                value={c.name}
                onChange={(e) => updateComp(idx, "name", e.target.value)}
              />
              <input
                className="input"
                placeholder="Описание"
                value={c.description}
                onChange={(e) => updateComp(idx, "description", e.target.value)}
              />
              {competencies.length > 1 && (
                <button className="btn-secondary" type="button" onClick={() => removeComp(idx)}>✕</button>
              )}
            </div>
          ))}
        </div>
        <button className="btn-secondary" type="button" onClick={addComp} style={{ marginBottom: 18 }}>
          + Добавить компетенцию
        </button>

        <h3 style={{ fontSize: 14, marginBottom: 8 }}>Доступность (календарь)</h3>
        <div style={{ display: "grid", gap: 8, marginBottom: 8 }}>
          {availability.map((s, idx) => (
            <div key={idx} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select
                className="input"
                style={{ width: 90 }}
                value={s.dayOfWeek}
                onChange={(e) => updateSlot(idx, "dayOfWeek", Number(e.target.value))}
              >
                {DAYS.map((d, i) => (
                  <option key={i} value={i}>{d}</option>
                ))}
              </select>
              <input
                className="input"
                type="time"
                value={s.startTime}
                onChange={(e) => updateSlot(idx, "startTime", e.target.value)}
                style={{ width: 110 }}
              />
              <span>—</span>
              <input
                className="input"
                type="time"
                value={s.endTime}
                onChange={(e) => updateSlot(idx, "endTime", e.target.value)}
                style={{ width: 110 }}
              />
              {availability.length > 1 && (
                <button className="btn-secondary" type="button" onClick={() => removeSlot(idx)}>✕</button>
              )}
            </div>
          ))}
        </div>
        <button className="btn-secondary" type="button" onClick={addSlot} style={{ marginBottom: 18 }}>
          + Добавить слот
        </button>
        <span>  </span>

        {message && <p style={{ color: "var(--color-accent)", fontSize: 13, marginBottom: 8 }}>{message}</p>}
        {error && <p style={{ color: "var(--color-danger)", fontSize: 13, marginBottom: 8 }}>{error}</p>}

        <button className="btn-primary" type="submit" disabled={saving}>
          {saving ? "Сохраняем..." : user.isTutor ? "Сохранить изменения" : "Стать репетитором"}
        </button>
      </form>
    </div>
  );
}

// ==================== МОИ УЧЕНИКИ ====================
type StudentLesson = {
  id: string;
  format: string;
  status: string;
  price: number | null;
  startTime: string;
  endTime: string;
  planContent: string;
};

type StudentItem = {
  studentId: string;
  studentName: string;
  studentEmail: string;
  lessonsCount: number;
  lessons: StudentLesson[];
};

function StudentsView() {
  const navigate = useNavigate();
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<StudentItem[]>("/api/me/students")
      .then((data) => setStudents(data))
      .catch((e) => setError(e?.message ?? "Ошибка загрузки"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ maxWidth: 820 }}>
      <h2 style={{ marginBottom: 16 }}>Мои ученики</h2>
      {loading && <p>Загрузка...</p>}
      {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
      {!loading && students.length === 0 && (
        <p style={{ color: "var(--color-text-secondary)" }}>Учеников пока нет</p>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {students.map((s) => (
          <div
            key={s.studentId}
            style={{ background: "#fff", border: "1px solid var(--color-border)", borderRadius: 10, padding: 16 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{s.studentName}</strong>
                <p style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                  {s.studentEmail} · занятий: {s.lessonsCount}
                </p>
              </div>
              <button
                className="btn-secondary"
                onClick={() =>
                  navigate(`/cabinet/messages?with=${s.studentId}&name=${encodeURIComponent(s.studentName)}`)
                }
              >
                Написать
              </button>
            </div>

            <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
              {s.lessons.slice(0, 3).map((l) => (
                <div key={l.id} style={{ fontSize: 12, background: "#F9FAFB", borderRadius: 8, padding: 8 }}>
                  <strong>{new Date(l.startTime).toLocaleString("ru-RU")}</strong> ·{" "}
                  {FORMAT_LABELS[l.format] ?? l.format} · {STATUS_LABELS[l.status] ?? l.status}
                  {l.planContent && <div style={{ marginTop: 4 }}>План: {l.planContent}</div>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ==================== КАЛЕНДАРЬ ====================
type LessonItem = {
  id: string;
  studentId: string;
  tutorId: string;
  format: string;
  status: string;
  price: number | null;
  startTime: string;
  endTime: string;
  cancellationReason?: string;
  myRole: "student" | "tutor";
  studentName: string;
  tutorName: string;
  hasReview: boolean;
  planContent: string;
};

function CalendarView() {
  const navigate = useNavigate();
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Отзыв
  const [reviewLessonId, setReviewLessonId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  // Жалоба
  const [complaintLessonId, setComplaintLessonId] = useState<string | null>(null);
  const [complaintReason, setComplaintReason] = useState("");
  const [complaintMsg, setComplaintMsg] = useState<string | null>(null);

  // План
  const [planLessonId, setPlanLessonId] = useState<string | null>(null);
  const [planText, setPlanText] = useState("");
  const [planMsg, setPlanMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<LessonItem[]>("/api/lessons");
      setLessons(data);
    } catch (e: any) {
      setError(e?.message ?? "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const action = async (id: string, endpoint: string, body?: any) => {
    setBusyId(id);
    try {
      await apiFetch(`/api/lessons/${id}/${endpoint}`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });

      if (endpoint === "accept") {
        trackEvent("purchase", { transaction_id: id });
      }

      await load();
    } catch (e: any) {
      setError(e?.message ?? "Ошибка действия");
    } finally {
      setBusyId(null);
    }
  };

  const submitReview = async (lessonId: string) => {
    setReviewMsg(null);
    try {
      await apiFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          lessonId,
          rating: Number(reviewRating),
          comment: reviewComment,
        }),
      });
      trackEvent("review_submit", { rating: Number(reviewRating) });
      setReviewLessonId(null);
      setReviewComment("");
      setReviewRating("5");
      setReviewMsg("Спасибо! Отзыв сохранён.");
      await load();
    } catch (e: any) {
      setReviewMsg(e?.message ?? "Ошибка отзыва");
    }
  };

  const submitComplaint = async (lesson: LessonItem) => {
    setComplaintMsg(null);
    const targetId = lesson.myRole === "student" ? lesson.tutorId : lesson.studentId;
    try {
      await apiFetch("/api/complaints", {
        method: "POST",
        body: JSON.stringify({
          targetId,
          lessonId: lesson.id,
          reason: complaintReason,
        }),
      });
      trackEvent("complaint_submit");
      setComplaintLessonId(null);
      setComplaintReason("");
      setComplaintMsg("Жалоба отправлена модератору.");
    } catch (e: any) {
      setComplaintMsg(e?.message ?? "Ошибка жалобы");
    }
  };

  const savePlan = async (lessonId: string) => {
    setPlanMsg(null);
    try {
      await apiFetch(`/api/lessons/${lessonId}/plan`, {
        method: "PUT",
        body: JSON.stringify({ planContent: planText }),
      });
      trackEvent("tutor_plan_created", { lesson_id: lessonId });
      setPlanLessonId(null);
      setPlanText("");
      setPlanMsg("План сохранён");
      await load();
    } catch (e: any) {
      setPlanMsg(e?.message ?? "Ошибка сохранения плана");
    }
  };

  const cancelLesson = async (id: string) => {
    const reason = window.prompt("Причина отмены (необязательно):", "Отменено пользователем");
    if (reason === null) return;
    await action(id, "cancel", { reason: reason || "Отменено пользователем" });
  };

  return (
    <div style={{ maxWidth: 820 }}>
      <h2 style={{ marginBottom: 16 }}>Календарь занятий</h2>

      {loading && <p>Загрузка...</p>}
      {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
      {reviewMsg && <p style={{ color: "var(--color-accent)", marginBottom: 8 }}>{reviewMsg}</p>}
      {complaintMsg && <p style={{ color: "var(--color-text-secondary)", marginBottom: 8 }}>{complaintMsg}</p>}
      {planMsg && <p style={{ color: "var(--color-accent)", marginBottom: 8 }}>{planMsg}</p>}
      {!loading && lessons.length === 0 && (
        <p style={{ color: "var(--color-text-secondary)" }}>Занятий пока нет</p>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {lessons.map((l) => {
          const start = l.startTime ? new Date(l.startTime) : null;
          const end = l.endTime ? new Date(l.endTime) : null;
          const counterpart = l.myRole === "student" ? l.tutorName : l.studentName;
          const partnerId = l.myRole === "student" ? l.tutorId : l.studentId;
          return (
            <div
              key={l.id}
              style={{ background: "#fff", border: "1px solid var(--color-border)", borderRadius: 10, padding: 16 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <div>
                  <strong>
                    {l.myRole === "student" ? "Репетитор: " : "Ученик: "}
                    {counterpart || "—"}
                  </strong>
                  <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
                    {start ? start.toLocaleString("ru-RU") : "—"} —{" "}
                    {end ? end.toLocaleTimeString("ru-RU") : "—"}
                  </p>
                  <p style={{ fontSize: 12, marginTop: 4 }}>
                    Формат: {FORMAT_LABELS[l.format] ?? l.format} · Цена: {l.price ?? "—"} ₽
                  </p>
                  {l.cancellationReason && (
                    <p style={{ fontSize: 12, color: "var(--color-danger)", marginTop: 4 }}>
                      Причина: {l.cancellationReason}
                    </p>
                  )}
                </div>
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: 12, background: "#F3F4F6", padding: "4px 8px", borderRadius: 8 }}>
                    {STATUS_LABELS[l.status] ?? l.status}
                  </span>
                </div>
              </div>

              {l.planContent && (
                <div style={{ marginTop: 10, background: "#F9FAFB", borderRadius: 8, padding: 10, fontSize: 13 }}>
                  <strong>План занятия:</strong> {l.planContent}
                </div>
              )}

              <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "flex-end", flexWrap: "wrap" }}>
                <button
                  className="btn-secondary"
                  onClick={() =>
                    navigate(`/cabinet/messages?with=${partnerId}&name=${encodeURIComponent(counterpart)}`)
                  }
                >
                  Чат
                </button>

                {l.myRole === "tutor" && (
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setPlanLessonId(l.id);
                      setPlanText(l.planContent || "");
                    }}
                  >
                    {l.planContent ? "Изменить план" : "Задать план"}
                  </button>
                )}

                {l.myRole === "tutor" && l.status === "pending" && (
                  <>
                    <button
                      className="btn-primary"
                      disabled={busyId === l.id}
                      onClick={() => action(l.id, "accept")}
                    >
                      Принять
                    </button>
                    <button
                      className="btn-secondary"
                      disabled={busyId === l.id}
                      onClick={() => action(l.id, "decline")}
                    >
                      Отклонить
                    </button>
                  </>
                )}

                {l.status === "confirmed" && (
                  <button
                    className="btn-primary"
                    disabled={busyId === l.id}
                    onClick={() => action(l.id, "complete")}
                  >
                    Завершить занятие
                  </button>
                )}

                {l.status === "completed" && !l.hasReview && (
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setReviewLessonId(l.id);
                      setReviewRating("5");
                      setReviewComment("");
                    }}
                  >
                    Оставить отзыв
                  </button>
                )}

                {(l.status === "pending" || l.status === "confirmed") && (
                  <button
                    className="btn-secondary"
                    disabled={busyId === l.id}
                    onClick={() => cancelLesson(l.id)}
                  >
                    Отменить
                  </button>
                )}

                {l.status !== "cancelled" && (
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setComplaintLessonId(l.id);
                      setComplaintReason("");
                    }}
                  >
                    Пожаловаться
                  </button>
                )}
              </div>

              {planLessonId === l.id && (
                <div style={{ marginTop: 12, background: "#F0F9FF", border: "1px solid #BAE6FD", borderRadius: 8, padding: 12 }}>
                  <h4 style={{ fontSize: 13, marginBottom: 8 }}>План занятия</h4>
                  <textarea
                    className="input"
                    rows={3}
                    value={planText}
                    onChange={(e) => setPlanText(e.target.value)}
                    placeholder="Темы, материалы, домашнее задание"
                    style={{ marginBottom: 8 }}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn-primary" type="button" onClick={() => savePlan(l.id)}>
                      Сохранить план
                    </button>
                    <button className="btn-secondary" type="button" onClick={() => setPlanLessonId(null)}>
                      Отмена
                    </button>
                  </div>
                </div>
              )}

              {reviewLessonId === l.id && (
                <div style={{ marginTop: 12, background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: 12 }}>
                  <h4 style={{ fontSize: 13, marginBottom: 8 }}>Отзыв по занятию</h4>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
                    <label style={{ fontSize: 12 }}>Оценка:</label>
                    <select
                      className="input"
                      style={{ width: 80 }}
                      value={reviewRating}
                      onChange={(e) => setReviewRating(e.target.value)}
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    className="input"
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Комментарий (необязательно)"
                    style={{ marginBottom: 8 }}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn-primary" type="button" onClick={() => submitReview(l.id)}>
                      Отправить отзыв
                    </button>
                    <button className="btn-secondary" type="button" onClick={() => setReviewLessonId(null)}>
                      Отмена
                    </button>
                  </div>
                </div>
              )}

              {complaintLessonId === l.id && (
                <div style={{ marginTop: 12, background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 8, padding: 12 }}>
                  <h4 style={{ fontSize: 13, marginBottom: 8 }}>Жалоба</h4>
                  <textarea
                    className="input"
                    rows={2}
                    value={complaintReason}
                    onChange={(e) => setComplaintReason(e.target.value)}
                    placeholder="Опишите причину жалобы"
                    style={{ marginBottom: 8 }}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="btn-primary" type="button" onClick={() => submitComplaint(l)}>
                      Отправить жалобу
                    </button>
                    <button className="btn-secondary" type="button" onClick={() => setComplaintLessonId(null)}>
                      Отмена
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ==================== СООБЩЕНИЯ (ЧАТ) ====================
type ConversationItem = {
  userId: string;
  name: string;
  email: string;
  lastMessage: string;
  lastAt: string | null;
  lastMessageMine: boolean;
  unreadCount?: number;
};

type MessageItem = {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
  senderName: string;
  mine: boolean;
};

function formatDateLabel(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  const time = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return `Сегодня, ${time}`;
  if (isYesterday) return `Вчера, ${time}`;
  return `${d.toLocaleDateString("ru-RU")}, ${time}`;
}

function MessagesView() {
  const [params, setParams] = useSearchParams();
  const withUserId = params.get("with") ?? "";
  const initialName = params.get("name") ?? "";

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [partnerName, setPartnerName] = useState(initialName);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = async () => {
    try {
      const data = await apiFetch<ConversationItem[]>("/api/conversations");
      setConversations(data);
    } catch {}
  };

  const loadDialog = async (userId: string) => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ partner: any; messages: MessageItem[] }>(
        `/api/messages?withUserId=${encodeURIComponent(userId)}`
      );
      setMessages(data.messages);
      if (data.partner?.name) setPartnerName(data.partner.name);
      // После открытия диалога сообщения помечаются прочитанными — обновим список
      void loadConversations();
    } catch (e: any) {
      setError(e?.message ?? "Ошибка загрузки чата");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (withUserId) loadDialog(withUserId);
  }, [withUserId]);

  const selectPartner = (c: ConversationItem) => {
    setParams({ with: c.userId, name: c.name });
    setPartnerName(c.name);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !withUserId) return;
    try {
      await apiFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({ receiverId: withUserId, content: text.trim() }),
      });
      trackEvent("chat_message_sent");
      setText("");
      await loadDialog(withUserId);
    } catch (e: any) {
      setError(e?.message ?? "Ошибка отправки");
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16, maxWidth: 900 }}>
      <div style={{ background: "#fff", borderRadius: 10, padding: 12 }}>
        <h3 style={{ fontSize: 14, marginBottom: 10 }}>Диалоги</h3>
        {conversations.length === 0 && (
          <p style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
            Пока нет диалогов. Напишите репетитору со страницы курса или из календаря.
          </p>
        )}
        <div style={{ display: "grid", gap: 6 }}>
          {conversations.map((c) => (
            <button
              key={c.userId}
              type="button"
              onClick={() => selectPartner(c)}
              style={{
                textAlign: "left",
                background: withUserId === c.userId ? "#DBEAFE" : "#F9FAFB",
                border: "1px solid var(--color-border)",
                borderRadius: 8,
                padding: "8px 10px",
                cursor: "pointer",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                {(c.unreadCount ?? 0) > 0 && (
                  <span
                    style={{
                      fontSize: 10,
                      background: "var(--color-danger)",
                      color: "#fff",
                      borderRadius: 999,
                      padding: "1px 6px",
                    }}
                  >
                    {c.unreadCount}
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--color-text-secondary)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {c.lastMessage ? `${c.lastMessageMine ? "Вы: " : ""}${c.lastMessage}` : "Нет сообщений"}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          background: "#fff",
          borderRadius: 10,
          padding: 16,
          display: "flex",
          flexDirection: "column",
          minHeight: 420,
        }}
      >
        <h3 style={{ fontSize: 15, marginBottom: 4 }}>
          {withUserId ? `Чат: Вы ↔ ${partnerName || "пользователь"}` : "Выберите диалог"}
        </h3>
        {withUserId && (
          <p style={{ fontSize: 11, color: "var(--color-text-muted)", marginBottom: 12 }}>
            Ваши сообщения — справа, собеседника — слева
          </p>
        )}

        {loading && <p style={{ fontSize: 13 }}>Загрузка...</p>}
        {error && <p style={{ fontSize: 13, color: "var(--color-danger)" }}>{error}</p>}

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            display: "grid",
            gap: 8,
            alignContent: "start",
            marginBottom: 12,
          }}
        >
          {withUserId && !loading && messages.length === 0 && (
            <p style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
              Сообщений пока нет. Напишите первым!
            </p>
          )}
          {messages.map((m, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const prevDate = prev ? new Date(prev.createdAt).toDateString() : null;
            const curDate = new Date(m.createdAt).toDateString();
            const showDate = prevDate !== curDate;

            return (
              <div key={m.id}>
                {showDate && (
                  <div
                    style={{
                      textAlign: "center",
                      fontSize: 11,
                      color: "var(--color-text-muted)",
                      margin: "8px 0",
                    }}
                  >
                    {new Date(m.createdAt).toLocaleDateString("ru-RU")}
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: m.mine ? "flex-end" : "flex-start" }}>
                  <div style={{ maxWidth: "75%" }}>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--color-text-secondary)",
                        marginBottom: 2,
                        textAlign: m.mine ? "right" : "left",
                      }}
                    >
                      {m.mine ? "Вы" : m.senderName || "Собеседник"}
                    </div>
                    <div
                      style={{
                        background: m.mine ? "#DBEAFE" : "#F3F4F6",
                        padding: "8px 12px",
                        borderRadius: 10,
                        fontSize: 13,
                      }}
                    >
                      {m.content}
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--color-text-muted)",
                          marginTop: 4,
                          textAlign: m.mine ? "right" : "left",
                        }}
                      >
                        {formatDateLabel(m.createdAt)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {withUserId && (
          <form onSubmit={send} style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              placeholder={`Сообщение для ${partnerName || "собеседника"}...`}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="btn-primary" type="submit">Отправить</button>
          </form>
        )}
      </div>
    </div>
  );
}

// ==================== МОДЕРАЦИЯ ====================
type ComplaintItem = {
  id: string;
  authorName: string;
  targetName: string;
  targetEmail: string;
  lessonId: string | null;
  reason: string;
  status: string;
  createdAt: string;
  targetBlocked: boolean;
  targetPendingComplaints: number;
};

function ModerationView() {
  const { user } = useAuth();
  if (!user?.isModerator) {
    return (
      <div>
        <h2 style={{ marginBottom: 12 }}>Модерация</h2>
        <p style={{ color: "var(--color-danger)" }}>Доступ только для модераторов.</p>
      </div>
    );
  }
  return <ModerationContent />;
}

function ModerationContent() {
  const [items, setItems] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ComplaintItem[]>("/api/moderation/complaints");
      setItems(data);
    } catch (e: any) {
      setError(e?.message ?? "Ошибка загрузки жалоб");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handle = async (
    id: string,
    action: "resolve" | "reject" | "block",
    actionTaken?: string
  ) => {
    if (action === "block") {
      if (!window.confirm("Заблокировать пользователя? Он потеряет доступ к сайту.")) return;
    }
    setBusyId(id);
    try {
      await apiFetch(`/api/moderation/complaints/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, actionTaken }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message ?? "Ошибка обработки");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ maxWidth: 820 }}>
      <h2 style={{ marginBottom: 16 }}>Модерация жалоб</h2>
      <p style={{ fontSize: 12, color: "var(--color-text-secondary)", marginBottom: 12 }}>
        Раздел доступен только модераторам. При 3 активных жалобах пользователь скрывается из каталога автоматически.
      </p>

      {loading && <p>Загрузка...</p>}
      {error && <p style={{ color: "var(--color-danger)" }}>{error}</p>}
      {!loading && items.length === 0 && <p>Жалоб нет</p>}

      <div style={{ display: "grid", gap: 12 }}>
        {items.map((c) => (
          <div
            key={c.id}
            style={{ background: "#fff", border: "1px solid var(--color-border)", borderRadius: 10, padding: 16 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <strong>
                  Жалоба от {c.authorName} на {c.targetName}
                  {c.targetBlocked && (
                    <span style={{ fontSize: 12, color: "var(--color-danger)", marginLeft: 8 }}>
                      (заблокирован)
                    </span>
                  )}
                </strong>
                <p style={{ fontSize: 12, color: "var(--color-text-secondary)" }}>
                  {c.targetEmail} · {new Date(c.createdAt).toLocaleString("ru-RU")}
                  {c.targetPendingComplaints > 0 && (
                    <> · активных жалоб на пользователя: {c.targetPendingComplaints}</>
                  )}
                </p>
                <p style={{ fontSize: 13, marginTop: 6 }}>{c.reason}</p>
              </div>
              <span
                style={{
                  fontSize: 12,
                  background: "#F3F4F6",
                  padding: "4px 8px",
                  borderRadius: 8,
                  height: "fit-content",
                }}
              >
                {c.status}
              </span>
            </div>
            {c.status === "pending" && (
              <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "flex-end", flexWrap: "wrap" }}>
                <button
                  className="btn-primary"
                  disabled={busyId === c.id}
                  onClick={() => handle(c.id, "resolve", "Жалоба обработана")}
                >
                  Решить
                </button>
                <button
                  className="btn-secondary"
                  disabled={busyId === c.id || c.targetBlocked}
                  onClick={() => handle(c.id, "block", "Блокировка пользователя")}
                >
                  Решить + заблокировать
                </button>
                <button
                  className="btn-secondary"
                  disabled={busyId === c.id}
                  onClick={() => handle(c.id, "reject", "Жалоба отклонена")}
                >
                  Отклонить
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ==================== НАСТРОЙКИ ====================
function SettingsView() {
  const { user, refreshUser } = useAuth();
  const [notify24h, setNotify24h] = useState(user?.notify24h !== false);
  const [notify1h, setNotify1h] = useState(user?.notify1h !== false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNotify24h(user?.notify24h !== false);
    setNotify1h(user?.notify1h !== false);
  }, [user]);

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await apiFetch("/api/me/notifications", {
        method: "PUT",
        body: JSON.stringify({ notify24h, notify1h }),
      });
      await refreshUser();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e?.message ?? "Ошибка сохранения");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 520 }}>
      <h2 style={{ marginBottom: 16 }}>Настройки уведомлений</h2>
      <div style={{ background: "#fff", borderRadius: 10, padding: 16 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, fontSize: 13 }}>
          <input type="checkbox" checked={notify24h} onChange={(e) => setNotify24h(e.target.checked)} />
          Напоминать о занятии за 24 часа (email)
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, fontSize: 13 }}>
          <input type="checkbox" checked={notify1h} onChange={(e) => setNotify1h(e.target.checked)} />
          Напоминать о занятии за 1 час (email)
        </label>

        <button className="btn-primary" type="button" onClick={save} disabled={saving}>
          {saving ? "Сохраняем..." : "Сохранить"}
        </button>
        {saved && <span style={{ marginLeft: 10, fontSize: 12, color: "var(--color-accent)" }}>Сохранено</span>}
        {error && <p style={{ color: "var(--color-danger)", fontSize: 12, marginTop: 8 }}>{error}</p>}

        <p style={{ fontSize: 11, color: "var(--color-text-muted)", marginTop: 14 }}>
          Настройки сохраняются на сервере и учитываются при отправке email-напоминаний.
        </p>
      </div>
      <h3 style={{ fontSize: 14, marginTop: 24, marginBottom: 8 }}>Доступность</h3>
      <A11ySwitcher />
    </div>
  );
}