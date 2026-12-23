import { isPlaceholderSecret, validateAuthSigningSecret } from './auth/secrets.ts';
import { isSharedRevocationConfigured } from './auth/revocation.ts';

export type TargetEnvironment = 'development' | 'test' | 'staging' | 'production';

export interface EnvCheckFinding {
  code: string;
  severity: 'error' | 'warning' | 'info';
  category:
    | 'auth'
    | 'url'
    | 'environment'
    | 'media'
    | 'email'
    | 'proxy'
    | 'database'
    | 'revocation'
    | 'rate-limit';
  variable?: string;
  message: string;
}

export interface EnvCheckResult {
  environment: TargetEnvironment;
  valid: boolean;
  errors: EnvCheckFinding[];
  warnings: EnvCheckFinding[];
  info: EnvCheckFinding[];
}

function isValidUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

function isPositiveIntegerString(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim());
}

export function resolveTargetEnvironment(
  env: Record<string, string | undefined>
): TargetEnvironment {
  const appEnv = env.APP_ENV?.trim().toLowerCase();
  if (appEnv === 'staging') return 'staging';
  if (appEnv === 'production') return 'production';
  if (env.NODE_ENV === 'production') return 'production';
  if (env.NODE_ENV === 'test') return 'test';
  return 'development';
}

/**
 * Validates environment configuration without ever returning or logging secret values.
 */
export function validateEnvironment(
  env: Record<string, string | undefined> = process.env,
  options: { sharedRevocationStoreAvailable?: boolean } = {}
): EnvCheckResult {
  const environment = resolveTargetEnvironment(env);
  const isStrict = environment === 'staging' || environment === 'production';

  const errors: EnvCheckFinding[] = [];
  const warnings: EnvCheckFinding[] = [];
  const info: EnvCheckFinding[] = [];

  // 1. Environment consistency checks
  const appEnv = env.APP_ENV?.trim().toLowerCase();
  const publicAppEnv = env.NEXT_PUBLIC_APP_ENV?.trim().toLowerCase();

  if (appEnv && !['development', 'test', 'staging', 'production'].includes(appEnv)) {
    errors.push({
      code: 'INVALID_APP_ENV',
      severity: 'error',
      category: 'environment',
      variable: 'APP_ENV',
      message: 'APP_ENV must be one of: development, test, staging, production.',
    });
  }

  if (publicAppEnv && !['development', 'test', 'staging', 'production'].includes(publicAppEnv)) {
    errors.push({
      code: 'INVALID_PUBLIC_APP_ENV',
      severity: 'error',
      category: 'environment',
      variable: 'NEXT_PUBLIC_APP_ENV',
      message: 'NEXT_PUBLIC_APP_ENV must be one of: development, test, staging, production.',
    });
  }

  if (appEnv && publicAppEnv && appEnv !== publicAppEnv) {
    errors.push({
      code: 'ENV_MISMATCH',
      severity: 'error',
      category: 'environment',
      message: 'APP_ENV and NEXT_PUBLIC_APP_ENV do not match.',
    });
  }

  if (appEnv === 'staging' && env.NODE_ENV !== 'production') {
    warnings.push({
      code: 'STAGING_NODE_ENV',
      severity: 'warning',
      category: 'environment',
      variable: 'NODE_ENV',
      message: 'Staging deployments should run with NODE_ENV=production and APP_ENV=staging.',
    });
  }

  // 2. Authentication signing secret (NEXTAUTH_SECRET)
  const authCheck = validateAuthSigningSecret(env.NEXTAUTH_SECRET);
  if (!authCheck.valid) {
    errors.push({
      code: 'INVALID_AUTH_SECRET',
      severity: 'error',
      category: 'auth',
      variable: 'NEXTAUTH_SECRET',
      message: authCheck.reason || 'NEXTAUTH_SECRET is missing or invalid.',
    });
  }

  if (isStrict && env.ALLOW_DEV_MOCK_AUTH?.trim().toLowerCase() === 'true') {
    errors.push({
      code: 'UNSAFE_DEV_MOCK_AUTH',
      severity: 'error',
      category: 'auth',
      variable: 'ALLOW_DEV_MOCK_AUTH',
      message: 'ALLOW_DEV_MOCK_AUTH must not be enabled in staging or production.',
    });
  }

  // 3. Public URL & HTTPS enforcement
  const appUrl = env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl) {
    if (isStrict) {
      errors.push({
        code: 'MISSING_APP_URL',
        severity: 'error',
        category: 'url',
        variable: 'NEXT_PUBLIC_APP_URL',
        message: 'NEXT_PUBLIC_APP_URL is required in staging and production.',
      });
    } else {
      warnings.push({
        code: 'MISSING_APP_URL',
        severity: 'warning',
        category: 'url',
        variable: 'NEXT_PUBLIC_APP_URL',
        message: 'NEXT_PUBLIC_APP_URL is unset; defaulting to request host in local development.',
      });
    }
  } else if (!isValidUrl(appUrl)) {
    errors.push({
      code: 'INVALID_APP_URL',
      severity: 'error',
      category: 'url',
      variable: 'NEXT_PUBLIC_APP_URL',
      message: 'NEXT_PUBLIC_APP_URL must be a valid http:// or https:// URL.',
    });
  } else if (isStrict) {
    const parsed = new URL(appUrl);
    if (parsed.protocol !== 'https:') {
      errors.push({
        code: 'INSECURE_APP_URL',
        severity: 'error',
        category: 'url',
        variable: 'NEXT_PUBLIC_APP_URL',
        message: 'NEXT_PUBLIC_APP_URL must use https:// in staging and production.',
      });
    }
    if (isLocalHostname(parsed.hostname)) {
      errors.push({
        code: 'LOCALHOST_APP_URL',
        severity: 'error',
        category: 'url',
        variable: 'NEXT_PUBLIC_APP_URL',
        message: 'NEXT_PUBLIC_APP_URL must not point to localhost in staging or production.',
      });
    }
  }

  const nextAuthUrl = env.NEXTAUTH_URL?.trim();
  if (nextAuthUrl) {
    if (!isValidUrl(nextAuthUrl)) {
      errors.push({
        code: 'INVALID_NEXTAUTH_URL',
        severity: 'error',
        category: 'url',
        variable: 'NEXTAUTH_URL',
        message: 'NEXTAUTH_URL must be a valid http:// or https:// URL.',
      });
    } else if (isStrict && new URL(nextAuthUrl).protocol !== 'https:') {
      errors.push({
        code: 'INSECURE_NEXTAUTH_URL',
        severity: 'error',
        category: 'url',
        variable: 'NEXTAUTH_URL',
        message: 'NEXTAUTH_URL must use https:// in staging and production.',
      });
    }
  }

  // 4. Persistent Session Revocation (LBW-38 / LBW-60)
  const sharedRevocationAvailable =
    options.sharedRevocationStoreAvailable ?? isSharedRevocationConfigured();

  if (isStrict && !sharedRevocationAvailable) {
    errors.push({
      code: 'PERSISTENT_REVOCATION_UNAVAILABLE',
      severity: 'error',
      category: 'revocation',
      variable: 'SESSION_REVOCATION_STORE',
      message:
        'Persistent shared session revocation store adapter is not registered (unresolved deployment blocker for LBW-38 and LBW-60; SESSION_REVOCATION_STORE=shared alone is insufficient).',
    });
  }

  // 5. Cloudinary media storage
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const cloudKey = env.CLOUDINARY_API_KEY?.trim() || '';
  const cloudSecret = env.CLOUDINARY_API_SECRET?.trim() || '';
  const cloudVarsPresent = [cloudName, cloudKey, cloudSecret].filter(Boolean).length;

  if (cloudVarsPresent > 0 && cloudVarsPresent < 3) {
    errors.push({
      code: 'PARTIAL_CLOUDINARY_CONFIG',
      severity: 'error',
      category: 'media',
      message:
        'Partial Cloudinary configuration detected; CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must all be set together.',
    });
  } else if (cloudSecret && isPlaceholderSecret(cloudSecret)) {
    errors.push({
      code: 'PLACEHOLDER_CLOUDINARY_SECRET',
      severity: 'error',
      category: 'media',
      variable: 'CLOUDINARY_API_SECRET',
      message: 'CLOUDINARY_API_SECRET uses an insecure placeholder value.',
    });
  } else if (cloudVarsPresent === 0) {
    const finding: EnvCheckFinding = {
      code: 'MISSING_CLOUDINARY_CONFIG',
      severity: isStrict ? 'error' : 'warning',
      category: 'media',
      message:
        'Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are not configured; media uploads will fail in production.',
    };
    if (isStrict) errors.push(finding);
    else warnings.push(finding);
  }

  // 6. Email delivery (Resend active provider; SMTP_* not required)
  const resendKey = env.RESEND_API_KEY?.trim() || '';
  const emailFrom = env.EMAIL_FROM?.trim() || '';

  if (resendKey && isPlaceholderSecret(resendKey)) {
    errors.push({
      code: 'PLACEHOLDER_RESEND_API_KEY',
      severity: 'error',
      category: 'email',
      variable: 'RESEND_API_KEY',
      message: 'RESEND_API_KEY uses an insecure placeholder value.',
    });
  } else if (!resendKey) {
    const finding: EnvCheckFinding = {
      code: 'MISSING_RESEND_API_KEY',
      severity: isStrict ? 'error' : 'warning',
      category: 'email',
      variable: 'RESEND_API_KEY',
      message:
        'RESEND_API_KEY is not configured; automated password recovery (LBW-60) and transactional emails will be unavailable.',
    };
    if (isStrict) errors.push(finding);
    else warnings.push(finding);
  }

  if (resendKey && !emailFrom) {
    warnings.push({
      code: 'MISSING_EMAIL_FROM',
      severity: 'warning',
      category: 'email',
      variable: 'EMAIL_FROM',
      message:
        'EMAIL_FROM is unset; defaulting to Lions Club of Balangoda <noreply@lionsbalangoda.org>.',
    });
  }

  // 7. Trusted Proxy & Rate Limiting
  const trustProxy = env.TRUST_PROXY?.trim().toLowerCase();
  if (trustProxy && trustProxy !== 'true' && trustProxy !== 'false') {
    errors.push({
      code: 'INVALID_TRUST_PROXY',
      severity: 'error',
      category: 'proxy',
      variable: 'TRUST_PROXY',
      message: 'TRUST_PROXY must be "true" or "false" when set.',
    });
  }

  if (isStrict && trustProxy !== 'true') {
    warnings.push({
      code: 'PROXY_TRUST_UNCONFIGURED',
      severity: 'warning',
      category: 'proxy',
      variable: 'TRUST_PROXY',
      message:
        'TRUST_PROXY is not set to "true"; if deployed behind a reverse proxy/CDN, client IP rate limiting and X-Forwarded-Proto HTTPS detection will not read forwarded headers.',
    });
  }

  const proxyHops = env.TRUSTED_PROXY_HOPS?.trim();
  if (proxyHops && !isPositiveIntegerString(proxyHops)) {
    errors.push({
      code: 'INVALID_TRUSTED_PROXY_HOPS',
      severity: 'error',
      category: 'proxy',
      variable: 'TRUSTED_PROXY_HOPS',
      message: 'TRUSTED_PROXY_HOPS must be a positive integer.',
    });
  }

  for (const rateVar of [
    'RATE_LIMIT_MAX_REQUESTS',
    'RATE_LIMIT_WINDOW_MS',
    'RATE_LIMIT_MAX_ENTRIES',
    'LOGIN_RATE_LIMIT_MAX_ATTEMPTS',
    'LOGIN_RATE_LIMIT_WINDOW_MS',
    'LOGIN_RATE_LIMIT_MAX_ENTRIES',
    'PASSWORD_RESET_EXPIRY_MINUTES',
  ]) {
    const val = env[rateVar]?.trim();
    if (val && !isPositiveIntegerString(val)) {
      errors.push({
        code: 'INVALID_NUMERIC_CONFIG',
        severity: 'error',
        category: 'rate-limit',
        variable: rateVar,
        message: `${rateVar} must be a positive integer.`,
      });
    }
  }

  // 8. Database architecture transparency
  const databaseUrl = env.DATABASE_URL?.trim();
  if (databaseUrl) {
    if (!/^(?:postgres(?:ql)?|mysql):\/\/.+/.test(databaseUrl)) {
      errors.push({
        code: 'INVALID_DATABASE_URL',
        severity: 'error',
        category: 'database',
        variable: 'DATABASE_URL',
        message: 'DATABASE_URL must be a valid PostgreSQL or MySQL connection URI.',
      });
    } else if (isPlaceholderSecret(databaseUrl)) {
      errors.push({
        code: 'PLACEHOLDER_DATABASE_URL',
        severity: 'error',
        category: 'database',
        variable: 'DATABASE_URL',
        message: 'DATABASE_URL contains an insecure placeholder value.',
      });
    }
  }

  info.push({
    code: 'SQLITE_RUNTIME_NOTE',
    severity: 'info',
    category: 'database',
    message:
      'Next.js App Router API routes currently use local SQLite (.data/portal.sqlite), not DATABASE_URL. Multi-instance/serverless production persistence requires LBW-72 database migration.',
  });

  return {
    environment,
    valid: errors.length === 0,
    errors,
    warnings,
    info,
  };
}
