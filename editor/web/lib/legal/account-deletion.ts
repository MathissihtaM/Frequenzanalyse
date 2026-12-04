/**
 * Kontolöschung auf der Website (/delete-account), ohne React: dieselbe Logik läuft in der Next-Seite und in der
 * eigenständigen statischen Seite (scripts/build-delete-account-page.mts).
 *
 * Gelöscht werden alle Dokumente der bekannten Sammlungen unter users/{uid}, das Dokument users/{uid}, der Anhang
 * der Zwischenablage in Storage und zuletzt das Firebase-Konto. Firestore lässt Nutzer keine unbekannten Sammlungen
 * auflisten (listCollectionIds und showMissing sind Admin-Operationen), deshalb muss USER_COLLECTIONS jede Sammlung
 * nennen, die Website, Apps oder Push-Dienst unter users/{uid} anlegen; alle liegen eine Ebene tief. Schlägt ein
 * Datenschritt fehl, bleibt das Konto bestehen, damit der Nutzer es erneut versuchen kann.
 */
import {
  GoogleAuthProvider,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";

import type { AccountDeletionCopy } from "@/lib/legal/account-deletion-copy";

/** Sammlungen unter users/{uid}: Website (user-data.ts, Zwischenablage, Verlauf), Apps (Merkliste, Einstellungen) und Push-Dienst (Geräte, Mitteilungen). */
export const USER_COLLECTIONS = [
  "favorites",
  "bookmarks",
  "explorations",
  "maps",
  "dashboard",
  "preferences",
  "clipboard",
  "recent_visits",
  "devices",
  "push",
  "app",
] as const;

export type DeletionTarget = {
  projectId: string;
  storageBucket: string;
  /** Nur für Tests gegen die Firebase-Emulatoren. */
  firestoreBase?: string;
  storageBase?: string;
};

/** Firebase verlangt zum Löschen eine frische Anmeldung; etwas Abstand zu dessen fünf Minuten. */
const RECENT_SIGN_IN_MS = 4 * 60 * 1000;

function authorized(token: string, init: RequestInit = {}): RequestInit {
  return { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } };
}

async function documentNames(base: string, collectionName: string, token: string): Promise<string[]> {
  const names: string[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize: "300", "mask.fieldPaths": "pmNoField" });
    if (pageToken) query.set("pageToken", pageToken);
    const res = await fetch(`${base}${collectionName}?${query}`, authorized(token));
    if (res.status === 404) return names;
    if (!res.ok) throw new Error(`list ${res.status}`);
    const body = (await res.json()) as { documents?: { name: string }[]; nextPageToken?: string };
    names.push(...(body.documents ?? []).map((d) => d.name));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return names;
}

async function deleteDocument(base: string, docName: string, token: string): Promise<void> {
  const res = await fetch(`${base}${docName}`, authorized(token, { method: "DELETE" }));
  if (!res.ok && res.status !== 404) throw new Error(`delete ${res.status}`);
}

/** Löscht alle Daten des Nutzers und danach das Konto. Wirft bei jedem Fehler, das Konto bleibt dann bestehen. */
export async function deleteAccountCompletely(user: User, target: DeletionTarget): Promise<void> {
  const base = target.firestoreBase ?? "https://firestore.googleapis.com/v1/";
  const token = await user.getIdToken(true);
  const root = `projects/${target.projectId}/databases/(default)/documents/users/${user.uid}`;
  for (const id of USER_COLLECTIONS) {
    for (const name of await documentNames(base, `${root}/${id}`, token)) await deleteDocument(base, name, token);
  }
  await deleteDocument(base, root, token);

  const object = encodeURIComponent(`user_clipboard/${user.uid}/attachment`);
  const storageRes = await fetch(`${target.storageBase ?? "https://firebasestorage.googleapis.com/v0/"}b/${target.storageBucket}/o/${object}`, {
    method: "DELETE",
    headers: { Authorization: `Firebase ${token}` },
  });
  if (!storageRes.ok && storageRes.status !== 404) throw new Error(`storage ${storageRes.status}`);

  await deleteUser(user);
}

function signedInRecently(user: User): boolean {
  const last = Date.parse(user.metadata.lastSignInTime ?? "");
  return Number.isFinite(last) && Date.now() - last < RECENT_SIGN_IN_MS;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Styles der Bedienelemente; Farben aus den Token der Website, mit Ersatzwerten für die eigenständige Seite. */
export const ACCOUNT_DELETION_CSS = `
.pm-del{display:flex;flex-direction:column;gap:.75rem;max-width:22rem;margin-top:.25rem}
.pm-del-row{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem}
.pm-del-or{color:var(--fg-subtle,#737373);font-size:.8125rem}
.pm-del-input{width:100%;padding:.5rem .75rem;border:1px solid var(--border-default,#404040);border-radius:.5rem;background:transparent;color:var(--fg-strong,#fafafa);font:inherit}
.pm-del-btn{padding:.5rem .875rem;border:1px solid var(--border-default,#404040);border-radius:.5rem;background:transparent;color:var(--fg-strong,#fafafa);font:inherit;font-weight:500;cursor:pointer}
.pm-del-btn:disabled{opacity:.5;cursor:default}
.pm-del-btn-danger{border-color:#dc2626;background:#dc2626;color:#fff}
.pm-del-muted{color:var(--fg-subtle,#737373);font-size:.8125rem}
.pm-del-user{color:var(--fg-strong,#fafafa);font-weight:500;word-break:break-all}
.pm-del-error{color:#ef4444}
.pm-del-ok{color:var(--fg-strong,#fafafa);font-weight:500}
`;

/** Baut Anmeldung und Lösch-Knopf in `root` auf. Gibt eine Funktion zum Abbauen zurück. */
export function mountAccountDeletion(root: HTMLElement, auth: Auth, copy: AccountDeletionCopy, target: DeletionTarget): () => void {
  let message: { text: string; error: boolean } | null = null;
  let confirming = false;
  let busy = false;
  let done = false;

  const render = (user: User | null) => {
    root.replaceChildren();
    const box = el("div", "pm-del");
    root.append(box);
    const status = () => {
      if (message) box.append(el("p", message.error ? "pm-del-error" : "pm-del-ok", message.text));
    };

    if (done) {
      message = { text: copy.deleted, error: false };
      status();
      return;
    }

    if (!user) {
      const google = el("button", "pm-del-btn", copy.google);
      google.type = "button";
      google.disabled = busy;
      google.onclick = async () => {
        busy = true; message = null; render(null);
        try {
          await signInWithPopup(auth, new GoogleAuthProvider());
        } catch {
          message = { text: copy.signInFailed, error: true };
        }
        busy = false; render(auth.currentUser);
      };
      box.append(google, el("span", "pm-del-or", copy.or));

      const form = el("form", "pm-del");
      const email = el("input", "pm-del-input");
      email.type = "email"; email.autocomplete = "email"; email.placeholder = copy.email; email.required = true;
      email.setAttribute("aria-label", copy.email);
      const password = el("input", "pm-del-input");
      password.type = "password"; password.autocomplete = "current-password"; password.placeholder = copy.password; password.required = true;
      password.setAttribute("aria-label", copy.password);
      const submit = el("button", "pm-del-btn", copy.signIn);
      submit.type = "submit";
      submit.disabled = busy;
      form.append(email, password, submit);
      form.onsubmit = async (event) => {
        event.preventDefault();
        busy = true; message = null; render(null);
        try {
          await signInWithEmailAndPassword(auth, email.value.trim(), password.value);
        } catch {
          message = { text: copy.signInFailed, error: true };
        }
        busy = false; render(auth.currentUser);
      };
      box.append(form);
      status();
      box.append(el("p", "pm-del-muted", copy.appleNote));
      return;
    }

    const who = el("div", "pm-del-row");
    who.append(el("span", "pm-del-user", user.email ?? user.uid));
    const out = el("button", "pm-del-btn", copy.signOut);
    out.type = "button";
    out.disabled = busy;
    out.onclick = () => { confirming = false; message = null; void signOut(auth); };
    who.append(out);
    box.append(who);

    if (!confirming) {
      const del = el("button", "pm-del-btn pm-del-btn-danger", copy.deleteButton);
      del.type = "button";
      del.onclick = async () => {
        message = null;
        if (!signedInRecently(user)) {
          // Ohne frische Anmeldung würde Firebase das Konto nach dem Löschen der Daten nicht entfernen.
          message = { text: copy.reauth, error: true };
          await signOut(auth);
          return;
        }
        confirming = true; render(user);
      };
      box.append(del);
      status();
      return;
    }

    box.append(el("p", "pm-del-user", copy.confirm));
    const row = el("div", "pm-del-row");
    const yes = el("button", "pm-del-btn pm-del-btn-danger", busy ? copy.deleting : copy.confirmYes);
    yes.type = "button";
    yes.disabled = busy;
    yes.onclick = async () => {
      busy = true; message = null; render(user);
      try {
        await deleteAccountCompletely(user, target);
        done = true;
      } catch (error) {
        const code = (error as { code?: string }).code ?? "";
        message = { text: code === "auth/requires-recent-login" ? copy.reauth : copy.deleteFailed, error: true };
        if (code === "auth/requires-recent-login") await signOut(auth).catch(() => undefined);
      }
      busy = false; confirming = false; render(auth.currentUser);
    };
    const no = el("button", "pm-del-btn", copy.cancel);
    no.type = "button";
    no.disabled = busy;
    no.onclick = () => { confirming = false; render(user); };
    row.append(yes, no);
    box.append(row);
    status();
  };

  render(auth.currentUser);
  const unsubscribe = onAuthStateChanged(auth, (user) => {
    if (!busy) render(user);
  });
  return () => { unsubscribe(); root.replaceChildren(); };
}
