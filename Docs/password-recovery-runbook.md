# Administrator Password Recovery Runbook (LBW-60)

**Routes:** `/admin/forgot-password`, `/admin/reset-password`, `POST /api/admin/auth/forgot-password`, `POST /api/admin/auth/reset-password`

---

## 1. Environment & Email Configuration

| Variable | Purpose | Requirement |
|---|---|---|
| `RESEND_API_KEY` | Server-only API key for Resend HTTPS dispatch | Required for automated reset emails |
| `EMAIL_FROM` | Verified sender address (e.g. `Lions Club of Balangoda <noreply@lionsbalangoda.org>`) | Required for Resend |
| `NEXT_PUBLIC_APP_URL` | Trusted public base URL used to build reset links | Must be `https://` in staging/prod |
| `PASSWORD_RESET_EXPIRY_MINUTES` | Reset token lifetime (default `30`) | Optional positive integer |
| `SESSION_REVOCATION_STORE` | Must be `shared` with a persistent store in staging/prod | **Blocker** for production recovery |

---

## 2. Production Readiness & Session Revocation Dependency

`confirmPasswordReset()` calls `revokeAllUserSessions(userId)` (from LBW-38) after updating the password hash. In staging or production (`NODE_ENV=production` or `APP_ENV=staging`), `confirmPasswordReset()` refuses to proceed (`503`) if `isRevocationStoreAvailable()` is `false` (i.e., `SESSION_REVOCATION_STORE !== 'shared'`). **Production password recovery remains blocked until a persistent shared revocation store is wired.**

---

## 3. Manual Administrator-Reset Fallback (When Email Is Unavailable)

If `RESEND_API_KEY` is unconfigured or the email provider is experiencing an outage:

1. **Verify Identity Out-of-Band:** A Super Admin (`ADMIN` role) must verify the requesting officer's identity through an independent trusted channel (in-person or verified club phone call).
2. **Generate a Bcrypt Hash (Work Factor 12):** On a secure administrative workstation (never in browser or shared logs), generate a temporary bcrypt hash using `hashPassword()` from `src/lib/auth/password.ts` (minimum 8 characters, maximum 72 bytes).
3. **Update Database & Invalidate Tokens:** Update `users.password_hash` for the verified `user_id`, mark any pending rows in `password_reset_tokens` as used (`used_at = CURRENT_TIMESTAMP`), and trigger `revokeAllUserSessions(user_id)` (or rotate `NEXTAUTH_SECRET` if emergency global sign-out is required).
4. **Deliver Temporary Credential Securely:** Communicate the temporary password out-of-band (never in plain email or chat logs) and instruct the officer to sign in and rotate it immediately.
