import crypto from 'node:crypto';
import type { NextFunction, Request, Response, Router } from 'express';
import { db } from './db.ts';

export const SESSION_COOKIE_NAME = 'recipedia_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  authMethod?: 'cookie' | 'bearer';
}

function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return resolve(false);
    const keyBuffer = Buffer.from(keyHex, 'hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      if (keyBuffer.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(keyBuffer, derivedKey));
    });
  });
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    req.hostname === 'localhost' ||
    req.hostname === '127.0.0.1';

  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];

  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    req.hostname === 'localhost' ||
    req.hostname === '127.0.0.1';

  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];

  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

function createSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), userId, tokenHash, expiresAt, now.toISOString());

  return rawToken;
}

export function extractSessionToken(req: Request): {
  token: string | null;
  method: 'cookie' | 'bearer' | null;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (bearerToken) return { token: bearerToken, method: 'bearer' };
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, method: 'cookie' };

  return { token: null, method: null };
}

export function resolveUserFromToken(token: string): AuthenticatedUser | null {
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `
      SELECT
        u.id AS id,
        u.email AS email,
        p.name AS name,
        p.created_at AS createdAt,
        p.updated_at AS updatedAt,
        s.expires_at AS expiresAt
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN profiles p ON p.id = u.id
      WHERE s.token_hash = ?
    `
    )
    .get(tokenHash) as
    | (AuthenticatedUser & { expiresAt: string })
    | undefined;

  if (!row) return null;

  if (new Date(row.expiresAt).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isOriginTrustedForCookieMutation(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const expectedHost =
      (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export function attachOptionalUser(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): void {
  const { token, method } = extractSessionToken(req);
  if (token && method) {
    const user = resolveUserFromToken(token);
    if (user) {
      req.user = user;
      req.authMethod = method;
    }
  }
  next();
}

export function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  const { token, method } = extractSessionToken(req);
  if (!token || !method) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const user = resolveUserFromToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (method === 'cookie' && isMutation && !isOriginTrustedForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-origin state-changing request rejected.' });
    return;
  }

  req.user = user;
  req.authMethod = method;
  next();
}

export function registerAuthRoutes(router: Router): void {
  router.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!name || name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Please enter your name (2 to 80 characters).' });
        return;
      }

      if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      if (!password || password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters long.' });
        return;
      }

      const existing = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(emailRaw) as { id: string } | undefined;

      if (existing) {
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }

      const userId = crypto.randomUUID();
      const now = new Date().toISOString();
      const passwordHash = await hashPassword(password);

      db.exec('BEGIN');
      try {
        db.prepare(
          `INSERT INTO users (id, email, password_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`
        ).run(userId, emailRaw, passwordHash, now, now);

        db.prepare(
          `INSERT INTO profiles (id, name, created_at, updated_at)
           VALUES (?, ?, ?, ?)`
        ).run(userId, name, now, now);

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        throw txErr;
      }

      const token = createSession(userId);
      setSessionCookie(req, res, token);

      res.status(201).json({
        user: {
          id: userId,
          email: emailRaw,
          name,
          createdAt: now,
          updatedAt: now,
        },
        token,
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Unable to complete registration. Please try again.' });
    }
  });

  router.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!emailRaw || !password) {
        res.status(400).json({ error: 'Email address and password are required.' });
        return;
      }

      const row = db
        .prepare(
          `SELECT u.id, u.email, u.password_hash, p.name, p.created_at, p.updated_at
           FROM users u
           JOIN profiles p ON p.id = u.id
           WHERE u.email = ?`
        )
        .get(emailRaw) as
        | {
            id: string;
            email: string;
            password_hash: string;
            name: string;
            created_at: string;
            updated_at: string;
          }
        | undefined;

      if (!row || !(await verifyPassword(password, row.password_hash))) {
        res.status(401).json({ error: 'Invalid email address or password.' });
        return;
      }

      const token = createSession(row.id);
      setSessionCookie(req, res, token);

      res.json({
        user: {
          id: row.id,
          email: row.email,
          name: row.name,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
        token,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
    }
  });

  router.post('/api/auth/logout', (req: AuthRequest, res: Response) => {
    const { token } = extractSessionToken(req);
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(token));
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/api/auth/me', (req: AuthRequest, res: Response) => {
    const { token } = extractSessionToken(req);
    if (!token) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    const user = resolveUserFromToken(token);
    if (!user) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    res.json({ user });
  });

  router.patch('/api/auth/profile', requireAuth, (req: AuthRequest, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter a display name (2 to 80 characters).' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE profiles SET name = ?, updated_at = ? WHERE id = ?').run(
      name,
      now,
      req.user!.id
    );

    res.json({
      user: {
        ...req.user!,
        name,
        updatedAt: now,
      },
    });
  });

  router.delete('/api/auth/account', requireAuth, (req: AuthRequest, res: Response) => {
    const userId = req.user!.id;
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });
}
