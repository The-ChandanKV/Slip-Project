import { Router, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config';
import prisma from '../config/prisma';
import { AuthRequest } from '../types';
import { sendSuccess, sendError } from '../utils/response';

const router = Router();

// ─── Validation schemas ──────────────────────────────────────────────────────

const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

// ─── POST /api/v1/auth/login ─────────────────────────────────────────────────

router.post('/login', async (req: AuthRequest, res: Response) => {
  try {
    // Validate input
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.errors[0].message, 422);
    }

    const { email, password } = parsed.data;

    // Find user with role and org
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        role: true,
        organisation: true,
      },
    });

    if (!user) {
      return sendError(res, 'Invalid email or password', 401);
    }

    if (!user.isActive) {
      return sendError(res, 'Account is deactivated', 401);
    }

    // Verify password
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return sendError(res, 'Invalid email or password', 401);
    }

    // Generate access token (15min)
    const accessToken = jwt.sign(
      { userId: user.id },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    // Generate refresh token (7 days)
    const refreshToken = jwt.sign(
      { userId: user.id },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn }
    );

    // Set refresh token in httpOnly cookie
    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: '/',
    });

    // Also set access token in httpOnly cookie (for cookie-based auth)
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000, // 15 minutes
      path: '/',
    });

    return sendSuccess(res, {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: {
          id: user.role.id,
          name: user.role.name,
          type: user.role.type,
          permissions: user.role.permissions,
        },
        organisation: {
          id: user.organisation.id,
          name: user.organisation.name,
          type: user.organisation.type,
        },
      },
    });
  } catch (err) {
    console.error('[Auth Login Error]', err);
    return sendError(res, 'Internal server error', 500);
  }
});

// ─── POST /api/v1/auth/refresh ───────────────────────────────────────────────

router.post('/refresh', async (req: AuthRequest, res: Response) => {
  try {
    const refreshToken = req.cookies?.refresh_token;
    if (!refreshToken) {
      return sendError(res, 'Refresh token not found', 401);
    }

    let decoded: { userId: string };
    try {
      decoded = jwt.verify(refreshToken, config.jwt.refreshSecret) as { userId: string };
    } catch {
      return sendError(res, 'Invalid or expired refresh token', 401);
    }

    // Verify user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { role: true, organisation: true },
    });

    if (!user || !user.isActive) {
      return sendError(res, 'User not found or deactivated', 401);
    }

    // Generate new access token
    const accessToken = jwt.sign(
      { userId: user.id },
      config.jwt.accessSecret,
      { expiresIn: config.jwt.accessExpiresIn }
    );

    // Set new access token cookie
    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    return sendSuccess(res, {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: {
          id: user.role.id,
          name: user.role.name,
          type: user.role.type,
          permissions: user.role.permissions,
        },
        organisation: {
          id: user.organisation.id,
          name: user.organisation.name,
          type: user.organisation.type,
        },
      },
    });
  } catch (err) {
    console.error('[Auth Refresh Error]', err);
    return sendError(res, 'Internal server error', 500);
  }
});

// ─── POST /api/v1/auth/logout ────────────────────────────────────────────────

router.post('/logout', (_req: AuthRequest, res: Response) => {
  res.clearCookie('refresh_token', { path: '/' });
  res.clearCookie('access_token', { path: '/' });
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export default router;
