# Authentication, Authorization and Security
## Authentication
- Passwords: minimum 10 characters, hashed with Argon2id.
- Access token: JWT, 15 minutes, kept in memory (not localStorage).
- Refresh token: random, 7 days, HttpOnly Secure SameSite cookie, stored hashed, rotated on each use.
- Logout and password reset revoke refresh tokens.
- Reset links are single use and expire in 30 minutes.
- Rate limit login and reset; use the same error for wrong email or password.

## Authorization
Enforced on the server. Hidden buttons are not protection.

| Action | Player | Manager | Coach | Organiser | Scout | Admin |
|---|---|---|---|---|---|---|
| Edit own profile | Yes | Yes | Yes | Yes | Yes | Yes |
| Manage own team | No | Yes | No | No | No | Yes |
| View team analytics | Own | Own team | Own team | No | No | Yes |
| Run own tournament | No | No | No | Yes | No | Yes |
| Verify results | No | No | No | No | No | Yes |
| View public profiles | Yes | Yes | Yes | Yes | Yes | Yes |

- Check role AND ownership or membership.
- Organiser and scout roles need admin approval. Admins are created by a server command only.

## Security checklist
- HTTPS, strict CORS list, CSRF protection on cookie endpoints
- Pydantic validation, ORM parameterised queries
- Uploads: JPG/PNG/PDF, 5 MB max, check content, rename, store outside web root
- Secrets in .env, never committed
- Audit log for admin and verification actions
- Dependency updates and backups

## Privacy
Collect the minimum, record consent, allow export and deletion, require parental consent for under-18s, and have a breach response contact.
