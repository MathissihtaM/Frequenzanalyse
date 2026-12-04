import admin from "firebase-admin";

let initialized = false;

function initAdmin(): admin.app.App {
  if (admin.apps.length > 0) return admin.app();
  if (initialized) return admin.app();

  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    process.env.GCLOUD_PROJECT;

  if (!projectId) {
    throw new Error("Firebase project id missing for admin SDK");
  }

  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId,
  });
  initialized = true;
  return admin.app();
}

export function getAdminFirestore(): admin.firestore.Firestore {
  return initAdmin().firestore();
}

export function getAdminAuth(): admin.auth.Auth {
  return initAdmin().auth();
}
