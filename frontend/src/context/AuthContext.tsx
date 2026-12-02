import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut, signInWithEmailAndPassword, type User } from "firebase/auth";
import { auth } from "../firebase";
import { api } from "../utils/api";
import { errorMessage } from "@/lib/errors";

interface BackendProfile {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  role: "business_user" | "pm_ba" | "business_owner" | "admin";
  createdAt: string;
  updatedAt: string;
}

interface AuthContextType {
  // Ergonomic properties (as per Prompt 7 spec)
  user: User | null;
  role: "business_user" | "pm_ba" | "business_owner" | "admin" | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  
  // Additional properties for flexibility
  firebaseUser: User | null;
  profile: BackendProfile | null;
  error: string | null;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<BackendProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        // Sync user to backend, then fetch profile
        try {
          await api.syncUser();
          await fetchProfile();
        } catch (err) {
          setError(errorMessage(err, "Something went wrong."));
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

  const signOut = async () => {
    await firebaseSignOut(auth);
    setProfile(null);
  };

  const refreshProfile = async () => {
    await fetchProfile();
  };

  return (
    <AuthContext.Provider
      value={{
        // Ergonomic API
        user: firebaseUser,
        role: profile?.role || null,
        loading,
        signIn,
        signOut,
        
        // Additional properties
        firebaseUser,
        profile,
        error,
        refreshProfile,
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
