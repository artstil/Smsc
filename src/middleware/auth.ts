import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getUserByUid, isBootstrappedAdminEmail } from '../db/users.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  userRole?: 'admin' | 'member';
  isPrimaryAdmin?: boolean;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;

    const email = decodedToken.email || '';
    const isPrimary = isBootstrappedAdminEmail(email);
    const dbUser = await getUserByUid(decodedToken.uid);
    req.isPrimaryAdmin = isPrimary;
    req.userRole = isPrimary || dbUser?.role === 'admin' ? 'admin' : 'member';

    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized: Missing user session' });
  }
  if (req.userRole !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: Admin access required' });
  }
  next();
};

export const requirePrimaryAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized: Missing user session' });
  }
  if (!req.isPrimaryAdmin) {
    return res.status(403).json({
      error: 'Forbidden: Only the Primary Admin can manage store administrators or system baseline.',
    });
  }
  next();
};
