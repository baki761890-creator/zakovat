import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import appletConfig from '../../firebase-applet-config.json';

interface FirebaseConfigShape {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

function resolveConfig(): FirebaseConfigShape | null {
  const cfg = appletConfig as FirebaseConfigShape;
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const envAppId = import.meta.env.VITE_FIREBASE_APP_ID;
  const hasManualCoreConfig = Boolean(envApiKey || envProjectId || envAppId);

  if (hasManualCoreConfig) {
    if (!envApiKey || !envProjectId || !envAppId) return null;
    return {
      apiKey: envApiKey,
      authDomain:
        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      appId: envAppId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      firestoreDatabaseId: import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)',
    };
  }

  if (
    !cfg?.apiKey ||
    !cfg.projectId ||
    !cfg.appId ||
    cfg.projectId === 'remixed-project-id' ||
    cfg.apiKey === 'YOUR_API_KEY'
  ) {
    return null;
  }

  return {
    ...cfg,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || cfg.authDomain,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || cfg.storageBucket,
    messagingSenderId:
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || cfg.messagingSenderId,
    firestoreDatabaseId:
      import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || cfg.firestoreDatabaseId,
  };
}

const resolvedConfig = resolveConfig();
export const isFirebaseConfigured = Boolean(resolvedConfig);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (resolvedConfig) {
  app = initializeApp(resolvedConfig);
  dbInstance = resolvedConfig.firestoreDatabaseId
    ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
    : getFirestore(app);
  authInstance = getAuth(app);
  storageInstance = getStorage(app);
}

export const firebaseApp = app as FirebaseApp;
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;
export const storage = storageInstance as FirebaseStorage;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
