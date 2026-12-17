import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  sendPasswordResetEmail,
  confirmPasswordReset,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, googleProvider, storage } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreService';
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_AVATAR_PATH } from '../constants';
import { AppLanguage, ThemeMode, UserPrivateAccount, UserProfile } from '../types';
import { AppError } from '../utils/appError';

function getInitialPreferredLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem('zakovat_language');
    if (raw === 'uz' || raw === 'ru' || raw === 'en') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'uz';
}

function getInitialPreferredTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem('zakovat_theme');
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

export function validateUsernameFormat(username: string): string | null {
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
    return 'errors.usernameInvalid';
  }
  return null;
}

export async function checkUsernameAvailable(username: string): Promise<boolean> {
  const lower = username.trim().toLowerCase();
  if (lower.length < 3 || lower.length > 24) return false;
  try {
    const snap = await getDoc(doc(db, 'usernames', lower));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${lower}`);
  }
}

async function generateUniqueUsername(seed: string): Promise<string> {
  const cleaned = seed
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 16);
  const base = cleaned.length >= 3 ? cleaned : `scholar_${cleaned || 'user'}`;

  if (await checkUsernameAvailable(base)) {
    return base;
  }
  for (let i = 0; i < 6; i += 1) {
    const candidate = `${base.slice(0, 18)}_${Math.floor(100 + Math.random() * 900)}`;
    if (await checkUsernameAvailable(candidate)) {
      return candidate;
    }
  }
  return `scholar_${Date.now().toString().slice(-6)}`;
}

const inFlightProfilePromises = new Map<string, Promise<UserProfile>>();
let authRequestInFlight = false;
let googleRedirectResultPromise: Promise<string | null> | null = null;
const pendingRegistrationEmails = new Map<
  string,
  { username: string; displayName: string }
>();
const pendingRegistrationSeeds = new Map<
  string,
  { username: string; displayName: string }
>();

function getAuthProvider(firebaseUser: User): 'password' | 'google.com' {
  return firebaseUser.providerData.some((provider) => provider.providerId === 'google.com')
    ? 'google.com'
    : 'password';
}

async function ensurePrivateAccount(firebaseUser: User): Promise<void> {
  const accountRef = doc(db, 'users', firebaseUser.uid, 'private', 'account');
  const snapshot = await getDoc(accountRef);
  const metadata = {
    email: firebaseUser.email || '',
    provider: getAuthProvider(firebaseUser),
    updatedAt: serverTimestamp(),
  };

  if (snapshot.exists()) {
    await setDoc(accountRef, metadata, { merge: true });
    return;
  }

  await setDoc(accountRef, {
    uid: firebaseUser.uid,
    ...metadata,
    favoriteQuestionIds: [],
    soundEnabled: true,
    notificationsEnabled: true,
  });
}

function runAuthRequest<T>(request: () => Promise<T>): Promise<T> {
  if (authRequestInFlight) {
    return Promise.reject(
      new AppError('errors.authRequestInProgress', 'An authentication request is already in progress.')
    );
  }

  authRequestInFlight = true;
  return request().finally(() => {
    authRequestInFlight = false;
  });
}

function validateEmail(email: string): void {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new AppError('errors.invalidEmail', 'Please enter a valid email address.');
  }
}

export async function ensureUserProfile(
  firebaseUser: User,
  preferredUsername?: string,
  preferredDisplayName?: string
): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const registrationSeed = firebaseUser.email
    ? pendingRegistrationEmails.get(firebaseUser.email.toLowerCase())
    : undefined;
  if (registrationSeed && !pendingRegistrationSeeds.has(uid)) {
    pendingRegistrationSeeds.set(uid, registrationSeed);
  }
  if (preferredUsername) {
    pendingRegistrationSeeds.set(uid, {
      username: preferredUsername.trim(),
      displayName: (preferredDisplayName || preferredUsername).trim(),
    });
  }

  const existingPromise = inFlightProfilePromises.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async (): Promise<UserProfile> => {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);

    if (existingSnap.exists()) {
      const profile = existingSnap.data() as UserProfile;
      await ensurePrivateAccount(firebaseUser);
      // Ensure bootstrap admin record exists if verified bootstrap admin logs in
      if (
        firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL &&
        firebaseUser.emailVerified &&
        profile.role !== 'admin'
      ) {
        try {
          await updateDoc(userRef, { role: 'admin', updatedAt: serverTimestamp() });
          await setDoc(doc(db, 'admins', uid), {
            uid,
            email: firebaseUser.email,
            grantedBy: uid,
            createdAt: serverTimestamp(),
          });
          return { ...profile, role: 'admin' };
        } catch {
          return profile;
        }
      }
      return profile;
    }

    const pendingSeed = pendingRegistrationSeeds.get(uid);
    const chosenUsername = preferredUsername?.trim() || pendingSeed?.username;
    const rawSeed =
      chosenUsername ||
      firebaseUser.displayName?.trim() ||
      firebaseUser.email?.split('@')[0] ||
      `player_${uid.slice(0, 6)}`;
    const displayName = (
      preferredDisplayName?.trim() ||
      pendingSeed?.displayName ||
      firebaseUser.displayName?.trim() ||
      chosenUsername ||
      rawSeed
    ).slice(0, 48);
    const photoURL = (firebaseUser.photoURL || DEFAULT_AVATAR_PATH).slice(0, 512);
    const privateAccountRef = doc(db, 'users', uid, 'private', 'account');
    let transactionResult: 'created' | 'existing' | 'username-taken' = 'username-taken';
    try {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const username = chosenUsername || (await generateUniqueUsername(rawSeed));
        const usernameLower = username.toLowerCase();
        const usernameRef = doc(db, 'usernames', usernameLower);
        transactionResult = await runTransaction(db, async (transaction) => {
          const currentProfile = await transaction.get(userRef);
          if (currentProfile.exists()) return 'existing';

          const usernameSnap = await transaction.get(usernameRef);
          const privateAccountSnap = await transaction.get(privateAccountRef);
          if (usernameSnap.exists()) return 'username-taken';

          transaction.set(usernameRef, {
            uid,
            username,
            createdAt: serverTimestamp(),
          });
          transaction.set(userRef, {
            uid,
            username,
            usernameLower,
            displayName,
            photoURL,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            totalGames: 0,
            wins: 0,
            losses: 0,
            draws: 0,
            totalPoints: 0,
            weeklyPoints: 0,
            monthlyPoints: 0,
            rating: 1200,
            level: 1,
            experience: 0,
            achievements: [],
            isOnline: true,
            lastSeen: serverTimestamp(),
            role: 'player',
            isBlocked: false,
            preferredLanguage: getInitialPreferredLanguage(),
            preferredTheme: getInitialPreferredTheme(),
          });

          if (!privateAccountSnap.exists()) {
            transaction.set(privateAccountRef, {
              uid,
              email: firebaseUser.email || '',
              provider: getAuthProvider(firebaseUser),
              favoriteQuestionIds: [],
              soundEnabled: true,
              notificationsEnabled: true,
              updatedAt: serverTimestamp(),
            });
          }
          return 'created';
        });

        if (transactionResult !== 'username-taken' || chosenUsername) break;
      }

      if (transactionResult === 'username-taken') {
        throw new AppError('errors.usernameTaken', 'Could not reserve a unique username.');
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    } finally {
      pendingRegistrationSeeds.delete(uid);
    }

    await ensurePrivateAccount(firebaseUser);

    // Bootstrap admin elevation for verified primary admin email
    if (firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified) {
      try {
        await updateDoc(userRef, { role: 'admin', updatedAt: serverTimestamp() });
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email: firebaseUser.email,
          grantedBy: uid,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal if rules deny non-verified
      }
    }

    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  })();

  inFlightProfilePromises.set(uid, promise);
  try {
    return await promise;
  } finally {
    inFlightProfilePromises.delete(uid);
  }
}

function formatAuthError(error: unknown, fallbackKey: string): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return new AppError(
        'errors.authOperationNotAllowed',
        'Email/Password sign-in is not enabled yet in Firebase Authentication Console.'
      );
    case 'auth/email-already-in-use':
      return new AppError('errors.emailInUse', 'An account with this email address already exists.');
    case 'auth/invalid-email':
      return new AppError('errors.invalidEmail', 'Please enter a valid email address.');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new AppError('errors.invalidCredentials', 'Invalid email or password.');
    case 'auth/user-disabled':
      return new AppError('errors.accountDisabled', 'This account has been disabled.');
    case 'auth/account-exists-with-different-credential':
      return new AppError(
        'errors.accountExistsWithDifferentCredential',
        'An account already exists with this email using a different sign-in method.'
      );
    case 'auth/weak-password':
      return new AppError('errors.weakPassword', 'Password should be at least 6 characters long.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new AppError('errors.popupClosed', 'Google sign-in popup was closed before completing.');
    case 'auth/unauthorized-domain':
      return new AppError(
        'errors.authUnauthorizedDomain',
        'This site is not authorized for Firebase Authentication. Add its domain in Firebase Console.'
      );
    case 'auth/too-many-requests':
      return new AppError('errors.tooManyRequests', 'Too many attempts. Please wait a moment.');
    case 'auth/network-request-failed':
      return new AppError('errors.networkFailed', 'Network error. Check your internet connection.');
    default:
      if (error instanceof AppError) return error;
      return new AppError(fallbackKey, error instanceof Error ? error.message : fallbackKey);
  }
}

export async function registerWithEmail(params: {
  email: string;
  password: string;
  username: string;
  displayName: string;
}): Promise<UserProfile> {
  const err = validateUsernameFormat(params.username);
  if (err) throw new AppError(err, err);
  validateEmail(params.email);
  if (params.password.length < 6) {
    throw new AppError('errors.weakPassword', 'Password should be at least 6 characters long.');
  }

  const available = await checkUsernameAvailable(params.username);
  if (!available) {
    throw new AppError('errors.usernameTaken', 'That username is already taken.');
  }

  return runAuthRequest(async () => {
    const emailKey = params.email.trim().toLowerCase();
    pendingRegistrationEmails.set(emailKey, {
      username: params.username.trim(),
      displayName: (params.displayName.trim() || params.username.trim()).slice(0, 48),
    });
    try {
      const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
      pendingRegistrationSeeds.set(cred.user.uid, {
        username: params.username.trim(),
        displayName: (params.displayName.trim() || params.username.trim()).slice(0, 48),
      });
      await updateProfile(cred.user, {
        displayName: params.displayName.trim() || params.username.trim(),
        photoURL: DEFAULT_AVATAR_PATH,
      });
      return await ensureUserProfile(cred.user, params.username.trim(), params.displayName.trim());
    } catch (error) {
      throw formatAuthError(error, 'errors.registrationFailed');
    } finally {
      pendingRegistrationEmails.delete(emailKey);
    }
  });
}

export async function loginWithEmail(email: string, password: string): Promise<UserProfile> {
  validateEmail(email);
  if (!password) {
    throw new AppError('errors.passwordRequired', 'Please enter your password.');
  }
  return runAuthRequest(async () => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const profile = await ensureUserProfile(cred.user);
      await updatePresence(cred.user.uid, true);
      return profile;
    } catch (error) {
      throw formatAuthError(error, 'errors.signInFailed');
    }
  });
}

export async function loginWithGoogle(redirectTo = '/dashboard'): Promise<UserProfile | null> {
  return runAuthRequest(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await ensureUserProfile(cred.user);
      await updatePresence(cred.user.uid, true);
      return profile;
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/web-storage-unsupported' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          sessionStorage.setItem(
            'zakovat_google_redirect_to',
            redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/dashboard'
          );
        } catch (storageError) {
          console.warn('Could not preserve the post-login route for Google redirect:', storageError);
        }
        try {
          await signInWithRedirect(auth, googleProvider);
          return null;
        } catch (redirectError) {
          throw formatAuthError(redirectError, 'errors.googleSignInFailed');
        }
      }
      if (code === 'auth/operation-not-allowed') {
        throw new AppError(
          'errors.authProviderNotEnabled',
          'Google sign-in is not enabled in Firebase Authentication Console.'
        );
      }
      throw formatAuthError(error, 'errors.googleSignInFailed');
    }
  });
}

export function consumeGoogleRedirectResult(): Promise<string | null> {
  if (!googleRedirectResultPromise) {
    googleRedirectResultPromise = (async () => {
      try {
        const credential = await getRedirectResult(auth);
        if (!credential) return null;
        await ensureUserProfile(credential.user);
        await updatePresence(credential.user.uid, true);
        let redirectTo = '/dashboard';
        try {
          redirectTo =
            sessionStorage.getItem('zakovat_google_redirect_to') || redirectTo;
          sessionStorage.removeItem('zakovat_google_redirect_to');
        } catch (storageError) {
          console.warn('Could not read the post-login route after Google redirect:', storageError);
        }
        return redirectTo;
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 'auth/operation-not-allowed'
        ) {
          throw new AppError(
            'errors.authProviderNotEnabled',
            'Google sign-in is not enabled in Firebase Authentication Console.'
          );
        }
        throw formatAuthError(error, 'errors.googleSignInFailed');
      }
    })();
  }
  return googleRedirectResultPromise;
}

export async function sendForgotPasswordEmail(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error) {
    throw formatAuthError(error, 'errors.resetEmailFailed');
  }
}

export async function confirmResetPassword(oobCode: string, newPassword: string): Promise<void> {
  try {
    await confirmPasswordReset(auth, oobCode, newPassword);
  } catch (error) {
    throw formatAuthError(error, 'errors.resetConfirmFailed');
  }
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new AppError(
      'errors.passwordChangeNeedsEmailAuth',
      'Password updates require an email/password authenticated account.'
    );
  }
  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  } catch (error) {
    throw formatAuthError(error, 'errors.passwordChangeFailed');
  }
}

export async function logoutUser(uid?: string): Promise<void> {
  if (uid) {
    try {
      await updatePresence(uid, false);
    } catch {
      // Ignore presence update failure on signout
    }
  }
  await signOut(auth);
}

export async function updatePresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence update
  }
}

export async function updateUserLanguage(uid: string, language: AppLanguage): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLanguage: language,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking language preference sync
  }
}

export async function updateUserTheme(uid: string, theme: ThemeMode): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredTheme: theme,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking theme preference sync
  }
}

export async function updateUserProfileDetails(
  uid: string,
  currentProfile: UserProfile,
  updates: {
    displayName: string;
    username: string;
    photoURL: string;
  }
): Promise<void> {
  const cleanUsername = updates.username.trim();
  const cleanLower = cleanUsername.toLowerCase();
  const formatErr = validateUsernameFormat(cleanUsername);
  if (formatErr) throw new AppError(formatErr, formatErr);

  const batch = writeBatch(db);
  if (cleanLower !== currentProfile.usernameLower) {
    const available = await checkUsernameAvailable(cleanUsername);
    if (!available) {
      throw new AppError('errors.usernameTaken', 'That username is already taken.');
    }
    batch.delete(doc(db, 'usernames', currentProfile.usernameLower));
    batch.set(doc(db, 'usernames', cleanLower), {
      uid,
      username: cleanUsername,
      createdAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'users', uid), {
    displayName: updates.displayName.trim().slice(0, 48),
    username: cleanUsername,
    usernameLower: cleanLower,
    photoURL: (updates.photoURL.trim() || DEFAULT_AVATAR_PATH).slice(0, 512),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function uploadUserAvatar(uid: string, file: File): Promise<string> {
  if (!storage) {
    throw new AppError('errors.storageNotConfigured', 'Firebase Storage is not configured.');
  }
  if (!file.type.startsWith('image/')) {
    throw new AppError('errors.invalidImageType', 'Please choose a valid image file.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new AppError('errors.avatarTooLarge', 'Avatar image must be smaller than 2 MB.');
  }
  const ext = file.name.split('.').pop() || 'jpg';
  const avatarRef = ref(storage, `avatars/${uid}_${Date.now()}.${ext}`);
  await uploadBytes(avatarRef, file);
  return getDownloadURL(avatarRef);
}

export async function fetchPrivateAccount(uid: string): Promise<UserPrivateAccount | null> {
  const path = `users/${uid}/private/account`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    return snap.exists() ? (snap.data() as UserPrivateAccount) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePrivatePreferences(
  uid: string,
  current: UserPrivateAccount,
  patch: Partial<Pick<UserPrivateAccount, 'favoriteQuestionIds' | 'soundEnabled' | 'notificationsEnabled'>>
): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      ...current,
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchLeaderboardUsers(
  sortField: 'rating' | 'weeklyPoints' | 'monthlyPoints' | 'totalPoints' = 'rating',
  maxLimit = 100
): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      orderBy(sortField, 'desc'),
      limit(maxLimit)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => !u.isBlocked);
  } catch {
    // Fallback query without composite index if needed
    const q = query(collection(db, 'users'), limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => !u.isBlocked)
      .sort((a, b) => (b[sortField] ?? 0) - (a[sortField] ?? 0));
  }
}

export async function fetchAllUsersAdmin(maxLimit = 200): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(maxLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminSetUserBlocked(targetUid: string, isBlocked: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isBlocked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminSetUserRole(
  targetUser: UserProfile,
  newRole: 'player' | 'admin',
  grantedByUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });
    if (newRole === 'admin') {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: `${targetUser.username}@zakovat.admin`,
        grantedBy: grantedByUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', targetUser.uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}
