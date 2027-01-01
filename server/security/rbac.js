/**
 * Role-Based Access Control (RBAC) middleware.
 * Enforced strictly on the server; client UI hiding is never treated as security.
 */
function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: { code: "UNAUTHORIZED", message: "Sign in required" },
      });
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      return res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: `Requires one of roles: ${allowedRoles.join(", ")}`,
        },
      });
    }
    return next();
  };
}

function requireOwnerOrRoles(getOwnerUserId, ...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: { code: "UNAUTHORIZED", message: "Sign in required" },
      });
    }
    const hasPrivilegedRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (hasPrivilegedRole) return next();

    const ownerUserId = getOwnerUserId(req);
    if (ownerUserId && ownerUserId === req.user.id) return next();

    return res.status(403).json({
      error: {
        code: "FORBIDDEN",
        message: "You do not have permission to access this resource",
      },
    });
  };
}

module.exports = { requireRoles, requireOwnerOrRoles };
