import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { db } from "./prisma/db";
import { BigNumber } from "@prisma/orm-postgres/runtime";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT ?? 4000);
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

app.use(cors());
app.use(express.json());

// ============================================================================
// ПОЧТА (ФТ-10)
// ============================================================================
const mailTransport =
  process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: String(process.env.SMTP_SECURE ?? "false") === "true",
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      })
    : null;

async function sendMail(to: string, subject: string, text: string) {
  if (!to) return;
  if (!mailTransport) {
    console.log(`\n[MAIL-DEV] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return;
  }
  try {
    await mailTransport.sendMail({
      from: process.env.MAIL_FROM || "StudyBuddy <noreply@studybuddy.local>",
      to,
      subject,
      text,
    });
  } catch (e) {
    console.error("Send mail error:", e);
  }
}

// ============================================================================
// ОБЩИЕ УТИЛИТЫ
// ============================================================================
const pick = (obj: any, ...keys: string[]) => {
  for (const k of keys) {
    if (obj?.[k] !== undefined && obj?.[k] !== null) return obj[k];
  }
  return undefined;
};

const toNum = (v: any): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(typeof v === "object" && v?.toString ? v.toString() : v);
  return Number.isFinite(n) ? n : null;
};

function getPriceLimits(ratingStatus: string) {
  switch (ratingStatus) {
    case "banned":
      return { min: 0, max: 0 };
    case "warning":
      return { min: 300, max: 1200 };
    case "active":
      return { min: 300, max: 2500 };
    case "new":
    default:
      return { min: 300, max: 1500 };
  }
}

async function createRow(model: any, payload: any) {
  const variants = [
    () => model.create(payload),
    () => model.create({ data: payload }),
    () => model.insert(payload),
    () => model.insert({ data: payload }),
  ];
  let lastErr: any;
  for (const fn of variants) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function updateRow(model: any, id: string, payload: any) {
  return await model.where({ id }).updateFirst(payload);
}

async function deleteRow(model: any, id: string) {
  return await model.where({ id }).deleteFirst();
}

const userFullName = (u: any) =>
  `${pick(u, "lastName", "last_name") ?? ""} ${pick(u, "firstName", "first_name") ?? ""} ${pick(u, "patronymic") ?? ""}`.trim();

const normalizeUser = (u: any) => ({
  id: pick(u, "id"),
  email: pick(u, "email"),
  firstName: pick(u, "firstName", "first_name") ?? "",
  lastName: pick(u, "lastName", "last_name") ?? "",
  patronymic: pick(u, "patronymic") ?? "",
  bio: pick(u, "bio") ?? "",
  avatarUrl: pick(u, "avatarUrl", "avatar_url") ?? null,
  isTutor: Boolean(pick(u, "isTutor", "is_tutor")),
  hourlyRate: toNum(pick(u, "hourlyRate", "hourly_rate")),
  ratingStatus: pick(u, "ratingStatus", "rating_status") ?? "new",
  isModerator: Boolean(pick(u, "isModerator", "is_moderator")),
  isBlocked: Boolean(pick(u, "isBlocked", "is_blocked")),
  notify24h: pick(u, "notify24h", "notify_24h") !== false,
  notify1h: pick(u, "notify1h", "notify_1h") !== false,
});

const normalizeLesson = (l: any) => ({
  id: pick(l, "id"),
  studentId: pick(l, "studentId", "student_id"),
  tutorId: pick(l, "tutorId", "tutor_id"),
  format: pick(l, "format") ?? "chat",
  status: pick(l, "status") ?? "pending",
  price: toNum(pick(l, "price")),
  startTime: pick(l, "startTime", "start_time"),
  endTime: pick(l, "endTime", "end_time"),
  cancellationReason: pick(l, "cancellationReason", "cancellation_reason") ?? "",
  createdAt: pick(l, "createdAt", "created_at"),
});

async function findUserById(id: string) {
  const users = await db.orm.public.Users.all();
  return users.find((u: any) => pick(u, "id") === id);
}

async function buildFullProfile(userRow: any) {
  const user = normalizeUser(userRow);
  const userId = user.id;

  const [interestsAll, compsAll, availAll] = await Promise.all([
    db.orm.public.UserInterests.all(),
    db.orm.public.UserCompetencies.all(),
    db.orm.public.TutorAvailability.all(),
  ]);

  const interests = interestsAll
    .filter((i: any) => pick(i, "userId", "user_id") === userId)
    .map((i: any) => ({
      id: pick(i, "id"),
      name: pick(i, "interestName", "interest_name") ?? "",
    }));

  const competencies = compsAll
    .filter((c: any) => pick(c, "userId", "user_id") === userId)
    .map((c: any) => ({
      id: pick(c, "id"),
      name: pick(c, "competencyName", "competency_name") ?? "",
      description: pick(c, "description") ?? "",
    }));

  const availability = availAll
    .filter((a: any) => pick(a, "tutorId", "tutor_id") === userId)
    .map((a: any) => ({
      id: pick(a, "id"),
      dayOfWeek: Number(pick(a, "dayOfWeek", "day_of_week") ?? 0),
      startTime: String(pick(a, "startTime", "start_time") ?? "18:00").slice(0, 5),
      endTime: String(pick(a, "endTime", "end_time") ?? "20:00").slice(0, 5),
      isActive: Boolean(pick(a, "isActive", "is_active") ?? true),
    }));

  return {
    ...user,
    interests,
    competencies,
    availability,
    priceLimits: getPriceLimits(user.ratingStatus),
  };
}

// 3 и более pending-жалоб скрывают репетитора из каталога до решения модератора
function isHiddenByComplaints(userId: string, complaintsAll: any[]) {
  const pending = complaintsAll.filter(
    (c: any) => pick(c, "targetId", "target_id") === userId && pick(c, "status") === "pending"
  );
  return pending.length >= 3;
}

// Проверка пересечения времени у ученика или репетитора
function hasTimeConflict(
  userId: string,
  startDate: Date,
  endDate: Date,
  lessonsAll: any[],
  excludeLessonId?: string
) {
  return lessonsAll.some((l: any) => {
    const id = pick(l, "id");
    if (excludeLessonId && id === excludeLessonId) return false;

    const status = pick(l, "status");
    if (status !== "pending" && status !== "confirmed") return false;

    const isMine =
      pick(l, "studentId", "student_id") === userId ||
      pick(l, "tutorId", "tutor_id") === userId;
    if (!isMine) return false;

    const lStart = new Date(pick(l, "startTime", "start_time")).getTime();
    const lEnd = new Date(pick(l, "endTime", "end_time")).getTime();
    if (Number.isNaN(lStart) || Number.isNaN(lEnd)) return false;

    return lStart < endDate.getTime() && lEnd > startDate.getTime();
  });
}

// ============================================================================
// МИДЛВАРЫ
// ============================================================================
async function authRequired(req: any, res: any, next: any) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Требуется авторизация" });

  let payload: any;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Неверный или истёкший токен" });
  }

  try {
    const user = await findUserById(payload?.sub);
    if (!user) return res.status(401).json({ message: "Пользователь не найден" });
    if (pick(user, "isBlocked", "is_blocked")) {
      return res.status(403).json({ message: "Аккаунт заблокирован модератором" });
    }
    req.auth = payload;
    next();
  } catch (e: any) {
    return res.status(500).json({ message: e?.message ?? "Ошибка проверки пользователя" });
  }
}

async function moderatorRequired(req: any, res: any, next: any) {
  try {
    const user = await findUserById(req.auth?.sub);
    if (!user || !pick(user, "isModerator", "is_moderator")) {
      return res.status(403).json({ message: "Доступ только для модераторов" });
    }
    next();
  } catch (e: any) {
    return res.status(500).json({ message: e?.message ?? "Ошибка проверки прав" });
  }
}

// ============================================================================
// СЛУЖЕБНЫЕ
// ============================================================================
app.get("/", (_req, res) => res.json({ name: "StudyBuddy API", status: "ok" }));

app.get("/api/health", async (_req, res) => {
  try {
    const users = await db.orm.public.Users.all();
    res.json({ status: "ok", usersCount: users.length });
  } catch (e: any) {
    res.status(500).json({ status: "error", message: e?.message ?? "DB error" });
  }
});

// ============================================================================
// РЕПЕТИТОРЫ: ПОИСК, РЕКОМЕНДАЦИИ, КАРТОЧКА
// ============================================================================
app.get("/api/tutors", async (req, res) => {
  try {
    const q = String(req.query.q ?? "").trim().toLowerCase();
    const competency = String(req.query.competency ?? "").trim().toLowerCase();
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const sort = String(req.query.sort ?? "newest");

    const [users, competencies, reviewsAll, complaintsAll] = await Promise.all([
      db.orm.public.Users.all(),
      db.orm.public.UserCompetencies.all(),
      db.orm.public.Reviews.all(),
      db.orm.public.Complaints.all(),
    ]);

    const tutors = users.filter((u: any) => {
      const id = pick(u, "id");
      return (
        pick(u, "isTutor", "is_tutor") &&
        !pick(u, "isBlocked", "is_blocked") &&
        !isHiddenByComplaints(id, complaintsAll)
      );
    });

    const byUser = new Map<string, any[]>();
    for (const c of competencies) {
      const uid = pick(c, "userId", "user_id");
      if (!uid) continue;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid)!.push(c);
    }

    const reviewsByTarget = new Map<string, number[]>();
    for (const r of reviewsAll) {
      const tid = pick(r, "targetId", "target_id");
      if (!tid) continue;
      if (!reviewsByTarget.has(tid)) reviewsByTarget.set(tid, []);
      reviewsByTarget.get(tid)!.push(Number(pick(r, "rating") ?? 0));
    }

    let result = tutors.map((t: any) => {
      const id = pick(t, "id");
      const comps = byUser.get(id) ?? [];
      const ratingStatus = pick(t, "ratingStatus", "rating_status") ?? "new";
      const firstName = pick(t, "firstName", "first_name") ?? "";
      const lastName = pick(t, "lastName", "last_name") ?? "";
      const bio = pick(t, "bio") ?? "";
      const compNames = comps.map((c: any) => pick(c, "competencyName", "competency_name") ?? "");
      const ratings = reviewsByTarget.get(id) ?? [];
      const avgRating = ratings.length
        ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
        : null;

      return {
        id,
        name: `${firstName} ${lastName}`.trim(),
        description: bio || pick(comps[0], "description") || compNames[0] || "Описание не заполнено",
        price: toNum(pick(t, "hourlyRate", "hourly_rate")),
        avatarUrl: pick(t, "avatarUrl", "avatar_url"),
        date: pick(t, "createdAt", "created_at"),
        ratingStatus,
        avgRating,
        reviewsCount: ratings.length,
        competencies: compNames.filter(Boolean),
      };
    });

    if (q) {
      result = result.filter((t) => {
        const haystack = `${t.name} ${t.description} ${t.competencies.join(" ")}`.toLowerCase();
        return haystack.includes(q);
      });
    }
    if (competency) {
      result = result.filter((t) => t.competencies.some((c) => c.toLowerCase().includes(competency)));
    }
    if (minPrice !== null && Number.isFinite(minPrice)) {
      result = result.filter((t) => t.price !== null && t.price >= minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      result = result.filter((t) => t.price !== null && t.price <= maxPrice);
    }

    if (sort === "price_asc") result.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    else if (sort === "price_desc") result.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
    else if (sort === "rating_desc") result.sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0));
    else result.sort((a, b) => new Date(b.date ?? 0).getTime() - new Date(a.date ?? 0).getTime());

    res.json(result);
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки репетиторов" });
  }
});

app.get("/api/tutors/recommended", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const [users, interestsAll, compsAll, reviewsAll, complaintsAll] = await Promise.all([
      db.orm.public.Users.all(),
      db.orm.public.UserInterests.all(),
      db.orm.public.UserCompetencies.all(),
      db.orm.public.Reviews.all(),
      db.orm.public.Complaints.all(),
    ]);

    const myInterests = interestsAll
      .filter((i: any) => pick(i, "userId", "user_id") === userId)
      .map((i: any) => String(pick(i, "interestName", "interest_name") ?? "").toLowerCase())
      .filter(Boolean);

    const tutors = users.filter((u: any) => {
      const id = pick(u, "id");
      return (
        pick(u, "isTutor", "is_tutor") &&
        !pick(u, "isBlocked", "is_blocked") &&
        !isHiddenByComplaints(id, complaintsAll) &&
        id !== userId
      );
    });

    const compsByUser = new Map<string, string[]>();
    for (const c of compsAll) {
      const uid = pick(c, "userId", "user_id");
      const name = String(pick(c, "competencyName", "competency_name") ?? "").toLowerCase();
      if (!uid || !name) continue;
      if (!compsByUser.has(uid)) compsByUser.set(uid, []);
      compsByUser.get(uid)!.push(name);
    }

    const ratingsByTarget = new Map<string, number[]>();
    for (const r of reviewsAll) {
      const tid = pick(r, "targetId", "target_id");
      if (!tid) continue;
      if (!ratingsByTarget.has(tid)) ratingsByTarget.set(tid, []);
      ratingsByTarget.get(tid)!.push(Number(pick(r, "rating") ?? 0));
    }

    const scored = tutors
      .map((t: any) => {
        const id = pick(t, "id");
        const comps = compsByUser.get(id) ?? [];

        const matchedInterests = myInterests.filter((mi) =>
          comps.some((c) => c.includes(mi) || mi.includes(c))
        ).length;
        const overlap = myInterests.length ? matchedInterests / myInterests.length : 0;

        const ratings = ratingsByTarget.get(id) ?? [];
        const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
        const score = overlap * 0.7 + (avg / 5) * 0.3;

        return {
          id,
          name: `${pick(t, "firstName", "first_name") ?? ""} ${pick(t, "lastName", "last_name") ?? ""}`.trim(),
          description: pick(t, "bio") ?? comps[0] ?? "Описание не заполнено",
          price: toNum(pick(t, "hourlyRate", "hourly_rate")),
          avgRating: ratings.length ? Number(avg.toFixed(1)) : null,
          competencies: comps,
          score,
        };
      })
      .filter((t) => t.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    res.json(scored);
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка рекомендаций" });
  }
});

app.get("/api/tutors/:id", async (req, res) => {
  try {
    const found = await findUserById(req.params.id);
    const complaintsAll = await db.orm.public.Complaints.all();

    if (
      !found ||
      !pick(found, "isTutor", "is_tutor") ||
      pick(found, "isBlocked", "is_blocked") ||
      isHiddenByComplaints(req.params.id, complaintsAll)
    ) {
      return res.status(404).json({ message: "Репетитор не найден или временно скрыт" });
    }

    const profile = await buildFullProfile(found);
    const [reviewsAll, usersAll] = await Promise.all([
      db.orm.public.Reviews.all(),
      db.orm.public.Users.all(),
    ]);
    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    const reviews = reviewsAll
      .filter((r: any) => pick(r, "targetId", "target_id") === req.params.id)
      .map((r: any) => {
        const author = userMap.get(pick(r, "authorId", "author_id"));
        return {
          id: pick(r, "id"),
          rating: Number(pick(r, "rating") ?? 0),
          comment: pick(r, "comment") ?? "",
          createdAt: pick(r, "createdAt", "created_at"),
          authorName: author ? userFullName(author) : "Пользователь",
        };
      });

    const avgRating = reviews.length
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
      : null;

    res.json({ ...profile, avgRating, reviewsCount: reviews.length, reviews });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки репетитора" });
  }
});

// ============================================================================
// АВТОРИЗАЦИЯ И ПРОФИЛЬ
// ============================================================================
app.post("/api/auth/register", async (req, res) => {
  try {
    const body = req.body ?? {};
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const firstName = String(body.firstName ?? body.first_name ?? "").trim();
    const lastName = String(body.lastName ?? body.last_name ?? "").trim();
    const patronymic = String(body.patronymic ?? "").trim();

    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return res.status(400).json({ message: "Некорректный email" });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Пароль должен быть не менее 6 символов" });
    }
    if (!firstName || !lastName) {
      return res.status(400).json({ message: "Укажите имя и фамилию" });
    }

    const users = await db.orm.public.Users.all();
    if (users.some((u: any) => String(pick(u, "email") ?? "").toLowerCase() === email)) {
      return res.status(409).json({ message: "Пользователь с таким email уже существует" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const payloadVariants: any[] = [
      { email, passwordHash, firstName, lastName, patronymic: patronymic || null, isTutor: false, ratingStatus: "new" },
      { email, passwordHash, firstName, lastName, isTutor: false, ratingStatus: "new" },
    ];

    let created: any = null;
    let lastErr: any = null;
    for (const payload of payloadVariants) {
      try {
        created = await createRow(db.orm.public.Users, payload);
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!created) throw lastErr;

    const profile = await buildFullProfile(created);
    const token = jwt.sign(
      { sub: profile.id, email: profile.email, isTutor: profile.isTutor },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN as any }
    );

    res.status(201).json({ token, user: profile });
  } catch (e: any) {
    console.error("Register error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка регистрации" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const body = req.body ?? {};
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    const users = await db.orm.public.Users.all();
    const found = users.find((u: any) => String(pick(u, "email") ?? "").toLowerCase() === email);
    if (!found) return res.status(401).json({ message: "Неверный email или пароль" });

    const hash = String(pick(found, "passwordHash", "password_hash") ?? "");
    const ok = await bcrypt.compare(password, hash);
    if (!ok) return res.status(401).json({ message: "Неверный email или пароль" });

    if (pick(found, "isBlocked", "is_blocked")) {
      return res.status(403).json({ message: "Аккаунт заблокирован модератором" });
    }

    const profile = await buildFullProfile(found);
    const token = jwt.sign(
      { sub: profile.id, email: profile.email, isTutor: profile.isTutor },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN as any }
    );

    res.json({ token, user: profile });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка входа" });
  }
});

app.get("/api/auth/me", authRequired, async (req: any, res) => {
  try {
    const found = await findUserById(req.auth?.sub);
    if (!found) return res.status(404).json({ message: "Пользователь не найден" });
    const profile = await buildFullProfile(found);
    res.json({ user: profile });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка получения профиля" });
  }
});

app.put("/api/me/profile", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const { bio, interests } = req.body ?? {};

    const found = await findUserById(userId);
    if (!found) return res.status(404).json({ message: "Пользователь не найден" });

    if (bio !== undefined) {
      await updateRow(db.orm.public.Users, userId, { bio });
    }

    if (Array.isArray(interests)) {
      const allInterests = await db.orm.public.UserInterests.all();
      const mine = allInterests.filter((i: any) => pick(i, "userId", "user_id") === userId);
      for (const row of mine) {
        await deleteRow(db.orm.public.UserInterests, pick(row, "id"));
      }

      const clean = interests
        .map((s: any) => String(s ?? "").trim())
        .filter((s: string) => s.length > 0);

      for (const name of clean) {
        await createRow(db.orm.public.UserInterests, { userId, interestName: name });
      }
    }

    const updated = await findUserById(userId);
    const profile = await buildFullProfile(updated);
    res.json({ user: profile });
  } catch (e: any) {
    console.error("Profile update error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка обновления профиля" });
  }
});

app.put("/api/me/tutor", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const { bio, hourlyRate, competencies, availability } = req.body ?? {};

    const found = await findUserById(userId);
    if (!found) return res.status(404).json({ message: "Пользователь не найден" });

    if (pick(found, "isBlocked", "is_blocked")) {
      return res.status(403).json({ message: "Аккаунт заблокирован" });
    }

    const ratingStatus = String(pick(found, "ratingStatus", "rating_status") ?? "new");
    if (ratingStatus === "banned") {
      return res.status(403).json({ message: "Аккаунт забанен, действие недоступно" });
    }

    const limits = getPriceLimits(ratingStatus);
    const price = Number(hourlyRate);
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ message: "Укажите корректную цену за занятие" });
    }
    if (price < limits.min || price > limits.max) {
      return res.status(400).json({
        message: `Цена должна быть от ${limits.min} до ${limits.max} ₽ для вашего статуса (${ratingStatus})`,
      });
    }

    if (!Array.isArray(competencies) || competencies.length === 0) {
      return res.status(400).json({ message: "Добавьте хотя бы одну компетенцию" });
    }

    await updateRow(db.orm.public.Users, userId, {
      isTutor: true,
      hourlyRate: new BigNumber(String(price)),
      bio: bio ?? "",
    });

    const allComps = await db.orm.public.UserCompetencies.all();
    const myComps = allComps.filter((c: any) => pick(c, "userId", "user_id") === userId);
    for (const row of myComps) {
      await deleteRow(db.orm.public.UserCompetencies, pick(row, "id"));
    }

    for (const comp of competencies) {
      const name = String(comp?.name ?? comp?.competencyName ?? "").trim();
      const desc = String(comp?.description ?? "").trim();
      if (!name) continue;
      await createRow(db.orm.public.UserCompetencies, {
        userId,
        competencyName: name,
        description: desc,
      });
    }

    if (Array.isArray(availability)) {
      const allAvail = await db.orm.public.TutorAvailability.all();
      const myAvail = allAvail.filter((a: any) => pick(a, "tutorId", "tutor_id") === userId);
      for (const row of myAvail) {
        await deleteRow(db.orm.public.TutorAvailability, pick(row, "id"));
      }

      for (const slot of availability) {
        const day = Number(slot?.dayOfWeek ?? slot?.day_of_week ?? 0);
        const rawStart = String(slot?.startTime ?? slot?.start_time ?? "").trim();
        const rawEnd = String(slot?.endTime ?? slot?.end_time ?? "").trim();
        if (!rawStart || !rawEnd) continue;

        const startCandidates = [rawStart.length === 5 ? `${rawStart}:00` : rawStart, rawStart];
        const endCandidates = [rawEnd.length === 5 ? `${rawEnd}:00` : rawEnd, rawEnd];

        let slotCreated = false;
        for (let i = 0; i < 2 && !slotCreated; i++) {
          try {
            await createRow(db.orm.public.TutorAvailability, {
              tutorId: userId,
              dayOfWeek: day,
              startTime: startCandidates[i],
              endTime: endCandidates[i],
              isActive: true,
            });
            slotCreated = true;
          } catch {}
        }
      }
    }

    const updated = await findUserById(userId);
    const profile = await buildFullProfile(updated);
    res.json({ user: profile });
  } catch (e: any) {
    console.error("Tutor update error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка сохранения данных репетитора" });
  }
});

app.put("/api/me/notifications", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const { notify24h, notify1h } = req.body ?? {};

    await updateRow(db.orm.public.Users, userId, {
      notify24h: Boolean(notify24h),
      notify1h: Boolean(notify1h),
    });

    const updated = await findUserById(userId);
    const profile = await buildFullProfile(updated);
    res.json({ user: profile });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка сохранения настроек" });
  }
});

// ============================================================================
// МОИ УЧЕНИКИ (ФТ-14) И ПЛАН ЗАНЯТИЯ (ФТ-18)
// ============================================================================
app.get("/api/me/students", authRequired, async (req: any, res) => {
  try {
    const tutorId = req.auth?.sub;
    const me = await findUserById(tutorId);
    if (!me || !pick(me, "isTutor", "is_tutor")) {
      return res.status(403).json({ message: "Доступно только репетиторам" });
    }

    const [lessonsAll, usersAll, plansAll] = await Promise.all([
      db.orm.public.Lessons.all(),
      db.orm.public.Users.all(),
      db.orm.public.LessonPlans.all(),
    ]);

    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    const plansByLesson = new Map<string, string>();
    for (const p of plansAll) {
      plansByLesson.set(pick(p, "lessonId", "lesson_id"), pick(p, "planContent", "plan_content") ?? "");
    }

    const myLessons = lessonsAll.filter((l: any) => pick(l, "tutorId", "tutor_id") === tutorId);
    const byStudent = new Map<string, any[]>();
    for (const l of myLessons) {
      const sid = pick(l, "studentId", "student_id");
      if (!sid) continue;
      if (!byStudent.has(sid)) byStudent.set(sid, []);
      byStudent.get(sid)!.push(l);
    }

    const result = Array.from(byStudent.entries()).map(([studentId, lessons]) => {
      const student = userMap.get(studentId);
      const sorted = lessons
        .map((l: any) => ({
          ...normalizeLesson(l),
          planContent: plansByLesson.get(pick(l, "id")) ?? "",
        }))
        .sort((a: any, b: any) => new Date(b.startTime ?? 0).getTime() - new Date(a.startTime ?? 0).getTime());

      return {
        studentId,
        studentName: student ? userFullName(student) : "Ученик",
        studentEmail: student ? pick(student, "email") ?? "" : "",
        lessonsCount: lessons.length,
        lessons: sorted,
      };
    });

    res.json(result);
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки учеников" });
  }
});

app.put("/api/lessons/:id/plan", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const planContent = String(req.body?.planContent ?? "").trim();
    if (!planContent) return res.status(400).json({ message: "Введите план занятия" });

    const lessons = await db.orm.public.Lessons.all();
    const found = lessons.find((l: any) => pick(l, "id") === req.params.id);
    if (!found) return res.status(404).json({ message: "Занятие не найдено" });
    if (pick(found, "tutorId", "tutor_id") !== userId) {
      return res.status(403).json({ message: "План может задавать только репетитор" });
    }

    const plansAll = await db.orm.public.LessonPlans.all();
    const existing = plansAll.find((p: any) => pick(p, "lessonId", "lesson_id") === req.params.id);

    if (existing) {
      await updateRow(db.orm.public.LessonPlans, pick(existing, "id"), { planContent });
    } else {
      await createRow(db.orm.public.LessonPlans, {
        lessonId: req.params.id,
        planContent,
      });
    }

    res.json({ ok: true, planContent });
  } catch (e: any) {
    console.error("Plan update error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка сохранения плана" });
  }
});

// ============================================================================
// ЗАНЯТИЯ (ФТ-6, ФТ-7, ФТ-12, ФТ-15)
// ============================================================================
app.post("/api/lessons", authRequired, async (req: any, res) => {
  try {
    const studentId = req.auth?.sub;
    const { tutorId, startTime, endTime, format } = req.body ?? {};

    if (!tutorId) return res.status(400).json({ message: "Не указан репетитор" });
    if (String(studentId) === String(tutorId)) {
      return res.status(400).json({ message: "Нельзя записаться к самому себе" });
    }

    const validFormats = ["online_call", "chat", "offline"];
    const fmt = String(format ?? "chat");
    if (!validFormats.includes(fmt)) {
      return res.status(400).json({ message: "Некорректный формат обучения" });
    }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({ message: "Некорректное время занятия" });
    }

    const [lessonsAll, complaintsAll] = await Promise.all([
      db.orm.public.Lessons.all(),
      db.orm.public.Complaints.all(),
    ]);

    const tutorRow = await findUserById(String(tutorId));
    if (
      !tutorRow ||
      !pick(tutorRow, "isTutor", "is_tutor") ||
      pick(tutorRow, "isBlocked", "is_blocked") ||
      isHiddenByComplaints(String(tutorId), complaintsAll)
    ) {
      return res.status(404).json({ message: "Репетитор не найден" });
    }

    const priceNum = toNum(pick(tutorRow, "hourlyRate", "hourly_rate"));
    if (priceNum === null || priceNum <= 0) {
      return res.status(400).json({ message: "У репетитора не указана цена" });
    }

    if (hasTimeConflict(String(tutorId), startDate, endDate, lessonsAll)) {
      return res.status(409).json({ message: "У репетитора уже есть занятие на это время" });
    }
    if (hasTimeConflict(String(studentId), startDate, endDate, lessonsAll)) {
      return res.status(409).json({ message: "У вас уже есть занятие на это время" });
    }

    const created = await createRow(db.orm.public.Lessons, {
      studentId,
      tutorId: String(tutorId),
      format: fmt,
      status: "pending",
      price: new BigNumber(String(priceNum)),
      startTime: startDate,
      endTime: endDate,
    });

    const studentRow = await findUserById(studentId);
    const tutorEmail = pick(tutorRow, "email");
    const studentEmail = studentRow ? pick(studentRow, "email") : "";
    const tutorName = userFullName(tutorRow);
    const studentName = studentRow ? userFullName(studentRow) : "Ученик";
    const whenStr = startDate.toLocaleString("ru-RU");

    if (tutorEmail) {
      void sendMail(
        tutorEmail,
        "StudyBuddy: новая заявка на занятие",
        `Здравствуйте, ${tutorName}!\nПользователь ${studentName} записался на занятие ${whenStr} (формат: ${fmt}).\nПроверьте раздел «Календарь» в личном кабинете.`
      );
    }
    if (studentEmail) {
      void sendMail(
        studentEmail,
        "StudyBuddy: заявка отправлена",
        `Здравствуйте, ${studentName}!\nВаша заявка к репетитору ${tutorName} на ${whenStr} отправлена. Ожидайте подтверждения.`
      );
    }

    res.status(201).json({ lesson: normalizeLesson(created) });
  } catch (e: any) {
    console.error("Create lesson error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка записи на занятие" });
  }
});

app.get("/api/lessons", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const [lessonsAll, usersAll, reviewsAll, plansAll] = await Promise.all([
      db.orm.public.Lessons.all(),
      db.orm.public.Users.all(),
      db.orm.public.Reviews.all(),
      db.orm.public.LessonPlans.all(),
    ]);

    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    const planMap = new Map<string, string>();
    for (const p of plansAll) {
      planMap.set(pick(p, "lessonId", "lesson_id"), pick(p, "planContent", "plan_content") ?? "");
    }

    const reviewedByMe = new Set<string>();
    for (const r of reviewsAll) {
      if (pick(r, "authorId", "author_id") === userId) {
        reviewedByMe.add(pick(r, "lessonId", "lesson_id"));
      }
    }

    const mine = lessonsAll
      .filter(
        (l: any) =>
          pick(l, "studentId", "student_id") === userId ||
          pick(l, "tutorId", "tutor_id") === userId
      )
      .map((l: any) => {
        const nl = normalizeLesson(l);
        const student = userMap.get(nl.studentId);
        const tutor = userMap.get(nl.tutorId);
        return {
          ...nl,
          myRole: nl.tutorId === userId ? "tutor" : "student",
          studentName: student ? userFullName(student) : "",
          tutorName: tutor ? userFullName(tutor) : "",
          hasReview: reviewedByMe.has(nl.id),
          planContent: planMap.get(nl.id) ?? "",
        };
      })
      .sort((a: any, b: any) => new Date(b.startTime ?? 0).getTime() - new Date(a.startTime ?? 0).getTime());

    res.json(mine);
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки занятий" });
  }
});

app.post("/api/lessons/:id/accept", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const lessons = await db.orm.public.Lessons.all();
    const found = lessons.find((l: any) => pick(l, "id") === req.params.id);
    if (!found) return res.status(404).json({ message: "Занятие не найдено" });
    if (pick(found, "tutorId", "tutor_id") !== userId) {
      return res.status(403).json({ message: "Только репетитор может принять заявку" });
    }

    const startDate = new Date(pick(found, "startTime", "start_time"));
    const endDate = new Date(pick(found, "endTime", "end_time"));
    if (hasTimeConflict(userId, startDate, endDate, lessons, req.params.id)) {
      return res.status(409).json({ message: "На это время уже есть другое подтверждённое занятие" });
    }

    await updateRow(db.orm.public.Lessons, req.params.id, { status: "confirmed" });

    const student = await findUserById(pick(found, "studentId", "student_id"));
    const tutor = await findUserById(pick(found, "tutorId", "tutor_id"));
    const studentEmail = student ? pick(student, "email") : "";
    const whenStr = !Number.isNaN(startDate.getTime()) ? startDate.toLocaleString("ru-RU") : "";

    if (studentEmail) {
      void sendMail(
        studentEmail,
        "StudyBuddy: занятие подтверждено",
        `Здравствуйте, ${student ? userFullName(student) : "ученик"}!\nЗанятие с ${tutor ? userFullName(tutor) : "репетитором"} на ${whenStr} подтверждено.`
      );
    }

    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка подтверждения" });
  }
});

app.post("/api/lessons/:id/decline", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const lessons = await db.orm.public.Lessons.all();
    const found = lessons.find((l: any) => pick(l, "id") === req.params.id);
    if (!found) return res.status(404).json({ message: "Занятие не найдено" });
    if (pick(found, "tutorId", "tutor_id") !== userId) {
      return res.status(403).json({ message: "Только репетитор может отклонить заявку" });
    }
    await updateRow(db.orm.public.Lessons, req.params.id, {
      status: "cancelled",
      cancellationReason: "Отклонено репетитором",
    });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка отклонения" });
  }
});

app.post("/api/lessons/:id/cancel", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const reason = String(req.body?.reason ?? "Отменено пользователем");
    const lessons = await db.orm.public.Lessons.all();
    const found = lessons.find((l: any) => pick(l, "id") === req.params.id);
    if (!found) return res.status(404).json({ message: "Занятие не найдено" });

    const isStudent = pick(found, "studentId", "student_id") === userId;
    const isTutor = pick(found, "tutorId", "tutor_id") === userId;
    if (!isStudent && !isTutor) return res.status(403).json({ message: "Нет доступа к занятию" });

    await updateRow(db.orm.public.Lessons, req.params.id, {
      status: "cancelled",
      cancellationReason: reason,
    });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка отмены" });
  }
});

app.post("/api/lessons/:id/complete", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const lessons = await db.orm.public.Lessons.all();
    const found = lessons.find((l: any) => pick(l, "id") === req.params.id);
    if (!found) return res.status(404).json({ message: "Занятие не найдено" });

    const isParticipant =
      pick(found, "studentId", "student_id") === userId ||
      pick(found, "tutorId", "tutor_id") === userId;
    if (!isParticipant) return res.status(403).json({ message: "Нет доступа к занятию" });

    if (pick(found, "status") !== "confirmed") {
      return res.status(400).json({ message: "Завершить можно только подтверждённое занятие" });
    }

    await updateRow(db.orm.public.Lessons, req.params.id, { status: "completed" });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка завершения занятия" });
  }
});

// ============================================================================
// ОТЗЫВЫ (ФТ-8)
// ============================================================================
app.post("/api/reviews", authRequired, async (req: any, res) => {
  try {
    const authorId = req.auth?.sub;
    const { lessonId, rating, comment } = req.body ?? {};

    const ratingNum = Number(rating);
    if (!lessonId) return res.status(400).json({ message: "Не указано занятие" });
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ message: "Оценка должна быть целым числом от 1 до 5" });
    }

    const lessons = await db.orm.public.Lessons.all();
    const lesson = lessons.find((l: any) => pick(l, "id") === lessonId);
    if (!lesson) return res.status(404).json({ message: "Занятие не найдено" });

    if (pick(lesson, "status") !== "completed") {
      return res.status(400).json({ message: "Оценить можно только завершённое занятие" });
    }

    const studentId = pick(lesson, "studentId", "student_id");
    const tutorId = pick(lesson, "tutorId", "tutor_id");

    if (authorId !== studentId && authorId !== tutorId) {
      return res.status(403).json({ message: "Вы не участник этого занятия" });
    }

    const targetId = authorId === studentId ? tutorId : studentId;

    const reviewsAll = await db.orm.public.Reviews.all();
    const already = reviewsAll.some(
      (r: any) =>
        pick(r, "lessonId", "lesson_id") === lessonId &&
        pick(r, "authorId", "author_id") === authorId
    );
    if (already) {
      return res.status(409).json({ message: "Вы уже оставили отзыв по этому занятию" });
    }

    const created = await createRow(db.orm.public.Reviews, {
      lessonId,
      authorId,
      targetId,
      rating: ratingNum,
      comment: String(comment ?? "").trim(),
    });

    // Рейтинг репетитора пересчитываем ТОЛЬКО если отзыв оставлен учеником о репетиторе
    if (authorId === studentId && targetId === tutorId) {
      const tutorReviews = reviewsAll
        .filter((r: any) => pick(r, "targetId", "target_id") === tutorId)
        .map((r: any) => Number(pick(r, "rating") ?? 0));
      tutorReviews.push(ratingNum);

      const avg = tutorReviews.reduce((a, b) => a + b, 0) / tutorReviews.length;
      const tutorRow = await findUserById(tutorId);
      const currentStatus = String(pick(tutorRow, "ratingStatus", "rating_status") ?? "new");

      if (currentStatus !== "banned") {
        let newStatus = currentStatus;
        if (tutorReviews.length >= 2) {
          if (avg >= 4.5) newStatus = "active";
          else if (avg < 3.5) newStatus = "warning";
          else if (currentStatus === "new") newStatus = "active";
        }
        if (newStatus !== currentStatus) {
          try {
            await updateRow(db.orm.public.Users, tutorId, { ratingStatus: newStatus });
          } catch {}
        }
      }
    }

    res.status(201).json({
      review: {
        id: pick(created, "id"),
        lessonId,
        authorId,
        targetId,
        rating: ratingNum,
        comment: String(comment ?? "").trim(),
      },
    });
  } catch (e: any) {
    console.error("Create review error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка сохранения отзыва" });
  }
});

// ============================================================================
// ЖАЛОБЫ (ФТ-9, ФТ-16) И МОДЕРАЦИЯ (ФТ-17)
// ============================================================================
app.post("/api/complaints", authRequired, async (req: any, res) => {
  try {
    const authorId = req.auth?.sub;
    const { targetId, lessonId, reason } = req.body ?? {};

    if (!targetId) return res.status(400).json({ message: "Не указан пользователь, на которого жалуетесь" });
    if (String(authorId) === String(targetId)) {
      return res.status(400).json({ message: "Нельзя пожаловаться на самого себя" });
    }
    const text = String(reason ?? "").trim();
    if (!text) return res.status(400).json({ message: "Укажите причину жалобы" });

    const target = await findUserById(String(targetId));
    if (!target) return res.status(404).json({ message: "Пользователь не найден" });

    const created = await createRow(db.orm.public.Complaints, {
      authorId,
      targetId: String(targetId),
      lessonId: lessonId || null,
      reason: text,
      status: "pending",
    });

    // Уведомляем модераторов (ФТ-10/ФТ-17)
    const [usersAll, complaintsAll] = await Promise.all([
      db.orm.public.Users.all(),
      db.orm.public.Complaints.all(),
    ]);

    const pendingCount = complaintsAll.filter(
      (c: any) => pick(c, "targetId", "target_id") === String(targetId) && pick(c, "status") === "pending"
    ).length;

    const moderators = usersAll.filter((u: any) => pick(u, "isModerator", "is_moderator"));
    for (const mod of moderators) {
      const email = pick(mod, "email");
      if (email) {
        void sendMail(
          email,
          "StudyBuddy: новая жалоба",
          `Поступила жалоба на ${userFullName(target)} (${targetId}).\nПричина: ${text}\nВсего активных жалоб на пользователя: ${pendingCount}.`
        );
      }
    }

    res.status(201).json({ complaint: created, pendingCount });
  } catch (e: any) {
    console.error("Create complaint error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка отправки жалобы" });
  }
});

app.get("/api/moderation/complaints", authRequired, moderatorRequired, async (_req, res) => {
  try {
    const [complaintsAll, usersAll] = await Promise.all([
      db.orm.public.Complaints.all(),
      db.orm.public.Users.all(),
    ]);

    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    const pendingByTarget = new Map<string, number>();
    for (const c of complaintsAll) {
      if (pick(c, "status") === "pending") {
        const tid = pick(c, "targetId", "target_id");
        if (tid) pendingByTarget.set(tid, (pendingByTarget.get(tid) ?? 0) + 1);
      }
    }

    const result = complaintsAll
      .map((c: any) => {
        const author = userMap.get(pick(c, "authorId", "author_id"));
        const target = userMap.get(pick(c, "targetId", "target_id"));
        const targetId = pick(c, "targetId", "target_id");
        return {
          id: pick(c, "id"),
          authorId: pick(c, "authorId", "author_id"),
          targetId,
          lessonId: pick(c, "lessonId", "lesson_id") ?? null,
          reason: pick(c, "reason") ?? "",
          status: pick(c, "status") ?? "pending",
          createdAt: pick(c, "createdAt", "created_at"),
          authorName: author ? userFullName(author) : "Пользователь",
          targetName: target ? userFullName(target) : "Пользователь",
          targetEmail: target ? pick(target, "email") ?? "" : "",
          targetBlocked: target ? Boolean(pick(target, "isBlocked", "is_blocked")) : false,
          targetPendingComplaints: pendingByTarget.get(targetId) ?? 0,
        };
      })
      .sort((a: any, b: any) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());

    res.json(result);
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки жалоб" });
  }
});

app.patch("/api/moderation/complaints/:id", authRequired, moderatorRequired, async (req: any, res) => {
  try {
    const moderatorId = req.auth?.sub;
    const { action, actionTaken } = req.body ?? {};

    const complaints = await db.orm.public.Complaints.all();
    const found = complaints.find((c: any) => pick(c, "id") === req.params.id);
    if (!found) return res.status(404).json({ message: "Жалоба не найдена" });

    const newStatus = action === "reject" ? "rejected" : "resolved";
    await updateRow(db.orm.public.Complaints, req.params.id, { status: newStatus });

    if (action === "block") {
      const targetId = pick(found, "targetId", "target_id");
      await updateRow(db.orm.public.Users, targetId, {
        isBlocked: true,
        ratingStatus: "banned",
      });
    }

    try {
      await createRow(db.orm.public.ModerationLogs, {
        moderatorId,
        complaintId: req.params.id,
        actionTaken: String(
          actionTaken ??
            (action === "reject"
              ? "Жалоба отклонена"
              : action === "block"
              ? "Блокировка пользователя"
              : "Жалоба обработана")
        ),
      });
    } catch (e) {
      console.error("Moderation log error:", e);
    }

    res.json({ ok: true, status: newStatus, blocked: action === "block" });
  } catch (e: any) {
    console.error("Moderation action error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка обработки жалобы" });
  }
});

// ============================================================================
// ЧАТ (ФТ-13)
// ============================================================================
app.get("/api/messages", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const withUserId = String(req.query.withUserId ?? "").trim();
    if (!withUserId) return res.status(400).json({ message: "Не указан собеседник" });

    const [messagesAll, usersAll] = await Promise.all([
      db.orm.public.Messages.all(),
      db.orm.public.Users.all(),
    ]);

    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    // Помечаем входящие сообщения от собеседника прочитанными
    const markedIds = new Set<string>();
    for (const m of messagesAll) {
      const s = pick(m, "senderId", "sender_id");
      const r = pick(m, "receiverId", "receiver_id");
      if (r === userId && s === withUserId && !pick(m, "isRead", "is_read")) {
        const mid = pick(m, "id");
        try {
          await updateRow(db.orm.public.Messages, mid, { isRead: true });
          markedIds.add(mid);
        } catch {}
      }
    }

    const dialog = messagesAll
      .filter((m: any) => {
        const s = pick(m, "senderId", "sender_id");
        const r = pick(m, "receiverId", "receiver_id");
        return (s === userId && r === withUserId) || (s === withUserId && r === userId);
      })
      .sort(
        (a: any, b: any) =>
          new Date(pick(a, "createdAt", "created_at") ?? 0).getTime() -
          new Date(pick(b, "createdAt", "created_at") ?? 0).getTime()
      )
      .map((m: any) => {
        const sender = userMap.get(pick(m, "senderId", "sender_id"));
        const mid = pick(m, "id");
        return {
          id: mid,
          senderId: pick(m, "senderId", "sender_id"),
          receiverId: pick(m, "receiverId", "receiver_id"),
          lessonId: pick(m, "lessonId", "lesson_id") ?? null,
          content: pick(m, "content") ?? "",
          isRead: markedIds.has(mid) || Boolean(pick(m, "isRead", "is_read")),
          createdAt: pick(m, "createdAt", "created_at"),
          senderName: sender ? userFullName(sender) : "",
          mine: pick(m, "senderId", "sender_id") === userId,
        };
      });

    const partner = userMap.get(withUserId);

    res.json({
      partner: partner
        ? {
            id: pick(partner, "id"),
            name: userFullName(partner),
            email: pick(partner, "email"),
          }
        : null,
      messages: dialog,
    });
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки сообщений" });
  }
});

app.post("/api/messages", authRequired, async (req: any, res) => {
  try {
    const senderId = req.auth?.sub;
    const { receiverId, content, lessonId } = req.body ?? {};

    if (!receiverId) return res.status(400).json({ message: "Не указан получатель" });
    if (String(senderId) === String(receiverId)) {
      return res.status(400).json({ message: "Нельзя написать самому себе" });
    }
    const text = String(content ?? "").trim();
    if (!text) return res.status(400).json({ message: "Введите сообщение" });

    const receiver = await findUserById(String(receiverId));
    if (!receiver) return res.status(404).json({ message: "Получатель не найден" });
    if (pick(receiver, "isBlocked", "is_blocked")) {
      return res.status(403).json({ message: "Получатель заблокирован" });
    }

    const created = await createRow(db.orm.public.Messages, {
      senderId,
      receiverId: String(receiverId),
      lessonId: lessonId || null,
      content: text,
      isRead: false,
    });

    res.status(201).json({ message: created });
  } catch (e: any) {
    console.error("Send message error:", e);
    res.status(500).json({ message: e?.message ?? "Ошибка отправки сообщения" });
  }
});

app.get("/api/conversations", authRequired, async (req: any, res) => {
  try {
    const userId = req.auth?.sub;
    const [messagesAll, usersAll, lessonsAll] = await Promise.all([
      db.orm.public.Messages.all(),
      db.orm.public.Users.all(),
      db.orm.public.Lessons.all(),
    ]);

    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    const partnerIds = new Set<string>();

    for (const m of messagesAll) {
      const s = pick(m, "senderId", "sender_id");
      const r = pick(m, "receiverId", "receiver_id");
      if (s === userId && r) partnerIds.add(r);
      if (r === userId && s) partnerIds.add(s);
    }

    for (const l of lessonsAll) {
      const s = pick(l, "studentId", "student_id");
      const t = pick(l, "tutorId", "tutor_id");
      if (s === userId && t) partnerIds.add(t);
      if (t === userId && s) partnerIds.add(s);
    }

    const conversations = Array.from(partnerIds)
      .map((pid) => {
        const partner = userMap.get(pid);
        if (!partner) return null;
        const dialogMessages = messagesAll.filter((m: any) => {
          const s = pick(m, "senderId", "sender_id");
          const r = pick(m, "receiverId", "receiver_id");
          return (s === userId && r === pid) || (s === pid && r === userId);
        });

        const last = dialogMessages.sort(
          (a: any, b: any) =>
            new Date(pick(a, "createdAt", "created_at") ?? 0).getTime() -
            new Date(pick(b, "createdAt", "created_at") ?? 0).getTime()
        )[dialogMessages.length - 1];

        const unreadCount = dialogMessages.filter(
          (m: any) =>
            pick(m, "receiverId", "receiver_id") === userId &&
            pick(m, "senderId", "sender_id") === pid &&
            !pick(m, "isRead", "is_read")
        ).length;

        return {
          userId: pid,
          name: userFullName(partner),
          email: pick(partner, "email") ?? "",
          lastMessage: last ? pick(last, "content") : "",
          lastAt: last ? pick(last, "createdAt", "created_at") : null,
          lastMessageMine: last ? pick(last, "senderId", "sender_id") === userId : false,
          unreadCount,
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => new Date(b.lastAt ?? 0).getTime() - new Date(a.lastAt ?? 0).getTime());

    res.json(conversations);
  } catch (e: any) {
    res.status(500).json({ message: e?.message ?? "Ошибка загрузки диалогов" });
  }
});

app.post("/api/auth/logout", (_req, res) => res.json({ ok: true }));

// ============================================================================
// ПЛАНИРОВЩИК НАПОМИНАНИЙ (ФТ-10)
// ============================================================================
async function checkLessonReminders() {
  try {
    const now = Date.now();
    const [lessonsAll, usersAll] = await Promise.all([
      db.orm.public.Lessons.all(),
      db.orm.public.Users.all(),
    ]);
    const userMap = new Map<string, any>();
    for (const u of usersAll) userMap.set(pick(u, "id"), u);

    for (const l of lessonsAll) {
      if (pick(l, "status") !== "confirmed") continue;
      const startRaw = pick(l, "startTime", "start_time");
      const startMs = new Date(startRaw).getTime();
      if (Number.isNaN(startMs) || startMs <= now) continue;

      const diff = startMs - now;
      const id = pick(l, "id");
      const studentId = pick(l, "studentId", "student_id");
      const tutorId = pick(l, "tutorId", "tutor_id");
      const student = userMap.get(studentId);
      const tutor = userMap.get(tutorId);
      const timeStr = new Date(startMs).toLocaleString("ru-RU");

      // 24 часа: окно 23–24 ч. Если уже меньше 23 ч, тихо помечаем, чтобы не слать «24ч» позже
      const reminded24h = pick(l, "reminded24h", "reminded_24h");
      if (!reminded24h) {
        if (diff <= 24 * 3600 * 1000 && diff > 23 * 3600 * 1000) {
          if (student && pick(student, "notify24h", "notify_24h") !== false && pick(student, "email")) {
            void sendMail(
              pick(student, "email"),
              "StudyBuddy: напоминание о занятии",
              `Напоминаем о занятии с ${tutor ? userFullName(tutor) : "репетитором"} ${timeStr}.`
            );
          }
          if (tutor && pick(tutor, "notify24h", "notify_24h") !== false && pick(tutor, "email")) {
            void sendMail(
              pick(tutor, "email"),
              "StudyBuddy: напоминание о занятии",
              `Напоминаем о занятии с ${student ? userFullName(student) : "учеником"} ${timeStr}.`
            );
          }
          await updateRow(db.orm.public.Lessons, id, { reminded24h: true });
        } else if (diff <= 23 * 3600 * 1000) {
          await updateRow(db.orm.public.Lessons, id, { reminded24h: true });
        }
      }

      // 1 час: окно 0–1 ч
      const reminded1h = pick(l, "reminded1h", "reminded_1h");
      if (!reminded1h && diff <= 3600 * 1000) {
        if (student && pick(student, "notify1h", "notify_1h") !== false && pick(student, "email")) {
          void sendMail(
            pick(student, "email"),
            "StudyBuddy: занятие через 1 час",
            `Скоро занятие с ${tutor ? userFullName(tutor) : "репетитором"} (${timeStr}).`
          );
        }
        if (tutor && pick(tutor, "notify1h", "notify_1h") !== false && pick(tutor, "email")) {
          void sendMail(
            pick(tutor, "email"),
            "StudyBuddy: занятие через 1 час",
            `Скоро занятие с ${student ? userFullName(student) : "учеником"} (${timeStr}).`
          );
        }
        await updateRow(db.orm.public.Lessons, id, { reminded1h: true });
      }
    }
  } catch (e) {
    console.error("Reminder check error:", e);
  }
}

checkLessonReminders();
setInterval(checkLessonReminders, 60 * 1000);

app.listen(PORT, () => {
  console.log(`API готов: http://localhost:${PORT}`);
});