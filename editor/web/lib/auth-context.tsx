"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase";
import { translate } from "@/lib/i18n/translate";
import { getClientLocale } from "@/lib/i18n/get-client-locale";
import { trackEvent } from "@/lib/analytics";

type AuthContextValue = {
  user: FirebaseUser | null;
  loading: boolean;
  /** true wenn die Client-Anmelde-Infrastruktur fehlt. */
  configured: boolean;
  resetPassword: (email: string) => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Fallback for static export prerender / SSR where Provider context can be missing briefly. */
const AUTH_FALLBACK: AuthContextValue = {
  user: null,
  loading: true,
  configured: false,
  resetPassword: async () => {
    throw new Error(translate("common.authUnavailable", getClientLocale()));
  },
  signInEmail: async () => {
    throw new Error(translate("common.authUnavailable", getClientLocale()));
  },
  signUpEmail: async () => {
    throw new Error(translate("common.authUnavailable", getClientLocale()));
  },
  signInGoogle: async () => {
    throw new Error(translate("common.authUnavailable", getClientLocale()));
  },
  signOut: async () => {},
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = useMemo(() => getFirebaseAuth(), []);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState<boolean>(!!auth);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, [auth]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      if (!auth) throw new Error(translate("common.authNotConfigured", getClientLocale()));
      await signInWithEmailAndPassword(auth, email, password);
    },
    [auth]
  );

  const resetPassword = useCallback(async (email: string) => {
    if (!auth) throw new Error(translate("common.authNotConfigured", getClientLocale()));
    auth.languageCode = getClientLocale();
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      // Older Firebase configurations may explicitly reject unknown addresses.
      if (err instanceof Error && "code" in err && err.code === "auth/user-not-found") return;
      throw err;
    }
  }, [auth]);

  const signUpEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      if (!auth) throw new Error(translate("common.authNotConfigured", getClientLocale()));
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName && displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
    },
    [auth]
  );

  const signInGoogle = useCallback(async () => {
    if (!auth) throw new Error(translate("common.authNotConfigured", getClientLocale()));
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, [auth]);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await fbSignOut(auth);
    void trackEvent({ name: "auth_logout" });
  }, [auth]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      configured: !!auth,
      resetPassword,
      signInEmail,
      signUpEmail,
      signInGoogle,
      signOut,
    }),
    [user, loading, auth, resetPassword, signInEmail, signUpEmail, signInGoogle, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  return ctx ?? AUTH_FALLBACK;
}
