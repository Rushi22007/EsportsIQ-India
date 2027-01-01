const crypto = require("node:crypto");
const argon2 = require("argon2");
const jwt = require("jsonwebtoken");
const config = require("../config");
const { getDb } = require("../db/database");

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: config.isTest ? 8192 : config.ARGON2_MEMORY_COST,
  timeCost: config.isTest ? 2 : config.ARGON2_TIME_COST,
  parallelism: config.isTest ? 1 : config.ARGON2_PARALLELISM,
};

async function hashPassword(password) {
  return argon2.hash(password, ARGON2_OPTIONS);
}

async function verifyPassword(hash, password) {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function signAccessToken(user, roles) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.display_name, roles },
    config.JWT_ACCESS_SECRET,
    { expiresIn: config.JWT_ACCESS_TTL, issuer: "esportsiq-india" }
  );
}

function issueRefreshToken(userId) {
  const rawToken = crypto.randomBytes(48).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 86400_000).toISOString();

  const db = getDb();
  db.prepare(
    "INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
  ).run(crypto.randomUUID(), userId, tokenHash, expiresAt);

  return { rawToken, expiresAt };
}

function getUserRoles(userId) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.name FROM roles r
       INNER JOIN user_roles ur ON ur.role_id = r.id
       WHERE ur.user_id = ?`
    )
    .all(userId);
  return rows.map((r) => r.name);
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: { code: "UNAUTHORIZED", message: "Authentication required" },
    });
  }
  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, {
      issuer: "esportsiq-india",
    });
    req.user = {
      id: payload.sub,
      email: payload.email,
      displayName: payload.name,
      roles: Array.isArray(payload.roles) ? payload.roles : [],
    };
    return next();
  } catch {
    return res.status(401).json({
      error: { code: "TOKEN_INVALID", message: "Access token expired or invalid" },
    });
  }
}

function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    try {
      const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, {
        issuer: "esportsiq-india",
      });
      req.user = {
        id: payload.sub,
        email: payload.email,
        displayName: payload.name,
        roles: Array.isArray(payload.roles) ? payload.roles : [],
      };
    } catch {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}

module.exports = {
  hashPassword,
  verifyPassword,
  hashToken,
  signAccessToken,
  issueRefreshToken,
  getUserRoles,
  authenticate,
  optionalAuth,
};
