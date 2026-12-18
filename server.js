import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import pg from "pg";
import { randomBytes, timingSafeEqual } from "node:crypto";

const { Pool } = pg;
const app = express();
const PORT = Number(process.env.PORT || 10000);
const DATABASE_URL = process.env.DATABASE_URL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SITE_ORIGINS = new Set([
  "https://kanworks.ru",
  "https://www.kanworks.ru",
  "https://kanworks.onrender.com",
  "http://localhost:3000",
  "http://127.0.0.1:5500"
]);
const pool = DATABASE_URL ? new Pool({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
}) : null;

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({
  origin(origin, callback) {
    if (!origin || SITE_ORIGINS.has(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  },
  methods: ["GET", "POST", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "x-admin-password"]
}));
app.use(express.json({ limit: "32kb" }));

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Слишком много заявок. Попробуйте позже." }
});
const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

const allowedServices = new Set([
  "Сайты",
  "Веб-приложения",
  "Telegram-боты",
  "Доработка проектов",
  "3D-модель на сайте"
]);
const allowedFormats = new Set(["GLB", "glTF", "FBX", "OBJ", "STL", "PLY", "3MF"]);
const allowedStatuses = new Set(["Новая", "В работе", "Ожидает ответа", "Завершена", "Отменена"]);

function text(value, max = 3000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function databaseRequired(_req, res, next) {
  if (!pool) return res.status(503).json({ error: "Хранилище заявок ещё не подключено." });
  next();
}
function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: "Пароль администратора ещё не настроен." });
  const supplied = Buffer.from(String(req.get("x-admin-password") || ""));
  const expected = Buffer.from(ADMIN_PASSWORD);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return res.status(401).json({ error: "Неверный пароль администратора." });
  }
  next();
}

async function initializeDatabase() {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id BIGSERIAL PRIMARY KEY,
      code VARCHAR(24) UNIQUE NOT NULL,
      service VARCHAR(80) NOT NULL,
      customer_name VARCHAR(80) NOT NULL,
      telegram VARCHAR(64) NOT NULL,
      details TEXT NOT NULL,
      references_text TEXT NOT NULL DEFAULT '',
      deadline VARCHAR(160) NOT NULL DEFAULT '',
      model_ready VARCHAR(100) NOT NULL DEFAULT '',
      model_formats JSONB NOT NULL DEFAULT '[]'::jsonb,
      model_url TEXT NOT NULL DEFAULT '',
      model_behavior TEXT NOT NULL DEFAULT '',
      price_label VARCHAR(160) NOT NULL DEFAULT 'Стоимость определяется после оценки',
      payment_label VARCHAR(80) NOT NULL DEFAULT 'Оплата переводом',
      status VARCHAR(40) NOT NULL DEFAULT 'Новая',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
  `);
}

app.get("/healthz", async (_req, res) => {
  let database = false;
  if (pool) {
    try { await pool.query("SELECT 1"); database = true; } catch { /* health endpoint reports DB state */ }
  }
  res.status(200).json({ status: "ok", database });
});

app.post("/api/orders", orderLimiter, databaseRequired, async (req, res) => {
  try {
    const body = req.body || {};
    const service = text(body.service, 80);
    const name = text(body.name, 80);
    const telegram = text(body.telegram, 64);
    const details = text(body.details, 3000);
    if (!allowedServices.has(service)) return res.status(400).json({ error: "Выберите доступное направление." });
    if (name.length < 2) return res.status(400).json({ error: "Укажите имя." });
    if (!/^@[A-Za-z0-9_]{5,32}$/.test(telegram)) return res.status(400).json({ error: "Укажите корректный Telegram username." });
    if (details.length < 10) return res.status(400).json({ error: "Добавьте описание проекта (не менее 10 символов)." });
    const formats = Array.isArray(body.modelFormats)
      ? body.modelFormats.filter((format) => allowedFormats.has(format)).slice(0, 7)
      : [];
    const is3d = service === "3D-модель на сайте";
    const code = randomBytes(9).toString("base64url");
    const result = await pool.query(`
      INSERT INTO orders
      (code, service, customer_name, telegram, details, references_text, deadline,
       model_ready, model_formats, model_url, model_behavior)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
      RETURNING code, created_at
    `, [
      code, service, name, telegram, details,
      text(body.references, 1000), text(body.deadline, 160),
      is3d ? text(body.modelReady, 100) : "",
      JSON.stringify(is3d ? formats : []),
      is3d ? text(body.modelUrl, 1000) : "",
      is3d ? text(body.modelBehavior, 2000) : ""
    ]);
    const url = `https://kanworks.ru/order/${result.rows[0].code}`;
    return res.status(201).json({ code, url, createdAt: result.rows[0].created_at });
  } catch (error) {
    console.error("Create order failed:", error.message);
    return res.status(500).json({ error: "Не удалось сохранить заявку. Попробуйте позже." });
  }
});

app.get("/api/orders/:code", databaseRequired, async (req, res) => {
  const code = text(req.params.code, 24);
  if (!/^[A-Za-z0-9_-]{10,24}$/.test(code)) return res.status(404).json({ error: "Заявка не найдена." });
  try {
    const { rows } = await pool.query(`
      SELECT code, service, customer_name, telegram, details, references_text,
             deadline, model_ready, model_formats, model_url, model_behavior,
             price_label, payment_label, status, created_at, updated_at
      FROM orders WHERE code = $1
    `, [code]);
    if (!rows[0]) return res.status(404).json({ error: "Заявка не найдена." });
    res.json(rows[0]);
  } catch (error) {
    console.error("Read order failed:", error.message);
    res.status(500).json({ error: "Не удалось загрузить заявку." });
  }
});

app.get("/api/admin/orders", adminLimiter, databaseRequired, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT code, service, customer_name, telegram, details, references_text,
             deadline, model_ready, model_formats, model_url, model_behavior,
             price_label, payment_label, status, created_at, updated_at
      FROM orders ORDER BY created_at DESC LIMIT 300
    `);
    res.json(rows);
  } catch (error) {
    console.error("Admin list failed:", error.message);
    res.status(500).json({ error: "Не удалось загрузить список заявок." });
  }
});

app.patch("/api/admin/orders/:code", adminLimiter, databaseRequired, requireAdmin, async (req, res) => {
  const code = text(req.params.code, 24);
  const status = text(req.body?.status, 40);
  const price = text(req.body?.priceLabel, 160);
  if (!allowedStatuses.has(status)) return res.status(400).json({ error: "Недопустимый статус." });
  try {
    const { rows } = await pool.query(`
      UPDATE orders SET status = $2,
        price_label = CASE WHEN $3 = '' THEN price_label ELSE $3 END,
        updated_at = NOW()
      WHERE code = $1 RETURNING code, status, price_label, updated_at
    `, [code, status, price]);
    if (!rows[0]) return res.status(404).json({ error: "Заявка не найдена." });
    res.json(rows[0]);
  } catch (error) {
    console.error("Admin update failed:", error.message);
    res.status(500).json({ error: "Не удалось обновить заявку." });
  }
});

app.use((error, _req, res, _next) => {
  if (error?.message?.includes("CORS")) return res.status(403).json({ error: "Запрос отклонён." });
  console.error("API error:", error.message);
  res.status(400).json({ error: "Некорректный запрос." });
});

initializeDatabase().then(() => {
  app.listen(PORT, "0.0.0.0", () => console.log(`KANWORKS API listening on ${PORT}`));
}).catch((error) => {
  console.error("Database initialization failed:", error.message);
  process.exit(1);
});
