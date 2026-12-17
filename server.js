const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");

const express = require("express");
const helmet = require("helmet");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");

const app = express();
const port = Number(process.env.PORT || 3000);
const databaseUrl = process.env.DATABASE_URL;
const sessionSecret = process.env.SESSION_SECRET;
const adminSetupKey = process.env.ADMIN_SETUP_KEY;

if (!databaseUrl) throw new Error("DATABASE_URL is required.");
if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 characters.");
}

const pool = new Pool({
  connectionString: databaseUrl,
  // Render's internal database connection is used by default.
  // Set DATABASE_SSL=true only if your database connection requires TLS.
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000
});

const root = __dirname;
const publicBaseUrl = (process.env.PUBLIC_BASE_URL || "https://kanworks.ru").replace(/\/$/, "");
const telegramUsername = (process.env.TELEGRAM_USERNAME || "KANEKANKAN").replace(/^@/, "");

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(express.json({ limit: "32kb" }));

app.use(session({
  store: new PgSession({
    pool,
    tableName: "admin_sessions",
    createTableIfMissing: true
  }),
  name: "kanworks_admin",
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 8 * 60 * 60 * 1000
  }
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Слишком много попыток. Попробуйте позже." }
});

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Слишком много заявок. Попробуйте позже." }
});

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function requireAdmin(req, res, next) {
  if (!req.session.adminId) {
    return res.status(401).json({ error: "Требуется авторизация администратора." });
  }
  next();
}

function isUuid(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function safeOrder(row) {
  return {
    id: row.id,
    code: row.public_code,
    service: row.service_name,
    priceRub: row.price_rub,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

app.get("/api/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
}));

app.get("/api/admin/setup-status", asyncRoute(async (_req, res) => {
  const result = await pool.query("SELECT EXISTS (SELECT 1 FROM admins) AS configured");
  res.json({ setupRequired: !result.rows[0].configured });
}));

app.post("/api/admin/setup", authLimiter, asyncRoute(async (req, res) => {
  const providedSetupKey = req.get("x-admin-setup-key");
  if (!adminSetupKey || typeof providedSetupKey !== "string" ||
      providedSetupKey.length !== adminSetupKey.length ||
      !crypto.timingSafeEqual(Buffer.from(providedSetupKey), Buffer.from(adminSetupKey))) {
    return res.status(403).json({ error: "Первоначальная настройка недоступна без ключа владельца." });
  }

  const password = req.body?.password;
  if (typeof password !== "string" || password.length < 12 || password.length > 200) {
    return res.status(400).json({ error: "Пароль должен содержать от 12 до 200 символов." });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(71420931)");
    const existing = await client.query("SELECT id FROM admins LIMIT 1");

    if (existing.rowCount > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Первоначальная настройка уже выполнена." });
    }

    const created = await client.query(
      "INSERT INTO admins (username, password_hash) VALUES ($1, $2) RETURNING id, username",
      ["admin", passwordHash]
    );
    await client.query("COMMIT");

    req.session.regenerate((error) => {
      if (error) return res.status(500).json({ error: "Не удалось создать сессию." });
      req.session.adminId = created.rows[0].id;
      req.session.username = created.rows[0].username;
      req.session.save((saveError) => {
        if (saveError) return res.status(500).json({ error: "Не удалось сохранить сессию." });
        res.status(201).json({ authenticated: true, username: "admin" });
      });
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}));

app.post("/api/admin/login", authLimiter, asyncRoute(async (req, res) => {
  const password = req.body?.password;
  if (typeof password !== "string" || password.length > 200) {
    return res.status(400).json({ error: "Укажите пароль." });
  }

  const result = await pool.query(
    "SELECT id, username, password_hash FROM admins WHERE username = $1 LIMIT 1",
    ["admin"]
  );
  const admin = result.rows[0];
  const valid = admin ? await bcrypt.compare(password, admin.password_hash) : false;

  if (!valid) return res.status(401).json({ error: "Неверный пароль." });

  req.session.regenerate((error) => {
    if (error) return res.status(500).json({ error: "Не удалось создать сессию." });
    req.session.adminId = admin.id;
    req.session.username = admin.username;
    req.session.save((saveError) => {
      if (saveError) return res.status(500).json({ error: "Не удалось сохранить сессию." });
      res.json({ authenticated: true, username: admin.username });
    });
  });
}));

app.get("/api/admin/me", requireAdmin, (req, res) => {
  res.json({ authenticated: true, username: req.session.username || "admin" });
});

app.post("/api/admin/logout", requireAdmin, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("kanworks_admin", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax"
    });
    res.status(204).end();
  });
});

app.get("/api/services", asyncRoute(async (_req, res) => {
  const result = await pool.query(
    "SELECT id, slug, name, description, price_rub AS price FROM services WHERE is_active = TRUE AND price_rub IS NOT NULL ORDER BY sort_order, name"
  );
  res.json({ services: result.rows });
}));

app.get("/api/admin/services", requireAdmin, asyncRoute(async (_req, res) => {
  const result = await pool.query(
    "SELECT id, slug, name, description, price_rub, is_active, sort_order, created_at, updated_at FROM services ORDER BY sort_order, name"
  );
  res.json({ services: result.rows });
}));

app.post("/api/admin/services", requireAdmin, asyncRoute(async (req, res) => {
  const { slug, name, description = "", priceRub, isActive = true, sortOrder = 0 } = req.body || {};

  if (typeof slug !== "string" || !/^[a-z0-9-]{2,60}$/.test(slug)) {
    return res.status(400).json({ error: "Некорректный идентификатор услуги." });
  }
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) {
    return res.status(400).json({ error: "Укажите название услуги (до 120 символов)." });
  }
  if (typeof description !== "string" || description.length > 1000) {
    return res.status(400).json({ error: "Описание услуги слишком длинное." });
  }
  if (priceRub !== null && (!Number.isSafeInteger(priceRub) || priceRub < 0)) {
    return res.status(400).json({ error: "Цена должна быть целым числом в рублях или null." });
  }
  if (typeof isActive !== "boolean") {
    return res.status(400).json({ error: "isActive должен быть логическим значением." });
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
    return res.status(400).json({ error: "sortOrder должен быть целым числом от 0 до 10000." });
  }

  const result = await pool.query(
    `INSERT INTO services (slug, name, description, price_rub, is_active, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (slug) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       price_rub = EXCLUDED.price_rub,
       is_active = EXCLUDED.is_active,
       sort_order = EXCLUDED.sort_order,
       updated_at = NOW()
     RETURNING id, slug, name, description, price_rub, is_active, sort_order`,
    [slug, name.trim(), description.trim(), priceRub, isActive, sortOrder]
  );

  res.status(200).json({ service: result.rows[0] });
}));

app.post("/api/orders", orderLimiter, asyncRoute(async (req, res) => {
  const { serviceId, description } = req.body || {};

  if (!isUuid(serviceId)) {
    return res.status(400).json({ error: "Выберите доступную услугу." });
  }
  if (typeof description !== "string" || !description.trim() || description.trim().length > 5000) {
    return res.status(400).json({ error: "Опишите задачу (до 5000 символов)." });
  }

  const serviceResult = await pool.query(
    "SELECT id, name, price_rub FROM services WHERE id = $1 AND is_active = TRUE AND price_rub IS NOT NULL",
    [serviceId]
  );
  const service = serviceResult.rows[0];
  if (!service) return res.status(400).json({ error: "Эта услуга пока недоступна для заказа." });

  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const publicCode = crypto.randomBytes(12).toString("hex").toUpperCase();

  await pool.query(
    `INSERT INTO orders (service_id, service_name, price_rub, description, token_hash, public_code)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [service.id, service.name, service.price_rub, description.trim(), tokenHash, publicCode]
  );

  const orderUrl = `${publicBaseUrl}/order/${token}`;
  const message = `Привет! Хочу оформить заказ на KANWORKS.\n\n${orderUrl}`;
  const telegramUrl = `https://t.me/${telegramUsername}?text=${encodeURIComponent(message)}`;

  res.status(201).json({
    orderUrl,
    telegramUrl,
    message,
    code: publicCode
  });
}));

app.get("/api/orders/:token", requireAdmin, asyncRoute(async (req, res) => {
  const token = req.params.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
    return res.status(404).json({ error: "Заказ не найден." });
  }

  const result = await pool.query(
    `SELECT id, public_code, service_name, price_rub, description, status, created_at, updated_at
     FROM orders WHERE token_hash = $1 LIMIT 1`,
    [hashToken(token)]
  );

  if (!result.rows[0]) return res.status(404).json({ error: "Заказ не найден." });
  res.json({ order: safeOrder(result.rows[0]) });
}));

app.get("/api/admin/orders", requireAdmin, asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
  const result = await pool.query(
    `SELECT id, public_code, service_name, price_rub, description, status, created_at, updated_at
     FROM orders ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  res.json({ orders: result.rows.map(safeOrder) });
}));

app.patch("/api/admin/orders/:id/status", requireAdmin, asyncRoute(async (req, res) => {
  if (!/^[0-9]+$/.test(req.params.id)) return res.status(400).json({ error: "Некорректный номер заказа." });
  const allowedStatuses = new Set(["new", "in_progress", "waiting_payment", "completed", "cancelled"]);
  const status = req.body?.status;
  if (!allowedStatuses.has(status)) {
    return res.status(400).json({ error: "Недопустимый статус заказа." });
  }

  const result = await pool.query(
    `UPDATE orders SET status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, public_code, service_name, price_rub, description, status, created_at, updated_at`,
    [status, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: "Заказ не найден." });
  res.json({ order: safeOrder(result.rows[0]) });
}));

// Keep the existing static site files and visual design unchanged.
app.get(["/", "/index.html", "/order/:token"], (_req, res) => {
  res.sendFile(path.join(root, "index.html"));
});
app.get("/style.css", (_req, res) => res.sendFile(path.join(root, "style.css")));
app.get("/script.js", (_req, res) => res.sendFile(path.join(root, "script.js")));
app.get("/favicon.svg", (_req, res) => res.sendFile(path.join(root, "favicon.svg")));

app.use("/api", (_req, res) => res.status(404).json({ error: "API endpoint not found." }));
app.use((_req, res) => res.status(404).send("Not found"));

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  res.status(500).json({ error: "Внутренняя ошибка сервера." });
});

async function start() {
  const schema = await fs.readFile(path.join(root, "db", "schema.sql"), "utf8");
  await pool.query(schema);
  await pool.query("SELECT 1");
  app.listen(port, "0.0.0.0", () => {
    console.log(`KANWORKS server listening on port ${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start KANWORKS:", error);
  process.exit(1);
});

process.on("SIGTERM", async () => {
  await pool.end();
  process.exit(0);
});
