import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import {
  ensureUserProfile,
  fetchPrivateAccount,
  logoutUser,
  updatePresence,
} from '../services/authService';
import { reportFirestoreError, OperationType } from '../services/firestoreService';
import { setSentryUserContext } from '../services/sentryService';
import { recordErrorReport } from '../services/monitoringService';
import { BOOTSTRAP_ADMIN_EMAIL } from '../constants';
import { UserPrivateAccount, UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateAccount: UserPrivateAccount | null;
  authReady: boolean;
  isAdmin: boolean;
  isBlocked: boolean;
  refreshPrivateAccount: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  privateAccount: null,
  authReady: false,
  isAdmin: false,
  isBlocked: false,
  refreshPrivateAccount: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    let authChangeId = 0;
    let previousUid: string | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      const currentAuthChangeId = ++authChangeId;
      setFirebaseUser(user);
      setAuthReady(false);
      setSentryUserContext(user?.uid || null);
      if (!user || previousUid !== user.uid) {
        setProfile(null);
        setPrivateAccount(null);
        setIsAdminDoc(false);
      }
      previousUid = user?.uid || null;
      if (!user) {
        setAuthReady(true);
        return;
      }

      try {
        await ensureUserProfile(user);
        const priv = await fetchPrivateAccount(user.uid);
        if (currentAuthChangeId !== authChangeId) return;
        await updatePresence(user.uid, true);
        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          if (currentAuthChangeId === authChangeId) {
            setIsAdminDoc(adminSnap.exists());
          }
        } catch {
          if (currentAuthChangeId === authChangeId) {
            setIsAdminDoc(false);
          }
        }
        if (currentAuthChangeId === authChangeId) {
          setPrivateAccount(priv);
        }
      } catch (err) {
        console.error('Auth initialization warning:', err);
        void recordErrorReport({
          source: 'firebase_auth',
          error: err,
          errorCode: 'auth_init_warning',
          severity: 'WARN',
        });
      } finally {
        if (currentAuthChangeId === authChangeId) {
          setAuthReady(true);
        }
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Subscribe to live profile updates once authenticated
  useEffect(() => {
    if (!isFirebaseConfigured || !authReady || !firebaseUser?.uid) return;
    const uid = firebaseUser.uid;
    const path = `users/${uid}`;
    const unsubscribeProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        reportFirestoreError(error, OperationType.GET, path);
      }
    );

    const handleBeforeUnload = () => {
      void updatePresence(uid, false);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      unsubscribeProfile();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [authReady, firebaseUser?.uid]);

  const refreshPrivateAccount = async () => {
    if (!firebaseUser?.uid) return;
    const priv = await fetchPrivateAccount(firebaseUser.uid);
    setPrivateAccount(priv);
  };

  const signOut = async () => {
    await logoutUser(firebaseUser?.uid);
  };

  const isBootstrapAdmin =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email === BOOTSTRAP_ADMIN_EMAIL;
  const isAdmin = Boolean(isBootstrapAdmin || isAdminDoc || profile?.role === 'admin');
  const isBlocked = Boolean(profile?.isBlocked);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        privateAccount,
        authReady,
        isAdmin,
        isBlocked,
        refreshPrivateAccount,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
