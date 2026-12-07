import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';
import {
  fallbackGetOrCreateUser,
  fallbackGetUserByUid,
  fallbackLinkUserToMember,
  fallbackListUsers,
  fallbackUpdateUserRole,
  isPostgresConnectionError,
  isSqlSocketAvailable,
  markPostgresUnavailable,
} from './localFallbackStore.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'ajohnartstil@gmail.com';

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
}

async function runUserQuery<T>(pgFn: () => Promise<T>, fallbackFn: () => T): Promise<T> {
  if (!isSqlSocketAvailable()) {
    return fallbackFn();
  }
  try {
    return await pgFn();
  } catch (error) {
    if (isPostgresConnectionError(error)) {
      markPostgresUnavailable();
      return fallbackFn();
    }
    throw error;
  }
}

export async function getUserByUid(uid: string) {
  try {
    return await runUserQuery(
      async () => {
        const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
        return rows[0] || null;
      },
      () => fallbackGetUserByUid(uid)
    );
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
}) {
  const normalizedEmail = params.email.trim();
  const isBootstrapAdmin = isBootstrappedAdminEmail(normalizedEmail);

  try {
    return await runUserQuery(
      async () => {
        const existingRows = await db
          .select()
          .from(users)
          .where(eq(users.uid, params.uid))
          .limit(1);
        const existing = existingRows[0] || null;
        const nextRole = isBootstrapAdmin
          ? 'admin'
          : existing?.role === 'admin'
          ? 'admin'
          : 'member';

        const result = await db
          .insert(users)
          .values({
            uid: params.uid,
            email: normalizedEmail,
            displayName: params.displayName || normalizedEmail.split('@')[0] || 'User',
            photoUrl: params.photoUrl || '',
            role: nextRole,
            lastLoginAt: new Date(),
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: {
              email: normalizedEmail,
              displayName:
                params.displayName ||
                existing?.displayName ||
                normalizedEmail.split('@')[0] ||
                'User',
              photoUrl: params.photoUrl || existing?.photoUrl || '',
              role: nextRole,
              lastLoginAt: new Date(),
            },
          })
          .returning();

        return result[0];
      },
      () =>
        fallbackGetOrCreateUser({
          uid: params.uid,
          email: normalizedEmail,
          displayName: params.displayName,
          photoUrl: params.photoUrl,
          isBootstrapAdmin,
        })
    );
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function linkUserToMember(uid: string, memberId: string | null) {
  try {
    return await runUserQuery(
      async () => {
        const result = await db
          .update(users)
          .set({ linkedMemberId: memberId })
          .where(eq(users.uid, uid))
          .returning();
        return result[0] || null;
      },
      () => fallbackLinkUserToMember(uid, memberId)
    );
  } catch (error) {
    console.error('Database query failed in linkUserToMember:', error);
    throw new Error('Failed to link seminarian account.', { cause: error });
  }
}

export async function updateUserRole(targetUid: string, role: 'admin' | 'member') {
  try {
    return await runUserQuery(
      async () => {
        const rows = await db.select().from(users).where(eq(users.uid, targetUid)).limit(1);
        const target = rows[0] || null;
        if (!target) return null;
        if (isBootstrappedAdminEmail(target.email) && role !== 'admin') {
          throw new Error('Primary community administrator cannot be demoted.');
        }
        const result = await db
          .update(users)
          .set({ role })
          .where(eq(users.uid, targetUid))
          .returning();
        return result[0] || null;
      },
      () => fallbackUpdateUserRole(targetUid, role, isBootstrappedAdminEmail)
    );
  } catch (error) {
    console.error('Database query failed in updateUserRole:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to update user role.', { cause: error });
  }
}

export async function listUsers() {
  try {
    return await runUserQuery(
      async () => db.select().from(users).orderBy(desc(users.lastLoginAt)),
      () => fallbackListUsers()
    );
  } catch (error) {
    console.error('Database query failed in listUsers:', error);
    throw new Error('Failed to load community users.', { cause: error });
  }
}

