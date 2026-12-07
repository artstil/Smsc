import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AppUserProfile } from '../types/canteen';
import { getUserRoleFromEmail, isPrimaryAdminEmail } from '../utils/canteenUtils';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: AppUserProfile | null;
  idToken: string | null;
  driveAccessToken: string | null;
  hasDriveToken: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  connectGoogleDrive: () => Promise<string | null>;
  clearDriveToken: () => void;
  signOutUser: () => Promise<void>;
  linkMemberProfile: (memberId: string | null) => Promise<void>;
  getFreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  // Strictly in-memory OAuth access token for Google Drive; never persisted in Web Storage
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const syncServerSession = useCallback(async (user: User, recordLogin: boolean) => {
    const fallbackProfile: AppUserProfile = {
      id: 0,
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'Member',
      photoUrl: user.photoURL || '',
      role: getUserRoleFromEmail(user.email),
      linkedMemberId: null,
    };

    try {
      const token = await user.getIdToken();
      setIdToken(token);
      let res: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          res = await fetch('/api/auth/session', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ recordLogin }),
          });
          break;
        } catch (fetchErr) {
          if (attempt === 1 || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            throw fetchErr;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 700));
        }
      }
      if (res && res.ok) {
        const data = await res.json();
        if (data.user) {
          setProfile(data.user);
          return;
        }
      }
      setProfile(fallbackProfile);
    } catch (err) {
      console.warn('Session sync skipped (offline fallback):', err);
      setProfile(fallbackProfile);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncServerSession(user, false);
      } else {
        setIdToken(null);
        setDriveAccessToken(null);
        setProfile(null);
      }
      setIsLoading(false);
    });
    return () => unsub();
  }, [syncServerSession]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (cred?.accessToken) {
        setDriveAccessToken(cred.accessToken);
      }
      if (result.user) {
        setFirebaseUser(result.user);
        await syncServerSession(result.user, true);
        return true;
      }
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      setAuthError(msg);
      return false;
    }
  };

  const connectGoogleDrive = async (): Promise<string | null> => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = cred?.accessToken || null;
      if (result.user) {
        setFirebaseUser(result.user);
        await syncServerSession(result.user, false);
      }
      if (accessToken) {
        setDriveAccessToken(accessToken);
      } else {
        setAuthError('Google Drive permission was not granted.');
      }
      return accessToken;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Drive connection failed.';
      setAuthError(msg);
      return null;
    }
  };

  const clearDriveToken = useCallback(() => {
    setDriveAccessToken(null);
  }, []);

  const signOutUser = async () => {
    await signOut(auth);
    setIdToken(null);
    setDriveAccessToken(null);
    setProfile(null);
    setFirebaseUser(null);
  };

  const getFreshToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    const token = await auth.currentUser.getIdToken();
    setIdToken(token);
    return token;
  }, []);

  const linkMemberProfile = async (memberId: string | null) => {
    const token = await getFreshToken();
    if (!token) return;
    const res = await fetch('/api/auth/link-member', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ memberId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user) setProfile(data.user);
    }
  };

  const isPrimaryAdmin =
    Boolean(firebaseUser) && isPrimaryAdminEmail(profile?.email || firebaseUser?.email);
  const isAdmin =
    Boolean(firebaseUser) &&
    (profile?.role === 'admin' || isPrimaryAdmin || getUserRoleFromEmail(firebaseUser?.email) === 'admin');

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        idToken,
        driveAccessToken,
        hasDriveToken: Boolean(driveAccessToken),
        isLoading,
        isAdmin,
        isPrimaryAdmin,
        authError,
        signInWithGoogle,
        connectGoogleDrive,
        clearDriveToken,
        signOutUser,
        linkMemberProfile,
        getFreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

