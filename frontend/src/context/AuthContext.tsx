import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut as firebaseSignOut,
  signInWithEmailAndPassword,
  updateProfile as firebaseUpdateProfile,
  type User,
} from "firebase/auth";
import { auth } from "../firebase";
import { api } from "../utils/api";
import { errorMessage } from "@/lib/errors";

export interface BackendProfile {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  role: "business_user" | "pm_ba" | "business_owner" | "admin";
  createdAt: string;
  updatedAt: string;
}

const LEGACY_PLACEHOLDER_NAMES = new Set(["User", "UATPilot User"]);

export function isPlaceholderName(name: string | null | undefined): boolean {
  const trimmed = name?.trim() ?? "";
  return trimmed.length === 0 || LEGACY_PLACEHOLDER_NAMES.has(trimmed);
}

export function needsDisplayName(profile: BackendProfile | null | undefined): boolean {
  if (!profile) return false;
  return isPlaceholderName(profile.displayName);
}

export function displayNameOf(profile: Pick<BackendProfile, "displayName" | "email"> | null | undefined, fallback = "Account"): string {
  if (!profile) return fallback;
  if (!isPlaceholderName(profile.displayName)) {
    return profile.displayName!.trim();
  }
  return profile.email?.split("@")[0] || profile.email || fallback;
}

interface AuthContextType {
  // Ergonomic properties (as per Prompt 7 spec)
  user: User | null;
  role: "business_user" | "pm_ba" | "business_owner" | "admin" | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (displayName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;

  // Additional properties for flexibility
  firebaseUser: User | null;
  profile: BackendProfile | null;
  error: string | null;
  refreshProfile: () => Promise<void>;
  updateMyProfile: (displayName: string) => Promise<BackendProfile>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<BackendProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const skipAuthSyncRef = useRef(false);

  const fetchProfile = async () => {
    try {
      setError(null);
      const data = await api.getMe();
      setProfile(data.data);
    } catch (err) {
      setError(errorMessage(err, "Something went wrong."));
      setProfile(null);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        if (!skipAuthSyncRef.current) {
          // Sync user to backend, then fetch profile
          try {
            await api.syncUser();
            await fetchProfile();
          } catch (err) {
            setError(errorMessage(err, "Something went wrong."));
          }
        }
      } else {
        setProfile(null);
        setError(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const signIn = async (email: string, password: string) => {
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      // onAuthStateChanged will trigger profile sync automatically
    } catch (err) {
      setError(errorMessage(err, "Something went wrong."));
      throw err;
    }
  };

  const signUp = async (displayName: string, email: string, password: string) => {
    const trimmedName = displayName.trim();
    setError(null);
    skipAuthSyncRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await firebaseUpdateProfile(cred.user, { displayName: trimmedName });
      await cred.user.getIdToken(true);
      const res = await api.syncUser({ displayName: trimmedName });
      setProfile(res.data);
    } catch (err) {
      if (auth.currentUser) {
        setError(errorMessage(err, "Something went wrong."));
      }
      throw err;
    } finally {
      skipAuthSyncRef.current = false;
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setProfile(null);
  };

  const refreshProfile = async () => {
    await fetchProfile();
  };

  const updateMyProfile = async (displayName: string): Promise<BackendProfile> => {
    const trimmedName = displayName.trim();
    const res = await api.updateMyProfile({ displayName: trimmedName });
    if (auth.currentUser) {
      await firebaseUpdateProfile(auth.currentUser, { displayName: trimmedName }).catch(() => {});
      await auth.currentUser.getIdToken(true).catch(() => {});
    }
    setProfile(res.data);
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{
        // Ergonomic API
        user: firebaseUser,
        role: profile?.role || null,
        loading,
        signIn,
        signUp,
        signOut,

        // Additional properties
        firebaseUser,
        profile,
        error,
        refreshProfile,
        updateMyProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
