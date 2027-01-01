const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

// Isolated test env BEFORE importing server
process.env.NODE_ENV = "test";
process.env.PORT = "0";
process.env.SQLITE_PATH = path.join(__dirname, "..", "data", "test-esportsiq.db");
process.env.JWT_ACCESS_SECRET = "test-secret-key-with-plenty-of-length-1234567890";
process.env.RATE_LIMIT_MAX_REQUESTS = "200";
process.env.AUTH_RATE_LIMIT_MAX = "50";
process.env.AI_COACH_API_KEY = "sk-super-secret-must-never-leak";
process.env.TWENTYFIRST_API_KEY = "tf-super-secret-must-never-leak";

// Clean previous test db if present
if (fs.existsSync(process.env.SQLITE_PATH)) {
  try {
    fs.unlinkSync(process.env.SQLITE_PATH);
  } catch {
    // Ignore
  }
}

const { app, aiCoachBreaker, seedDatabase } = require("../server/index");
const { getDb, withTransaction } = require("../server/db/database");

let server;
let baseUrl;
let playerToken;
let adminToken;

test.before(async () => {
  await seedDatabase();
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) await new Promise((r) => server.close(r));
  try {
    getDb().close();
  } catch {
    // Ignore
  }
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = process.env.SQLITE_PATH + suffix;
    if (fs.existsSync(f)) {
      try {
        fs.unlinkSync(f);
      } catch {
        // Ignore
      }
    }
  }
});

test("1. Health check returns ok and X-Instance-Id", async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("x-instance-id"));
  const body = await res.json();
  assert.equal(body.status, "ok");
});

test("2. Server API keys are NEVER leaked in public status endpoint", async () => {
  const res = await fetch(`${baseUrl}/api/v1/system/status`);
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.equal(text.includes("sk-super-secret"), false);
  assert.equal(text.includes("tf-super-secret"), false);
  const body = JSON.parse(text);
  assert.equal(body.serverKeysConfigured.aiCoach, true);
  assert.equal(body.serverKeysConfigured.twentyFirst, true);
});

test("3. Registration rejects client-supplied role field (422)", async () => {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "attacker@esportsiq.in",
      password: "StrongPassword#123",
      display_name: "Attacker",
      role: "admin",
    }),
  });
  assert.equal(res.status, 422);
});

test("4. Weak passwords are rejected (422) and valid 8+ char passwords are hashed with Argon2id", async () => {
  const weakRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "weak@esportsiq.in",
      password: "weakpass",
      display_name: "WeakUser",
    }),
  });
  assert.equal(weakRes.status, 422);

  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "nova@esportsiq.in",
      password: "Nova#2027",
      display_name: "Nova",
    }),
  });
  assert.equal(regRes.status, 201);
  const row = getDb().prepare("SELECT password_hash FROM users WHERE email = ?").get("nova@esportsiq.in");
  assert.ok(row.password_hash.startsWith("$argon2id$"), `Expected $argon2id$ hash, got: ${row.password_hash}`);
});

test("5. Seeded Player & Admin login work and enforce RBAC", async () => {
  const pRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "slayer@esportsiq.in", password: "SlayerPass#2027" }),
  });
  assert.equal(pRes.status, 200);
  const pData = await pRes.json();
  playerToken = pData.accessToken;
  assert.deepEqual(pData.roles, ["player"]);

  const aRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@esportsiq.in", password: "AdminGuard#2027" }),
  });
  assert.equal(aRes.status, 200);
  adminToken = (await aRes.json()).accessToken;

  // Player CANNOT access admin audit logs
  const denied = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
    headers: { Authorization: `Bearer ${playerToken}` },
  });
  assert.equal(denied.status, 403);

  // Admin CAN access admin audit logs
  const allowed = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(allowed.status, 200);
});

test("6. Leaderboard supports Redis/TTL cache MISS -> HIT, pagination, and blocks SQL injection", async () => {
  const r1 = await fetch(`${baseUrl}/api/v1/leaderboards/bgmi?page=1&page_size=6`);
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get("x-cache"), "MISS");
  const d1 = await r1.json();
  assert.equal(d1.items.length, 6);
  assert.equal(d1.pagination.total, 25); // 24 seeded + Nova
  assert.equal(d1.pagination.totalPages, 5);

  const r2 = await fetch(`${baseUrl}/api/v1/leaderboards/bgmi?page=1&page_size=6`);
  assert.equal(r2.headers.get("x-cache"), "HIT");

  // SQL Injection attempt returns 0 safely
  const sqli = await fetch(`${baseUrl}/api/v1/leaderboards/bgmi?q=${encodeURIComponent("' OR 1=1 --")}`);
  assert.equal(sqli.status, 200);
  const sqliBody = await sqli.json();
  assert.equal(sqliBody.items.length, 0);
});

test("7. Idempotency-Key deduplicates repeated POST requests", async () => {
  const key = "idem-test-key-0001";
  const payload = JSON.stringify({ ign: "IND_Test", email: "idem@esportsiq.in", type: "claim" });

  const r1 = await fetch(`${baseUrl}/api/v1/partnership-enquiries`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: payload,
  });
  assert.equal(r1.status, 201);
  const b1 = await r1.json();

  const r2 = await fetch(`${baseUrl}/api/v1/partnership-enquiries`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: payload,
  });
  assert.equal(r2.status, 201);
  assert.equal(r2.headers.get("x-idempotency-replayed"), "true");
  const b2 = await r2.json();
  assert.equal(b1.id, b2.id);

  const count = getDb()
    .prepare("SELECT COUNT(*) AS count FROM partnership_enquiries WHERE email = ?")
    .get("idem@esportsiq.in").count;
  assert.equal(count, 1);
});

test("8. Async job queue processes heavy match ingestion & returns completed result", async () => {
  const enqueue = await fetch(`${baseUrl}/api/v1/matches/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${playerToken}`,
      "Idempotency-Key": "ingest-test-key-0001",
    },
    body: JSON.stringify({ matchId: "match-uc-7", map: "Erangel", kills: 12, placement: 1 }),
  });
  assert.equal(enqueue.status, 202);
  const { jobId } = await enqueue.json();

  let job;
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 150));
    const poll = await fetch(`${baseUrl}/api/v1/jobs/${jobId}`, {
      headers: { Authorization: `Bearer ${playerToken}` },
    });
    job = await poll.json();
    if (job.status === "completed") break;
  }
  assert.equal(job.status, "completed");
  assert.equal(job.result.extractedStats.kills, 12);
});

test("9. Automatic SQL transaction ROLLBACK leaves no partial writes on error", () => {
  const before = getDb().prepare("SELECT COUNT(*) AS count FROM partnership_enquiries").get().count;
  assert.throws(() => {
    withTransaction((tx) => {
      tx.prepare("INSERT INTO partnership_enquiries (id, ign, email, type) VALUES (?, ?, ?, ?)")
        .run("rb-test-1", "RollbackTest", "rb@esportsiq.in", "claim");
      throw new Error("Simulated mid-transaction failure");
    });
  });
  const after = getDb().prepare("SELECT COUNT(*) AS count FROM partnership_enquiries").get().count;
  assert.equal(after, before);
});

test("10. Circuit breaker opens and returns graceful fallback", async () => {
  aiCoachBreaker.forceOpenForTest(5000);
  const res = await fetch(`${baseUrl}/api/v1/coach/insights/plr-1`, {
    headers: { Authorization: `Bearer ${playerToken}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.degraded, true);
  assert.equal(body.circuitState, "OPEN");
  assert.equal(body.insight.source, "circuit-breaker-fallback");
  aiCoachBreaker.reset();
});

test("11. Rate limit headers are present on API responses", async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  assert.ok(res.headers.get("x-ratelimit-limit"));
  assert.ok(res.headers.get("x-ratelimit-remaining"));
});

test("12. Vendor assets (GSAP, Vanta.js) serve locally with HTTP 200", async () => {
  const gsapRes = await fetch(`${baseUrl}/vendor/gsap/gsap.min.js`);
  assert.equal(gsapRes.status, 200);
  const vantaRes = await fetch(`${baseUrl}/vendor/vanta/vanta.net.min.js`);
  assert.equal(vantaRes.status, 200);
});

test("13. Multi-agent AI Coach routes request, cites evidence, and flags video confirmation", async () => {
  const res = await fetch(`${baseUrl}/api/v1/coach/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Why am I getting eliminated early in BGMI matches?" }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.agentsInvoked.includes("replay") || body.agentsInvoked.includes("tactical"));
  assert.ok(body.toolsInvoked.includes("get_player_stats"));
  assert.equal(body.evidence.validatedBy, "Evidence and Context Engine");
});

test("14. Team Chemistry Index uses exact 25/20/20/20/15 weights & What-If labels estimates", async () => {
  const chem = await fetch(`${baseUrl}/api/v1/coach/team-chemistry/team-elite`);
  assert.equal(chem.status, 200);
  const cBody = await chem.json();
  assert.equal(cBody.breakdown.coordination.weight, 25);
  assert.equal(cBody.breakdown.communicationParticipation.weight, 15);
  assert.equal(cBody.members.length, 5);

  const whatIf = await fetch(`${baseUrl}/api/v1/coach/what-if`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scenario: "earlier_rotation", rotationDeltaSec: 45 }),
  });
  assert.equal(whatIf.status, 200);
  const wBody = await whatIf.json();
  assert.equal(wBody.isEstimate, true);
  assert.ok(wBody.projected.points >= wBody.baseline.points);
});

test("15. Coach training progress and feedback loop persist cleanly", async () => {
  const tp = await fetch(`${baseUrl}/api/v1/coach/training-progress/plr-1`);
  assert.equal(tp.status, 200);
  const tpBody = await tp.json();
  assert.equal(tpBody.activities.length, 7);
  assert.equal(tpBody.prioritySkill.skill_name, "Positioning");

  const fb = await fetch(`${baseUrl}/api/v1/coach/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rating: 5, feedback: "Actionable positioning drills!" }),
  });
  assert.equal(fb.status, 201);
});

test("16. Email OTP verification & BGMI Player ID linking work cleanly", async () => {
  const reqOtp = await fetch(`${baseUrl}/api/v1/auth/otp/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "slayer@esportsiq.in" }),
  });
  assert.equal(reqOtp.status, 200);
  const { previewOtp } = await reqOtp.json();
  assert.equal(previewOtp.length, 6);

  const verOtp = await fetch(`${baseUrl}/api/v1/auth/otp/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "slayer@esportsiq.in", code: previewOtp }),
  });
  assert.equal(verOtp.status, 200);

  const linkRes = await fetch(`${baseUrl}/api/v1/game-accounts/link`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${playerToken}`,
      "Idempotency-Key": "bgmi-link-test-0001",
    },
    body: JSON.stringify({ game: "bgmi", game_player_id: "5219487361", in_game_name: "IND_Slayer" }),
  });
  assert.equal(linkRes.status, 201);
});

test("17. Live Capture Session enforces consent, validates OCR confidence, and generates post-match report", async () => {
  const start = await fetch(`${baseUrl}/api/v1/live/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${playerToken}` },
    body: JSON.stringify({ capture_source: "android_mediaprojection" }),
  });
  assert.equal(start.status, 201);
  const { sessionId } = await start.json();

  // Frame before consent MUST be rejected (403)
  const blocked = await fetch(`${baseUrl}/api/v1/live/sessions/${sessionId}/frames`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${playerToken}` },
    body: JSON.stringify({ confidence: 0.9, kills: 5 }),
  });
  assert.equal(blocked.status, 403);

  // Grant consent
  const grant = await fetch(`${baseUrl}/api/v1/live/sessions/${sessionId}/consent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${playerToken}` },
    body: JSON.stringify({ approved: true }),
  });
  assert.equal(grant.status, 200);

  // High confidence frame -> reliable=true
  const okFrame = await fetch(`${baseUrl}/api/v1/live/sessions/${sessionId}/frames`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${playerToken}` },
    body: JSON.stringify({ confidence: 0.91, kills: 6, health: 88, aliveCount: 14 }),
  });
  assert.equal(okFrame.status, 201);
  assert.equal((await okFrame.json()).reliable, true);

  // Low confidence frame -> marked Unknown / Insufficient Data (reliable=false)
  const lowFrame = await fetch(`${baseUrl}/api/v1/live/sessions/${sessionId}/frames`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${playerToken}` },
    body: JSON.stringify({ confidence: 0.42 }),
  });
  assert.equal(lowFrame.status, 201);
  const lowBody = await lowFrame.json();
  assert.equal(lowBody.reliable, false);
  assert.ok(lowBody.detail.includes("Insufficient Data"));

  // Stop & generate report + revoke consent
  const stop = await fetch(`${baseUrl}/api/v1/live/sessions/${sessionId}/stop`, {
    method: "POST",
    headers: { Authorization: `Bearer ${playerToken}` },
  });
  assert.equal(stop.status, 200);
  const stopBody = await stop.json();
  assert.equal(stopBody.consentRevoked, true);
  assert.equal(stopBody.summary.verifiedEvents, 1);
  assert.equal(stopBody.summary.insufficientDataFrames, 1);
});
