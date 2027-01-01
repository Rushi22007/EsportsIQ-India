const crypto = require("node:crypto");
const path = require("node:path");
const express = require("express");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const helmet = require("helmet");
const { z } = require("zod");

const config = require("./config");
const { getDb, withTransaction, seedDatabase } = require("./db/database");
const cache = require("./cache/redis");
const jobQueue = require("./queue/jobQueue");
const CircuitBreaker = require("./resilience/circuitBreaker");
const {
  hashPassword,
  verifyPassword,
  hashToken,
  signAccessToken,
  issueRefreshToken,
  getUserRoles,
  authenticate,
  optionalAuth,
} = require("./security/auth");
const { requireRoles, requireOwnerOrRoles } = require("./security/rbac");
const { createRateLimiter } = require("./middleware/rateLimit");
const { idempotencyGuard } = require("./middleware/idempotency");
const { requestTimeout } = require("./middleware/timeout");
const {
  SPECIALIST_AGENTS,
  CONTROLLED_TOOLS,
  CHEMISTRY_WEIGHTS,
  tools: coachTools,
  runCoachOrchestrator,
  runWhatIfSimulation,
} = require("./ai/coachOrchestrator");

const app = express();
app.set("trust proxy", 1);

// Circuit breaker wrapping external AI Coach / 21st / telemetry APIs
const aiCoachBreaker = new CircuitBreaker("ai-coach-llm", {
  failureThreshold: config.CIRCUIT_BREAKER_THRESHOLD,
  resetTimeoutMs: config.CIRCUIT_BREAKER_RESET_MS,
});

// Register background workers for heavy jobs (match screenshot OCR / telemetry parsing)
jobQueue.register("match_ingestion", async (payload) => {
  // Simulate structured telemetry extraction (non-blocking for API thread)
  await new Promise((r) => setTimeout(r, 450));
  const kills = Number(payload.kills ?? Math.floor(Math.random() * 14) + 3);
  const damage = Number(payload.damage ?? kills * 185 + 240);
  const placement = Number(payload.placement ?? Math.floor(Math.random() * 5) + 1);
  const submissionId = crypto.randomUUID();
  const db = getDb();

  withTransaction((tx) => {
    tx.prepare(
      `INSERT INTO match_submissions (id, match_id, submitted_by, source, raw_json, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`
    ).run(
      submissionId,
      payload.matchId || "match-uc-7",
      payload.submittedBy || "usr-player-1",
      payload.source || "screenshot",
      JSON.stringify({ kills, damage, placement, map: payload.map || "Erangel", note: payload.note || "" })
    );

    tx.prepare(
      `INSERT INTO audit_logs (id, actor_id, action, entity, entity_id, details_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      payload.submittedBy || null,
      "MATCH_INGESTED_ASYNC",
      "match_submission",
      submissionId,
      JSON.stringify({ source: payload.source || "screenshot", kills, placement })
    );
  });

  await cache.invalidatePrefix("leaderboard:");
  return {
    submissionId,
    status: "pending",
    extractedStats: { kills, damage, placement, map: payload.map || "Erangel" },
    processedAt: new Date().toISOString(),
  };
});

// Security headers (CSP allows local vendor scripts, WebGL/Vanta, Google Fonts)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        workerSrc: ["'self'", "blob:"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
      return cb(new Error("CORS origin denied"));
    },
    credentials: true,
  })
);

app.use(
  compression({
    filter: (req, res) => {
      if (req.path.endsWith("/stream")) return false;
      return compression.filter(req, res);
    },
  })
);
app.use(express.json({ limit: "256kb" }));
app.use(cookieParser());
app.use((req, res, next) => {
  res.setHeader("X-Instance-Id", config.INSTANCE_ID);
  next();
});
app.use("/api", (req, res, next) => {
  if (req.path.endsWith("/stream")) return next();
  return requestTimeout(config.API_TIMEOUT_MS)(req, res, next);
});
app.use("/api", createRateLimiter({ prefix: "rl:api" }));

// Helper: write audit log safely
function logAudit(actorId, action, entity, entityId, details = {}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, action, entity, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), actorId || null, action, entity, entityId, JSON.stringify(details));
}

// Helper: escape LIKE wildcards so parameterized search is 100% injection-safe
function escapeLike(str) {
  return str.replace(/[%_\\]/g, "\\$&");
}

// Helper: fetch external AI Coach API using server-side secret ONLY + AbortSignal timeout
async function fetchExternalCoachInsights(player) {
  if (!config.AI_COACH_API_KEY || !config.AI_COACH_API_URL) {
    // Deterministic tactical advice when no external key is configured
    return {
      source: "esportsiq-local-engine",
      headline: "Rotation Advice",
      recommendation:
        player.map_specialty === "Erangel"
          ? `Maintain Phase 3 northern edge rotations on Erangel to improve late-game positioning by +24%. Focus on drop-zone entry speed.`
          : `Prioritize high-ground vehicle compounds before Zone 4 shrink on ${player.map_specialty}. Raise finish conversion above ${(player.finish_contrib + 3.1).toFixed(1)}%.`,
      confidence: 0.91,
      serverKeyUsed: false,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(config.API_TIMEOUT_MS, 4000));
  try {
    const resp = await fetch(config.AI_COACH_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.AI_COACH_API_KEY}`,
      },
      body: JSON.stringify({ ign: player.ign, kd: player.kd_ratio, map: player.map_specialty }),
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`Upstream AI Coach HTTP ${resp.status}`);
    const data = await resp.json();
    return { source: "external-llm", ...data, serverKeyUsed: true };
  } finally {
    clearTimeout(timer);
  }
}

const passwordPolicyRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

// Validation schemas (Zod)
const registerSchema = z.object({
  email: z.string().email().max(180).transform((v) => v.toLowerCase().trim()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(
      passwordPolicyRegex,
      "Password must include at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 symbol"
    ),
  display_name: z.string().min(2).max(40).trim(),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict(); // Rejects any client-supplied `role` field!

const loginSchema = z.object({
  email: z.string().email().transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1).max(128),
});

const enquirySchema = z.object({
  ign: z.string().min(2).max(40).trim(),
  email: z.string().email().max(180).transform((v) => v.toLowerCase().trim()),
  type: z.enum(["claim", "demo", "partnership"]).default("claim"),
});

const ingestSchema = z.object({
  matchId: z.string().min(1).max(64).default("match-uc-7"),
  source: z.enum(["screenshot", "telemetry"]).default("screenshot"),
  map: z.enum(["Erangel", "Miramar", "Sanhok", "Vikendi"]).default("Erangel"),
  kills: z.coerce.number().int().min(0).max(40).optional(),
  damage: z.coerce.number().int().min(0).max(8000).optional(),
  placement: z.coerce.number().int().min(1).max(25).optional(),
  note: z.string().max(240).optional(),
});

const verifyMatchSchema = z.object({
  status: z.enum(["approved", "rejected", "disputed"]),
  reason: z.string().max(240).optional(),
});

// ================================
// Health & System Observability
// ================================
app.get("/api/v1/health", (_req, res) => {
  res.json({
    status: "ok",
    instanceId: config.INSTANCE_ID,
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/v1/system/status", (_req, res) => {
  res.json({
    ...config.getPublicStatus(),
    cache: cache.getStatus(),
    queue: jobQueue.getStatus(),
    circuitBreakers: {
      aiCoach: aiCoachBreaker.getStatus(),
    },
    resilience: {
      apiTimeoutMs: config.API_TIMEOUT_MS,
      rateLimitMax: config.RATE_LIMIT_MAX_REQUESTS,
      authRateLimitMax: config.AUTH_RATE_LIMIT_MAX,
      backupRetentionDays: config.BACKUP_RETENTION_DAYS,
      passwordHashAlgorithm: "argon2id",
      sqlSafety: "parameterized-prepared-statements",
      transactions: "BEGIN IMMEDIATE / automatic ROLLBACK on error",
    },
  });
});

// ================================
// Auth Routes (Argon2id + Rotating HttpOnly Refresh Cookies)
// ================================
const authLimiter = createRateLimiter({
  prefix: "rl:auth",
  max: config.AUTH_RATE_LIMIT_MAX,
  windowMs: 60_000,
});

function setRefreshCookie(res, rawToken) {
  res.cookie("refresh_token", rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProd,
    maxAge: config.REFRESH_TOKEN_TTL_DAYS * 86400_000,
    path: "/api/v1/auth",
  });
}

app.post("/api/v1/auth/register", authLimiter, idempotencyGuard(), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Invalid registration payload (note: role cannot be set by client)",
      },
    });
  }

  const { email, password, display_name, date_of_birth } = parsed.data;
  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return res.status(409).json({
      error: { code: "EMAIL_EXISTS", message: "An account with this email already exists" },
    });
  }

  const passwordHash = await hashPassword(password);
  const userId = crypto.randomUUID();
  const playerId = crypto.randomUUID();

  try {
    withTransaction((tx) => {
      tx.prepare(
        "INSERT INTO users (id, email, password_hash, display_name, date_of_birth) VALUES (?, ?, ?, ?, ?)"
      ).run(userId, email, passwordHash, display_name, date_of_birth || null);

      const roleRow = tx.prepare("SELECT id FROM roles WHERE name = ?").get("player");
      if (roleRow) {
        tx.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)").run(userId, roleRow.id);
      }

      // Create default player profile atomically
      const safeIgn = `${display_name.replace(/[^a-zA-Z0-9_]/g, "_")}_${userId.slice(0, 4)}`;
      tx.prepare(
        `INSERT INTO players (id, user_id, ign, display_name, team_name, tier, role_label, map_specialty, points)
         VALUES (?, ?, ?, ?, 'Free Agent', 'Underdog', 'Assaulter', 'Erangel', 1500)`
      ).run(playerId, userId, safeIgn, display_name);
    });
  } catch (err) {
    return res.status(500).json({
      error: { code: "REGISTRATION_FAILED", message: "Could not register account; transaction rolled back" },
    });
  }

  await cache.invalidatePrefix("leaderboard:");
  const roles = ["player"];
  const accessToken = signAccessToken({ id: userId, email, display_name }, roles);
  const { rawToken } = issueRefreshToken(userId);
  setRefreshCookie(res, rawToken);

  return res.status(201).json({
    id: userId,
    email,
    display_name,
    roles,
    accessToken,
  });
});

app.post("/api/v1/auth/login", authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: "Enter a valid email and password" },
    });
  }

  const { email, password } = parsed.data;
  const db = getDb();
  const user = db
    .prepare("SELECT id, email, password_hash, display_name, is_active FROM users WHERE email = ?")
    .get(email);

  // Always return same generic error for wrong email or wrong password
  if (!user || !user.is_active) {
    return res.status(401).json({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
    });
  }

  const valid = await verifyPassword(user.password_hash, password);
  if (!valid) {
    return res.status(401).json({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" },
    });
  }

  const roles = getUserRoles(user.id);
  const accessToken = signAccessToken(user, roles);
  const { rawToken } = issueRefreshToken(user.id);
  setRefreshCookie(res, rawToken);

  return res.json({
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    roles,
    accessToken,
  });
});

app.post("/api/v1/auth/refresh", authLimiter, (req, res) => {
  const rawToken = req.cookies?.refresh_token;
  if (!rawToken) {
    return res.status(401).json({
      error: { code: "NO_REFRESH_TOKEN", message: "Refresh cookie missing" },
    });
  }
  const db = getDb();
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare("SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ?")
    .get(tokenHash);

  if (!row || row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) {
    return res.status(401).json({
      error: { code: "REFRESH_INVALID", message: "Refresh token invalid or expired" },
    });
  }

  const user = db
    .prepare("SELECT id, email, display_name, is_active FROM users WHERE id = ?")
    .get(row.user_id);
  if (!user || !user.is_active) {
    return res.status(401).json({
      error: { code: "USER_INACTIVE", message: "User account unavailable" },
    });
  }

  // Rotate refresh token atomically
  const { rawToken: nextRefresh } = withTransaction((tx) => {
    tx.prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE id = ?").run(row.id);
    return issueRefreshToken(user.id);
  });

  const roles = getUserRoles(user.id);
  const accessToken = signAccessToken(user, roles);
  setRefreshCookie(res, nextRefresh);

  return res.json({ accessToken, roles, email: user.email, display_name: user.display_name });
});

app.post("/api/v1/auth/logout", (req, res) => {
  const rawToken = req.cookies?.refresh_token;
  if (rawToken) {
    const db = getDb();
    db.prepare("UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE token_hash = ?").run(
      hashToken(rawToken)
    );
  }
  res.clearCookie("refresh_token", { path: "/api/v1/auth" });
  return res.status(204).end();
});

app.get("/api/v1/auth/me", authenticate, (req, res) => {
  res.json({ user: req.user });
});

// ================================
// Cached, Searchable & Paginated Leaderboards (SQL-Injection Safe)
// ================================
app.get("/api/v1/leaderboards/:game", optionalAuth, async (req, res) => {
  const game = String(req.params.game || "bgmi").toLowerCase().slice(0, 20);
  const q = String(req.query.q || "").trim().slice(0, 64);
  const tier = String(req.query.tier || "").trim().slice(0, 24);
  const mapFilter = String(req.query.map || "").trim().slice(0, 24);
  const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
  const pageSize = Math.min(20, Math.max(1, Number.parseInt(String(req.query.page_size || "6"), 10) || 6));

  // Optional simulated latency flag so users can observe skeleton loaders
  if (!config.isProd && req.query.demo_delay === "1") {
    await new Promise((r) => setTimeout(r, 420));
  }

  const cacheKey = `leaderboard:${game}:q=${q.toLowerCase()}:t=${tier}:m=${mapFilter}:p=${page}:s=${pageSize}`;
  const { data, cacheStatus } = await cache.getOrSet(cacheKey, config.CACHE_DEFAULT_TTL_SEC, async () => {
    const db = getDb();
    const whereClauses = ["visibility = 'public'", "game_code = ?"];
    const params = [game];

    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      whereClauses.push("(ign LIKE ? ESCAPE '\\' OR team_name LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\' OR region LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern, pattern, pattern);
    }
    if (tier && tier !== "All") {
      whereClauses.push("tier = ?");
      params.push(tier);
    }
    if (mapFilter && mapFilter !== "All") {
      whereClauses.push("map_specialty = ?");
      params.push(mapFilter);
    }

    const whereSql = whereClauses.join(" AND ");
    const total = db.prepare(`SELECT COUNT(*) AS count FROM players WHERE ${whereSql}`).get(...params).count;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const offset = (page - 1) * pageSize;

    const items = db
      .prepare(
        `SELECT id, ign, display_name, team_name, tier, role_label, map_specialty,
                kd_ratio, finish_contrib, survival_rating, points, region, avatar_url
         FROM players
         WHERE ${whereSql}
         ORDER BY points DESC, kd_ratio DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset)
      .map((row, idx) => ({
        rank: offset + idx + 1,
        ...row,
      }));

    return {
      game,
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      generatedAt: new Date().toISOString(),
    };
  });

  // Overlay authenticated user's personal bookmarks without polluting shared Redis cache
  let bookmarkedIds = new Set();
  if (req.user) {
    const db = getDb();
    const rows = db.prepare("SELECT player_id FROM player_bookmarks WHERE user_id = ?").all(req.user.id);
    bookmarkedIds = new Set(rows.map((r) => r.player_id));
  }

  res.setHeader("X-Cache", cacheStatus);
  res.setHeader("X-Cache-Backend", cache.mode);
  return res.json({
    ...data,
    cacheStatus,
    cacheBackend: cache.mode,
    items: data.items.map((item) => ({
      ...item,
      bookmarked: bookmarkedIds.has(item.id),
    })),
  });
});

// Live Scrim Feed (Redis-cached)
app.get("/api/v1/scrims/live", async (_req, res) => {
  const { data, cacheStatus } = await cache.getOrSet("scrims:live", 30, async () => {
    const db = getDb();
    const submissions = db
      .prepare(
        `SELECT id, match_id, source, raw_json, status, created_at
         FROM match_submissions
         ORDER BY created_at DESC LIMIT 5`
      )
      .all()
      .map((s) => ({
        id: s.id,
        matchId: s.match_id,
        source: s.source,
        status: s.status,
        stats: JSON.parse(s.raw_json || "{}"),
        createdAt: s.created_at,
      }));

    return {
      tournament: "Underdog Cup Season 4",
      items: [
        { id: "live-1", label: "Match #7 · Erangel — Team Elite (14 kills) leading" },
        { id: "live-2", label: "IND_Slayer · Clutch 1v3 vs Soul Reapers (+48 rating)" },
        ...submissions.map((s) => ({
          id: s.id,
          label: `Ingested (${s.status}): ${s.stats.map || "Erangel"} — ${s.stats.kills ?? 0} kills`,
        })),
      ],
    };
  });

  res.setHeader("X-Cache", cacheStatus);
  return res.json({ ...data, cacheStatus });
});

// Optimistic UI Bookmark Toggle (with idempotency & auth check)
app.post("/api/v1/players/:id/bookmark", authenticate, idempotencyGuard(), (req, res) => {
  const playerId = String(req.params.id);
  const db = getDb();
  const player = db.prepare("SELECT id FROM players WHERE id = ?").get(playerId);
  if (!player) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Player not found" } });
  }

  const existing = db
    .prepare("SELECT 1 FROM player_bookmarks WHERE user_id = ? AND player_id = ?")
    .get(req.user.id, playerId);

  let bookmarked;
  if (existing) {
    db.prepare("DELETE FROM player_bookmarks WHERE user_id = ? AND player_id = ?").run(req.user.id, playerId);
    bookmarked = false;
  } else {
    db.prepare("INSERT INTO player_bookmarks (user_id, player_id) VALUES (?, ?)").run(req.user.id, playerId);
    bookmarked = true;
  }

  return res.json({ playerId, bookmarked });
});

// ================================
// Partnership / Profile Claim / Demo Enquiries (Idempotent + Rate Limited)
// ================================
app.post("/api/v1/partnership-enquiries", createRateLimiter({ prefix: "rl:enquiry", max: 15 }), idempotencyGuard(), (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid enquiry" },
    });
  }
  const { ign, email, type } = parsed.data;
  const id = crypto.randomUUID();
  const db = getDb();
  db.prepare(
    "INSERT INTO partnership_enquiries (id, ign, email, type) VALUES (?, ?, ?, ?)"
  ).run(id, ign, email, type);

  logAudit(null, "ENQUIRY_CREATED", "partnership_enquiry", id, { type, ign });
  return res.status(201).json({ id, ign, email, type, status: "received" });
});

// ================================
// Async Queue: Heavy Match Screenshot / Telemetry Ingestion
// ================================
app.post(
  "/api/v1/matches/ingest",
  authenticate,
  requireRoles("player", "manager", "coach", "organiser", "admin"),
  idempotencyGuard(),
  async (req, res) => {
    const parsed = ingestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid match payload" },
      });
    }
    const job = await jobQueue.enqueue("match_ingestion", {
      ...parsed.data,
      submittedBy: req.user.id,
    });
    return res.status(202).json({
      jobId: job.id,
      status: job.status,
      pollUrl: `/api/v1/jobs/${job.id}`,
    });
  }
);

app.get("/api/v1/jobs/:id", authenticate, async (req, res) => {
  const job = await jobQueue.getJob(String(req.params.id));
  if (!job) {
    return res.status(404).json({ error: { code: "JOB_NOT_FOUND", message: "Job not found" } });
  }
  return res.json(job);
});

// ================================
// RBAC + Circuit Breaker: AI Coach Insights
// ================================
app.get(
  "/api/v1/coach/insights/:playerId",
  authenticate,
  requireOwnerOrRoles(
    (req) => {
      const row = getDb().prepare("SELECT user_id FROM players WHERE id = ?").get(String(req.params.playerId));
      return row?.user_id || null;
    },
    "coach",
    "admin"
  ),
  async (req, res) => {
    const db = getDb();
    const player = db.prepare("SELECT * FROM players WHERE id = ?").get(String(req.params.playerId));
    if (!player) {
      return res.status(404).json({ error: { code: "NOT_FOUND", message: "Player not found" } });
    }

    const { result, degraded, circuitState } = await aiCoachBreaker.execute(
      async () => fetchExternalCoachInsights(player),
      async () => ({
        source: "circuit-breaker-fallback",
        headline: "Rotation Advice (Cached Fallback)",
        recommendation:
          "AI Coach upstream is temporarily degraded. Based on historical data: play northern edge compound rotations and conserve smoke utility for Zone 5.",
        confidence: 0.72,
      })
    );

    return res.json({
      playerId: player.id,
      ign: player.ign,
      degraded,
      circuitState,
      insight: result,
    });
  }
);

// ================================
// EsportsIQ Multi-Agent AI Coach & Virtual Team Manager API
// ================================
const coachChatSchema = z.object({
  message: z.string().min(2).max(1000).trim(),
  playerId: z.string().max(64).default("plr-1"),
  teamId: z.string().max(64).default("team-elite"),
  matchId: z.string().max(64).default("match-uc-7"),
});

const whatIfSchema = z.object({
  playerId: z.string().max(64).default("plr-1"),
  scenario: z.enum(["earlier_rotation", "defensive_play", "support_focus", "balanced"]).default("earlier_rotation"),
  rotationDeltaSec: z.coerce.number().int().min(0).max(120).default(45),
  aggressionShift: z.coerce.number().int().min(-30).max(30).default(0),
});

const practiceSessionSchema = z.object({
  teamId: z.string().max(64).default("team-elite"),
  sessionTitle: z.string().min(3).max(120).trim(),
  sessionType: z.string().min(2).max(60).trim().default("Rotation & Comms"),
  durationMinutes: z.coerce.number().int().min(15).max(240).default(90),
});

const feedbackSchema = z.object({
  messageId: z.string().max(80).nullable().optional(),
  rating: z.coerce.number().int().min(1).max(5),
  feedback: z.string().max(400).optional(),
});

app.get("/api/v1/coach/architecture", (_req, res) => {
  const games = getDb().prepare("SELECT * FROM games").all();
  const models = getDb().prepare("SELECT * FROM ai_model_registry").all().map((m) => ({
    ...m,
    evaluation_metrics: JSON.parse(m.evaluation_metrics_json || "{}"),
  }));
  res.json({
    masterAgent: "Master AI Coach Agent",
    agents: SPECIALIST_AGENTS,
    tools: CONTROLLED_TOOLS,
    chemistryWeights: CHEMISTRY_WEIGHTS,
    games,
    models,
  });
});

app.post("/api/v1/coach/chat", optionalAuth, async (req, res) => {
  const parsed = coachChatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid chat request" },
    });
  }
  const result = runCoachOrchestrator({
    ...parsed.data,
    userId: req.user?.id || null,
  });
  return res.json(result);
});

app.get("/api/v1/coach/conversations", authenticate, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT c.id, c.conversation_type, c.created_at,
              (SELECT COUNT(*) FROM coach_messages m WHERE m.conversation_id = c.id) AS message_count
       FROM coach_conversations c
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC LIMIT 20`
    )
    .all(req.user.id);
  res.json({ items: rows });
});

app.get("/api/v1/coach/gameplay-review/:matchId", (req, res) => {
  const matchId = String(req.params.matchId || "match-uc-7");
  const events = coachTools.get_video_events(matchId);
  res.json({ matchId, events, illustrative: true });
});

app.post("/api/v1/coach/analyze-match/:matchId", authenticate, idempotencyGuard(), (req, res) => {
  const matchId = String(req.params.matchId || "match-uc-7");
  const events = coachTools.get_video_events(matchId);
  const report = runCoachOrchestrator({
    message: "Analyze replay timestamps and positioning mistakes in this match",
    matchId,
    playerId: "plr-1",
    teamId: "team-elite",
    userId: req.user.id,
  });
  res.json({ matchId, events, report });
});

app.get("/api/v1/coach/training-progress/:playerId", (req, res) => {
  const playerId = String(req.params.playerId || "plr-1");
  const skills = coachTools.get_skill_assessment(playerId);
  const activities = coachTools.get_training_history(playerId);
  const memory = coachTools.get_player_memory(playerId);
  const completed = activities.filter((a) => a.completed === 1).length;
  res.json({
    playerId,
    skills,
    activities,
    memory,
    completionPct: activities.length ? Math.round((completed / activities.length) * 100) : 0,
    completedCount: completed,
    totalCount: activities.length,
    prioritySkill: [...skills].sort((a, b) => a.score - b.score)[0] || null,
  });
});

app.post("/api/v1/coach/training-plan", optionalAuth, (req, res) => {
  const playerId = String(req.body?.playerId || "plr-1");
  const report = runCoachOrchestrator({
    message: "Generate a personalized weekly training plan for my weakest skill",
    playerId,
    userId: req.user?.id || null,
  });
  const activities = coachTools.get_training_history(playerId);
  res.json({ report, activities });
});

app.patch("/api/v1/coach/training/:activityId/toggle", optionalAuth, (req, res) => {
  const id = String(req.params.activityId);
  const db = getDb();
  const row = db.prepare("SELECT * FROM training_activities WHERE id = ?").get(id);
  if (!row) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Training activity not found" } });
  }
  const nextVal = row.completed ? 0 : 1;
  db.prepare(
    "UPDATE training_activities SET completed = ?, completed_at = ? WHERE id = ?"
  ).run(nextVal, nextVal ? new Date().toISOString() : null, id);

  if (nextVal === 1) {
    db.prepare(
      `INSERT INTO player_memory (id, player_id, week_label, category, summary, delta_note)
       VALUES (?, ?, 'Current', 'Training', ?, 'Completed via Training Centre')`
    ).run(crypto.randomUUID(), row.player_id, `Completed drill: ${row.activity_name} (${row.target_skill})`);
  }

  res.json({ id, completed: Boolean(nextVal) });
});

app.get("/api/v1/coach/team-chemistry/:teamId", async (req, res) => {
  const teamId = String(req.params.teamId || "team-elite");
  const { data, cacheStatus } = await cache.getOrSet(`team:chem:${teamId}`, 30, async () => {
    const perf = coachTools.get_team_performance(teamId);
    if (!perf) return null;
    const sessions = getDb()
      .prepare("SELECT * FROM team_practice_sessions WHERE team_id = ? ORDER BY scheduled_at DESC LIMIT 8")
      .all(teamId);
    return { ...perf, sessions };
  });
  if (!data) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Team not found" } });
  }
  res.setHeader("X-Cache", cacheStatus);
  res.json({ ...data, cacheStatus });
});

app.get("/api/v1/coach/team-report/:teamId", (req, res) => {
  const teamId = String(req.params.teamId || "team-elite");
  const report = runCoachOrchestrator({
    message: "Generate a team performance and role coordination report",
    teamId,
  });
  res.json({ teamId, report });
});

app.post("/api/v1/coach/team-analysis/:teamId", authenticate, idempotencyGuard(), (req, res) => {
  const teamId = String(req.params.teamId || "team-elite");
  const perf = coachTools.get_team_performance(teamId);
  if (!perf) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Team not found" } });
  const report = runCoachOrchestrator({
    message: "Analyze team chemistry, support roles, and squad synergy",
    teamId,
    userId: req.user.id,
  });
  res.json({ team: perf, report });
});

app.post(
  "/api/v1/coach/practice-session",
  authenticate,
  requireRoles("player", "manager", "coach", "admin"),
  idempotencyGuard(),
  async (req, res) => {
    const parsed = practiceSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid session" },
      });
    }
    const id = crypto.randomUUID();
    const scheduledAt = new Date(Date.now() + 2 * 86400_000).toISOString();
    getDb()
      .prepare(
        `INSERT INTO team_practice_sessions (id, team_id, session_title, session_type, scheduled_at, duration_minutes, status)
         VALUES (?, ?, ?, ?, ?, ?, 'scheduled')`
      )
      .run(id, parsed.data.teamId, parsed.data.sessionTitle, parsed.data.sessionType, scheduledAt, parsed.data.durationMinutes);
    await cache.invalidatePrefix("team:chem:");
    res.status(201).json({ id, ...parsed.data, scheduled_at: scheduledAt, status: "scheduled" });
  }
);

app.post("/api/v1/coach/what-if", (req, res) => {
  const parsed = whatIfSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message || "Invalid simulation parameters" },
    });
  }
  const sim = runWhatIfSimulation(parsed.data);
  if (!sim) return res.status(404).json({ error: { code: "NOT_FOUND", message: "Player not found" } });
  return res.json(sim);
});

app.post("/api/v1/coach/feedback", optionalAuth, (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: "Rating must be 1–5" },
    });
  }
  const id = crypto.randomUUID();
  getDb()
    .prepare("INSERT INTO coach_feedback (id, message_id, user_id, rating, feedback) VALUES (?, ?, ?, ?, ?)")
    .run(id, parsed.data.messageId || null, req.user?.id || null, parsed.data.rating, parsed.data.feedback || "");
  res.status(201).json({ id, rating: parsed.data.rating, saved: true });
});

// ================================
// RBAC: Admin Verification & Audit Logs (Atomic Transaction + Automatic Rollback)
// ================================
app.post("/api/v1/matches/:submissionId/verify", authenticate, requireRoles("admin"), idempotencyGuard(), async (req, res) => {
  const parsed = verifyMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: { code: "VALIDATION_ERROR", message: "Invalid verification payload" },
    });
  }
  const submissionId = String(req.params.submissionId);
  const { status, reason } = parsed.data;

  try {
    const updated = withTransaction((tx) => {
      const row = tx.prepare("SELECT * FROM match_submissions WHERE id = ?").get(submissionId);
      if (!row) {
        const e = new Error("Submission not found");
        e.statusCode = 404;
        throw e;
      }
      tx.prepare(
        `UPDATE match_submissions
         SET status = ?, reviewer_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(status, req.user.id, submissionId);

      tx.prepare(
        `INSERT INTO audit_logs (id, actor_id, action, entity, entity_id, details_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        req.user.id,
        "MATCH_VERIFIED",
        "match_submission",
        submissionId,
        JSON.stringify({ status, reason: reason || "" })
      );

      return tx.prepare("SELECT * FROM match_submissions WHERE id = ?").get(submissionId);
    });

    await cache.invalidatePrefix("leaderboard:");
    await cache.invalidatePrefix("scrims:");
    return res.json({ submission: updated });
  } catch (err) {
    const code = err.statusCode || (String(err.message).includes("UNIQUE") ? 409 : 500);
    return res.status(code).json({
      error: {
        code: code === 409 ? "DUPLICATE_APPROVED" : "VERIFY_FAILED",
        message:
          code === 409
            ? "Another submission is already approved for this match (transaction rolled back)"
            : err.message,
      },
    });
  }
});

app.get("/api/v1/admin/audit-logs", authenticate, requireRoles("admin"), (req, res) => {
  const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit || "20"), 10) || 20));
  const rows = getDb()
    .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?")
    .all(limit)
    .map((r) => ({ ...r, details: JSON.parse(r.details_json || "{}") }));
  return res.json({ items: rows });
});

app.get("/api/v1/submissions", authenticate, requireRoles("organiser", "admin"), (_req, res) => {
  const rows = getDb()
    .prepare("SELECT * FROM match_submissions ORDER BY created_at DESC LIMIT 25")
    .all()
    .map((r) => ({ ...r, raw: JSON.parse(r.raw_json || "{}") }));
  return res.json({ items: rows });
});

// ================================
// Email OTP Verification + BGMI Account Linking + Live Match Intelligence
// ================================
const liveStreamListeners = new Map(); // sessionId -> Set<res>

function broadcastLiveUpdate(sessionId, eventName, payload) {
  const listeners = liveStreamListeners.get(sessionId);
  if (!listeners) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of listeners) {
    try {
      res.write(frame);
    } catch {
      listeners.delete(res);
    }
  }
}

app.post("/api/v1/auth/otp/request", authLimiter, (req, res) => {
  const email = String(req.body?.email || "").toLowerCase().trim();
  if (!email || !email.includes("@")) {
    return res.status(422).json({ error: { code: "INVALID_EMAIL", message: "Valid email required" } });
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const otpHash = hashToken(code);
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  getDb()
    .prepare("INSERT INTO email_otps (id, email, otp_hash, verified, expires_at) VALUES (?, ?, ?, 0, ?)")
    .run(crypto.randomUUID(), email, otpHash, expiresAt);

  return res.json({
    sent: true,
    email,
    expiresInSec: 600,
    ...(config.isProd ? {} : { previewOtp: code }),
  });
});

app.post("/api/v1/auth/otp/verify", authLimiter, (req, res) => {
  const email = String(req.body?.email || "").toLowerCase().trim();
  const code = String(req.body?.code || "").trim();
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM email_otps WHERE email = ? ORDER BY created_at DESC LIMIT 1")
    .get(email);

  if (!row || row.verified || new Date(row.expires_at).getTime() <= Date.now() || row.otp_hash !== hashToken(code)) {
    return res.status(400).json({ error: { code: "OTP_INVALID", message: "OTP code is invalid or expired" } });
  }
  db.prepare("UPDATE email_otps SET verified = 1 WHERE id = ?").run(row.id);
  return res.json({ verified: true, email });
});

app.get("/api/v1/game-accounts", authenticate, (req, res) => {
  const rows = getDb().prepare("SELECT * FROM linked_game_accounts WHERE user_id = ?").all(req.user.id);
  res.json({ items: rows });
});

app.post("/api/v1/game-accounts/link", authenticate, idempotencyGuard(), (req, res) => {
  const game = String(req.body?.game || "bgmi").toLowerCase().trim();
  const gamePlayerId = String(req.body?.game_player_id || "").trim();
  const inGameName = String(req.body?.in_game_name || "").trim();

  if (!/^\d{6,16}$/.test(gamePlayerId)) {
    return res.status(422).json({
      error: { code: "INVALID_GAME_ID", message: "BGMI Player UID must be 6–16 digits" },
    });
  }
  if (inGameName.length < 2 || inGameName.length > 32) {
    return res.status(422).json({
      error: { code: "INVALID_IGN", message: "In-Game Name must be 2–32 characters" },
    });
  }

  const id = crypto.randomUUID();
  getDb()
    .prepare(
      `INSERT INTO linked_game_accounts (id, user_id, game, game_player_id, in_game_name, verified)
       VALUES (?, ?, ?, ?, ?, 1)
       ON CONFLICT(user_id, game) DO UPDATE SET
         game_player_id = excluded.game_player_id,
         in_game_name = excluded.in_game_name,
         verified = 1`
    )
    .run(id, req.user.id, game, gamePlayerId, inGameName);

  const account = getDb()
    .prepare("SELECT * FROM linked_game_accounts WHERE user_id = ? AND game = ?")
    .get(req.user.id, game);
  return res.status(201).json({ account });
});

app.post("/api/v1/live/sessions", authenticate, idempotencyGuard(), (req, res) => {
  const captureSource = String(req.body?.capture_source || "android_mediaprojection");
  const permissionMethod =
    captureSource === "pc_mirroring" ? "PC Screen Mirroring Agent" : "Android MediaProjection";
  const sessionId = crypto.randomUUID();

  withTransaction((tx) => {
    tx.prepare(
      "INSERT INTO match_analysis_sessions (id, user_id, status, capture_source) VALUES (?, ?, 'awaiting_consent', ?)"
    ).run(sessionId, req.user.id, captureSource);

    tx.prepare(
      "INSERT INTO capture_consents (id, session_id, approved, permission_method) VALUES (?, ?, 0, ?)"
    ).run(crypto.randomUUID(), sessionId, permissionMethod);

    tx.prepare(
      "INSERT INTO capture_streams (id, session_id, capture_source, status) VALUES (?, ?, ?, 'awaiting_consent')"
    ).run(crypto.randomUUID(), sessionId, captureSource);
  });

  return res.status(201).json({
    sessionId,
    status: "awaiting_consent",
    captureSource,
    permissionMethod,
  });
});

app.post("/api/v1/live/sessions/:id/consent", authenticate, (req, res) => {
  const sessionId = String(req.params.id);
  const approved = Boolean(req.body?.approved);
  const db = getDb();
  const session = db.prepare("SELECT * FROM match_analysis_sessions WHERE id = ?").get(sessionId);
  if (!session) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Capture session not found" } });
  }
  if (session.user_id !== req.user.id && !req.user.roles.includes("admin")) {
    return res.status(403).json({ error: { code: "FORBIDDEN", message: "Not your session" } });
  }

  if (!approved) {
    withTransaction((tx) => {
      tx.prepare("UPDATE capture_consents SET approved = 0 WHERE session_id = ?").run(sessionId);
      tx.prepare("UPDATE match_analysis_sessions SET status = 'permission_denied' WHERE id = ?").run(sessionId);
    });
    return res.json({
      sessionId,
      approved: false,
      status: "permission_denied",
      instructions:
        session.capture_source === "pc_mirroring"
          ? "Enable Screen Recording / Window Capture permission for EsportsIQ Mirror Agent and retry."
          : "Tap 'Start now' on the Android MediaProjection prompt to allow BGMI HUD frame sampling.",
    });
  }

  withTransaction((tx) => {
    tx.prepare("UPDATE capture_consents SET approved = 1, granted_at = datetime('now') WHERE session_id = ?").run(sessionId);
    tx.prepare("UPDATE match_analysis_sessions SET status = 'capturing' WHERE id = ?").run(sessionId);
    tx.prepare("UPDATE capture_streams SET status = 'streaming' WHERE session_id = ?").run(sessionId);
  });

  broadcastLiveUpdate(sessionId, "session_status", { sessionId, status: "capturing", approved: true });
  return res.json({ sessionId, approved: true, status: "capturing" });
});

app.post("/api/v1/live/sessions/:id/frames", authenticate, (req, res) => {
  const sessionId = String(req.params.id);
  const db = getDb();
  const session = db.prepare("SELECT * FROM match_analysis_sessions WHERE id = ?").get(sessionId);
  const consent = db.prepare("SELECT * FROM capture_consents WHERE session_id = ?").get(sessionId);

  if (!session || !consent) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Session not found" } });
  }
  if (!consent.approved || consent.revoked_at || session.status !== "capturing") {
    return res.status(403).json({
      error: { code: "CONSENT_REQUIRED", message: "Active capture consent is required before frame ingestion" },
    });
  }

  const confidence = Math.min(1, Math.max(0, Number(req.body?.confidence ?? 0.88)));
  const kills = Number(req.body?.kills ?? 4);
  const health = Number(req.body?.health ?? 84);
  const aliveCount = Number(req.body?.aliveCount ?? 18);
  const zoneTimer = String(req.body?.zoneTimer || "01:42");
  const eventType = String(req.body?.eventType || (confidence >= 0.75 ? "HUD_TELEMETRY_VERIFIED" : "LOW_CONFIDENCE_FRAME"));

  const reliable = confidence >= 0.75;
  const frameCount = db.prepare("SELECT COUNT(*) AS c FROM captured_assets WHERE session_id = ?").get(sessionId).c + 1;
  const storagePath = `r2://esportsiq-frames/${sessionId}/frame-${frameCount}.webp`;

  const result = withTransaction((tx) => {
    tx.prepare("INSERT INTO captured_assets (id, session_id, storage_path, frame_index) VALUES (?, ?, ?, ?)").run(
      crypto.randomUUID(),
      sessionId,
      storagePath,
      frameCount
    );

    const detail = reliable
      ? `HUD OCR verified: Kills=${kills}, HP=${health}%, Alive=${aliveCount}, Zone=${zoneTimer}`
      : `OCR confidence ${(confidence * 100).toFixed(0)}% < 75% threshold — Marked Unknown / Insufficient Data`;

    tx.prepare(
      "INSERT INTO detected_match_events (id, session_id, event_type, detail, confidence, reliable) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(crypto.randomUUID(), sessionId, eventType, detail, confidence, reliable ? 1 : 0);

    if (reliable) {
      tx.prepare(
        "INSERT INTO match_metric_snapshots (id, session_id, metric_name, metric_value, status) VALUES (?, ?, 'kills', ?, 'verified')"
      ).run(crypto.randomUUID(), sessionId, kills);
      tx.prepare(
        "INSERT INTO match_metric_snapshots (id, session_id, metric_name, metric_value, status) VALUES (?, ?, 'health_pct', ?, 'verified')"
      ).run(crypto.randomUUID(), sessionId, health);
      tx.prepare(
        "INSERT INTO match_predictions (id, session_id, prediction_type, summary, confidence, data_sufficient) VALUES (?, ?, 'top5_probability', ?, ?, 1)"
      ).run(
        crypto.randomUUID(),
        sessionId,
        health >= 70 ? "High late-zone survival trajectory — keep utility for Phase 5" : "Low HP alert — prioritize cover & healing before rotation",
        confidence
      );
    } else {
      tx.prepare(
        "INSERT INTO match_metric_snapshots (id, session_id, metric_name, metric_value, status) VALUES (?, ?, 'hud_read', 0, 'unknown_insufficient_data')"
      ).run(crypto.randomUUID(), sessionId);
    }

    return { frameIndex: frameCount, storagePath, reliable, confidence, detail };
  });

  broadcastLiveUpdate(sessionId, "frame_processed", result);
  return res.status(201).json(result);
});

app.get("/api/v1/live/sessions/:id/stream", (req, res) => {
  const sessionId = String(req.params.id);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  if (!liveStreamListeners.has(sessionId)) {
    liveStreamListeners.set(sessionId, new Set());
  }
  liveStreamListeners.get(sessionId).add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ sessionId })}\n\n`);

  req.on("close", () => {
    liveStreamListeners.get(sessionId)?.delete(res);
  });
});

app.post("/api/v1/live/sessions/:id/stop", authenticate, (req, res) => {
  const sessionId = String(req.params.id);
  const db = getDb();
  const session = db.prepare("SELECT * FROM match_analysis_sessions WHERE id = ?").get(sessionId);
  if (!session) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Session not found" } });
  }

  const events = db.prepare("SELECT * FROM detected_match_events WHERE session_id = ?").all(sessionId);
  const verifiedCount = events.filter((e) => e.reliable === 1).length;
  const unknownCount = events.length - verifiedCount;
  const reportPath = `/reports/match-report-${sessionId.slice(0, 8)}.json`;
  const summary = {
    sessionId,
    captureSource: session.capture_source,
    totalFramesProcessed: events.length,
    verifiedEvents: verifiedCount,
    insufficientDataFrames: unknownCount,
    generatedAt: new Date().toISOString(),
  };

  withTransaction((tx) => {
    tx.prepare("UPDATE match_analysis_sessions SET status = 'completed', ended_at = datetime('now') WHERE id = ?").run(sessionId);
    tx.prepare("UPDATE capture_consents SET revoked_at = datetime('now') WHERE session_id = ?").run(sessionId);
    tx.prepare("UPDATE capture_streams SET status = 'stopped' WHERE session_id = ?").run(sessionId);
    tx.prepare(
      "INSERT OR REPLACE INTO match_analysis_reports (id, session_id, report_path, summary_json) VALUES (?, ?, ?, ?)"
    ).run(crypto.randomUUID(), sessionId, reportPath, JSON.stringify(summary));
  });

  broadcastLiveUpdate(sessionId, "session_stopped", { sessionId, reportPath, summary });
  return res.json({ sessionId, status: "completed", consentRevoked: true, reportPath, summary });
});

app.get("/api/v1/live/sessions/:id", authenticate, (req, res) => {
  const sessionId = String(req.params.id);
  const db = getDb();
  const session = db.prepare("SELECT * FROM match_analysis_sessions WHERE id = ?").get(sessionId);
  if (!session) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Session not found" } });
  }
  const consent = db.prepare("SELECT * FROM capture_consents WHERE session_id = ?").get(sessionId);
  const events = db.prepare("SELECT * FROM detected_match_events WHERE session_id = ? ORDER BY created_at DESC").all(sessionId);
  const metrics = db.prepare("SELECT * FROM match_metric_snapshots WHERE session_id = ? ORDER BY created_at DESC").all(sessionId);
  const predictions = db.prepare("SELECT * FROM match_predictions WHERE session_id = ? ORDER BY created_at DESC").all(sessionId);
  const report = db.prepare("SELECT * FROM match_analysis_reports WHERE session_id = ?").get(sessionId);
  res.json({ session, consent, events, metrics, predictions, report });
});

// Unknown API routes -> consistent error shape
app.use("/api", (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "API endpoint not found" } });
});

// ================================
// Local Vendor Bundles (GSAP, Three.js, Vanta.js) + Static Site
// ================================
const rootDir = path.resolve(__dirname, "..");
app.use("/vendor/gsap", express.static(path.join(rootDir, "node_modules", "gsap", "dist")));
app.use("/vendor/three", express.static(path.join(rootDir, "node_modules", "three", "build")));
app.use("/vendor/vanta", express.static(path.join(rootDir, "node_modules", "vanta", "dist")));
app.use("/vendor/spline", express.static(path.join(rootDir, "node_modules", "@splinetool", "runtime", "build")));
app.use("/vendor/sketchfab", express.static(path.join(rootDir, "node_modules", "@sketchfab", "viewer-api")));
app.use("/assets", express.static(path.join(rootDir, "assets"), { maxAge: "7d" }));
app.use(express.static(rootDir, { index: "index.html", extensions: ["html"] }));

// Global Error Handler (never leaks stack traces in prod)
app.use((err, _req, res, _next) => {
  if (err.message === "CORS origin denied") {
    return res.status(403).json({ error: { code: "CORS_DENIED", message: "Origin not allowed" } });
  }
  console.error("[Server Error]", err);
  if (res.headersSent) return;
  res.status(err.statusCode || 500).json({
    error: {
      code: err.code || "INTERNAL_ERROR",
      message: config.isProd ? "Internal server error" : err.message,
    },
  });
});

async function start() {
  await seedDatabase();
  const server = app.listen(config.PORT, "127.0.0.1", () => {
    console.log(
      `[EsportsIQ India] ${config.INSTANCE_ID} listening on http://127.0.0.1:${config.PORT} (cache=${cache.mode})`
    );
  });
  return server;
}

if (require.main === module) {
  start().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

module.exports = { app, start, aiCoachBreaker, seedDatabase };
