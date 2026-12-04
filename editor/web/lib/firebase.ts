import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

/**
 * Client-Konfiguration für Firebase.
 * Werte aus Firebase Console → Projekteinstellungen → Web-App.
 */
function firebaseWebConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID ?? "",
  };
}

let cachedApp: FirebaseApp | null | undefined;
let cachedAuth: Auth | null | undefined;
let cachedStorage: FirebaseStorage | null | undefined;

/** Null wenn NEXT_PUBLIC_FIREBASE_* nicht gesetzt (nur Tile-Details ohne Firestore). */
export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp !== undefined) return cachedApp;
  const cfg = firebaseWebConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    cachedApp = null;
    return null;
  }
  cachedApp = getApps().length ? getApp() : initializeApp(cfg);
  return cachedApp;
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  return app ? getFirestore(app) : null;
}

/** Null wenn Storage-Bucket fehlt (z. B. Zwischenablage-Dateiupload). */
export function getFirebaseStorage(): FirebaseStorage | null {
  if (cachedStorage !== undefined) return cachedStorage;
  const app = getFirebaseApp();
  const cfg = firebaseWebConfig();
  if (!app || !cfg.storageBucket) {
    cachedStorage = null;
    return null;
  }
  cachedStorage = getStorage(app);
  return cachedStorage;
}

/** Null wenn Firebase nicht konfiguriert (Auth / Firestore Client). */
export function getFirebaseAuth(): Auth | null {
  if (cachedAuth !== undefined) return cachedAuth;
  const app = getFirebaseApp();
  if (!app) {
    cachedAuth = null;
    return null;
  }
  cachedAuth = getAuth(app);
  return cachedAuth;
}
