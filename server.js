import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import pg from "pg";
import { randomBytes, timingSafeEqual, createHmac } from "node:crypto";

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
  // The API uses no cookie-based authentication. Admin requests are protected
  // by a signed Bearer token, so reflect the requesting site's origin instead
  // of rejecting valid custom-domain aliases during browser preflight.
  origin: true,
  methods: ["GET", "POST", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204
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
const accessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Слишком много попыток. Попробуйте позже." }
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
function passwordMatches(value) {
  if (!ADMIN_PASSWORD) return false;
  const supplied = Buffer.from(String(value || ""));
  const expected = Buffer.from(ADMIN_PASSWORD);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
function databaseRequired(_req, res, next) {
  if (!pool) return res.status(503).json({ error: "Хранилище заявок ещё не подключено." });
  next();
}
function createAdminToken() {
  const payload = Buffer.from(JSON.stringify({ scope: "admin", exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })).toString("base64url");
  const signature = createHmac("sha256", ADMIN_PASSWORD).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}
function validAdminToken(token) {
  if (!ADMIN_PASSWORD || typeof token !== "string") return false;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return false;
  const expected = createHmac("sha256", ADMIN_PASSWORD).update(payload).digest();
  const supplied = Buffer.from(signature, "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.scope === "admin" && Number.isFinite(data.exp) && data.exp > Date.now();
  } catch { return false; }
}
function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: "Пароль администратора ещё не настроен." });
  const authorization = req.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!validAdminToken(token)) return res.status(401).json({ error: "Сессия истекла. Введите пароль администратора ещё раз." });
  next();
}
async function findOrder(code) {
  const { rows } = await pool.query(`
    SELECT code, service, customer_name, telegram, details, references_text, deadline,
           model_ready, model_formats, model_url, model_behavior, items,
           price_label, payment_label, status, created_at, updated_at
    FROM orders WHERE code = $1
  `, [code]);
  return rows[0] || null;
}

async function initializeDatabase() {
  if (!pool) return;
  await pool.query("SELECT 1");
}

app.get("/healthz", async (_req, res) => {
  let database = false;
  if (pool) {
    try { await pool.query("SELECT 1"); database = true; } catch { /* report database availability */ }
  }
  res.status(200).json({ status: "ok", database });
});

app.post("/api/admin/session", adminLimiter, (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: "Пароль администратора ещё не настроен." });
  if (!passwordMatches(req.body?.password)) return res.status(401).json({ error: "Неверный пароль администратора." });
  res.set("Cache-Control", "no-store");
  res.json({ token: createAdminToken(), expiresIn: 30 * 24 * 60 * 60 });
});

app.post("/api/orders", orderLimiter, databaseRequired, async (req, res) => {
  try {
    const body = req.body || {};
    const name = text(body.name, 80);
    const telegram = text(body.telegram, 64);
    const deadline = text(body.deadline, 160);
    if (name.length < 2) return res.status(400).json({ error: "Укажите имя." });
    if (!/^@[A-Za-z0-9_]{5,32}$/.test(telegram)) return res.status(400).json({ error: "Укажите корректный Telegram username." });

    const rawItems = Array.isArray(body.items) ? body.items : [{
      service: body.service,
      details: body.details,
      references: body.references,
      modelReady: body.modelReady,
      modelFormats: body.modelFormats,
      modelUrl: body.modelUrl,
      modelBehavior: body.modelBehavior
    }];
    if (!rawItems.length || rawItems.length > allowedServices.size) {
      return res.status(400).json({ error: "Выберите от одного до пяти направлений." });
    }
    const items = [];
    for (const raw of rawItems) {
      const service = text(raw?.service, 80);
      const details = text(raw?.details, 3000);
      if (!allowedServices.has(service)) return res.status(400).json({ error: "Выбрано недоступное направление." });
      if (details.length < 10) return res.status(400).json({ error: `Добавьте описание для направления «${service}» (не менее 10 символов).` });
      const is3d = service === "3D-модель на сайте";
      const formats = Array.isArray(raw?.modelFormats)
        ? raw.modelFormats.filter((format) => allowedFormats.has(format)).slice(0, 7)
        : [];
      items.push({
        service,
        details,
        references: text(raw?.references, 1000),
        ...(is3d ? {
          modelReady: text(raw?.modelReady, 100),
          modelFormats: formats,
          modelUrl: text(raw?.modelUrl, 1000),
          modelBehavior: text(raw?.modelBehavior, 2000)
        } : {})
      });
    }
    if (new Set(items.map((item) => item.service)).size !== items.length) {
      return res.status(400).json({ error: "Одно направление нельзя добавить дважды." });
    }

    const serviceSummary = items.map((item) => item.service).join(" · ");
    const detailsSummary = items.map((item) => `[${item.service}]\n${item.details}`).join("\n\n");
    const referencesSummary = items.filter((item) => item.references).map((item) => `${item.service}: ${item.references}`).join("\n");
    const first3d = items.find((item) => item.service === "3D-модель на сайте");
    const code = randomBytes(16).toString("base64url");
    const result = await pool.query(`
      INSERT INTO orders
      (code, service, customer_name, telegram, details, references_text, deadline,
       model_ready, model_formats, model_url, model_behavior, items)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12::jsonb)
      RETURNING code, created_at
    `, [
      code, serviceSummary, name, telegram, detailsSummary, referencesSummary, deadline,
      first3d?.modelReady || "",
      JSON.stringify(first3d?.modelFormats || []),
      first3d?.modelUrl || "",
      first3d?.modelBehavior || "",
      JSON.stringify(items)
    ]);
    const url = `https://kanworks.ru/order/${result.rows[0].code}`;
    return res.status(201).json({ code, url, createdAt: result.rows[0].created_at });
  } catch (error) {
    console.error("Create order failed:", error.message);
    return res.status(500).json({ error: "Не удалось сохранить заявку. Попробуйте позже." });
  }
});

app.post("/api/orders/:code/access", accessLimiter, databaseRequired, async (req, res) => {
  const code = text(req.params.code, 24);
  if (!/^[A-Za-z0-9_-]{20,24}$/.test(code)) return res.status(404).json({ error: "Заявка не найдена." });
  if (!passwordMatches(req.body?.password)) {
    return res.status(401).json({ error: "Неверный пароль. Проверьте ввод и попробуйте ещё раз." });
  }
  try {
    const order = await findOrder(code);
    if (!order) return res.status(404).json({ error: "Заявка не найдена." });
    res.set("Cache-Control", "no-store");
    res.json(order);
  } catch (error) {
    console.error("Read order failed:", error.message);
    res.status(500).json({ error: "Не удалось загрузить заявку." });
  }
});

// Direct API reads are also protected; the browser page uses the password-gated POST route above.
app.get("/api/orders/:code", adminLimiter, databaseRequired, requireAdmin, async (req, res) => {
  const code = text(req.params.code, 24);
  if (!/^[A-Za-z0-9_-]{20,24}$/.test(code)) return res.status(404).json({ error: "Заявка не найдена." });
  try {
    const order = await findOrder(code);
    if (!order) return res.status(404).json({ error: "Заявка не найдена." });
    res.set("Cache-Control", "no-store");
    res.json(order);
  } catch (error) {
    console.error("Read order failed:", error.message);
    res.status(500).json({ error: "Не удалось загрузить заявку." });
  }
});

app.get("/api/admin/orders", adminLimiter, databaseRequired, requireAdmin, async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT code, service, customer_name, telegram, details, references_text,
             deadline, model_ready, model_formats, model_url, model_behavior, items,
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
