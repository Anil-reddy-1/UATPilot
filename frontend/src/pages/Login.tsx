import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import { useAuth } from "../context/AuthContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, CheckCircle2, Zap, Users, Sparkles } from "lucide-react";

const FEATURES = [
  {
    icon: Sparkles,
    title: "AI-Generated Checklists",
    desc: "Convert BRDs into business-readable UAT tasks instantly",
  },
  {
    icon: CheckCircle2,
    title: "Automated Sign-Off Workflow",
    desc: "AI summaries with a human approval gate for every release",
  },
  {
    icon: Zap,
    title: "Real-Time Progress Tracking",
    desc: "Live dashboards across all stakeholders and releases",
  },
  {
    icon: Users,
    title: "Role-Based Access Control",
    desc: "Business Users, PM/BAs, Owners and Admins — all covered",
  },
];

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { signIn } = useAuth();

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await signIn(email, password);
      navigate("/");
    } catch (err: any) {
      setError(mapFirebaseError(err.code));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError("");
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      navigate("/");
    } catch (err: any) {
      setError(mapFirebaseError(err.code));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* ── Left branding panel ── */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[42%] auth-panel-brand flex-col justify-between p-10 shrink-0">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="UATPilot" className="h-12 w-12 object-contain" />
          <div>
            <p className="text-white font-extrabold text-xl leading-none tracking-tight">UATPilot</p>
            <p className="text-white/45 text-[11px] leading-none mt-1 font-medium uppercase tracking-widest">Test · Track · Trust</p>
          </div>
        </div>

        {/* Hero text */}
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/8 border border-white/12 text-white/70 text-xs font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Enterprise UAT Coordination
          </div>
          <h2 className="text-3xl xl:text-4xl font-bold text-white leading-snug">
            Transform your UAT<br />
            <span className="text-primary">process with AI</span>
          </h2>
          <p className="text-white/55 text-sm leading-relaxed max-w-sm">
            From BRD upload to auditable sign-off — automate stakeholder coordination, track progress in real-time, and ensure compliance at every step.
          </p>
        </div>

        {/* Feature list */}
        <div className="space-y-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex items-start gap-3.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/8 border border-white/10">
                <f.icon className="h-4 w-4 text-primary" />
              </div>
              <div>
                <p className="text-white/90 text-sm font-semibold leading-none">{f.title}</p>
                <p className="text-white/45 text-xs mt-1 leading-snug">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <p className="text-white/25 text-xs">
          © {new Date().getFullYear()} UATPilot. Powered by Google Gemini AI.
        </p>
      </div>

      {/* ── Right form panel ── */}
      <div className="flex-1 flex items-center justify-center bg-background p-6 sm:p-10">
        <div className="w-full max-w-[400px] space-y-7">
          {/* Mobile logo */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <img src="/logo.png" alt="UATPilot" className="h-9 w-9 object-contain" />
            <div>
              <span className="font-extrabold text-base text-foreground leading-none">UATPilot</span>
              <p className="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-wider">Test · Track · Trust</p>
            </div>
          </div>

          {/* Heading */}
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Welcome back</h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Sign in to your UATPilot account to continue
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive">
              <span className="shrink-0 mt-0.5">⚠</span>
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium">Email address</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-10 focus-visible:ring-primary/50"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-sm font-medium">Password</Label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-primary hover:text-primary/80 font-medium transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-10 focus-visible:ring-primary/50"
              />
            </div>

            <Button
              type="submit"
              className="w-full h-10 font-semibold shadow-sm shadow-primary/20 transition-all active:scale-[0.98]"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-3 text-muted-foreground font-medium">
                or continue with
              </span>
            </div>
          </div>

          {/* Google */}
          <Button
            variant="outline"
            type="button"
            className="w-full h-10 font-medium gap-2.5 hover:bg-muted/70 transition-all active:scale-[0.98]"
            onClick={handleGoogleLogin}
            disabled={loading}
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            Continue with Google
          </Button>

          {/* Sign-up link */}
          <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link to="/signup" className="text-primary hover:text-primary/80 font-semibold transition-colors">
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function mapFirebaseError(code: string): string {
  switch (code) {
    case "auth/invalid-email": return "Invalid email address.";
    case "auth/user-disabled": return "This account has been disabled.";
    case "auth/user-not-found": return "No account found with this email.";
    case "auth/wrong-password": return "Incorrect password.";
    case "auth/invalid-credential": return "Invalid email or password.";
    case "auth/too-many-requests": return "Too many failed attempts. Try again later.";
    case "auth/popup-closed-by-user": return "Google sign-in was cancelled.";
    case "auth/unauthorized-domain": return "This domain is not authorized. Add localhost to Firebase Authorized Domains.";
    default: return "An error occurred. Please try again.";
  }
}
