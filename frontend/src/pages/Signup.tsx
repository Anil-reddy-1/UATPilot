import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, ShieldCheck, CheckCircle2, Eye, EyeOff } from "lucide-react";

const BENEFITS = [
  "AI-generated UAT checklists from your BRDs",
  "Automated email reminders before deadlines",
  "Jira integration — UAT issues tagged separately",
  "Full audit trail for compliance & sign-off",
];

export function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      navigate("/");
    } catch (err: any) {
      setError(mapFirebaseError(err.code));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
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
            Join your team on UATPilot
          </div>
          <h2 className="text-3xl xl:text-4xl font-bold text-white leading-snug">
            Start your UAT journey<br />
            <span className="text-primary">the smarter way</span>
          </h2>
          <p className="text-white/55 text-sm leading-relaxed max-w-sm">
            Create your account and get instant access to AI-powered UAT coordination. No setup complexity — just sign up and go.
          </p>
        </div>

        {/* Benefits list */}
        <div className="space-y-3.5">
          <p className="text-white/40 text-xs font-semibold uppercase tracking-widest">What you get</p>
          {BENEFITS.map((benefit) => (
            <div key={benefit} className="flex items-center gap-3">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
              <p className="text-white/75 text-sm">{benefit}</p>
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
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Create your account</h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Get started with UATPilot — free to join, assigned roles by your admin.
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
          <form onSubmit={handleEmailSignup} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium">Work email</Label>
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
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-10 pr-10 focus-visible:ring-primary/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirm-password" className="text-sm font-medium">Confirm password</Label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Repeat your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="h-10 pr-10 focus-visible:ring-primary/50"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-10 font-semibold shadow-sm shadow-primary/20 transition-all active:scale-[0.98]"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating account…
                </>
              ) : (
                "Create account"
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
            onClick={handleGoogleSignup}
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

          {/* Sign-in link */}
          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary hover:text-primary/80 font-semibold transition-colors">
              Sign in
            </Link>
          </p>

          <p className="text-center text-xs text-muted-foreground/60 leading-relaxed">
            By signing up, you agree to the platform's terms of use. Your role will be assigned by an administrator.
          </p>
        </div>
      </div>
    </div>
  );
}

function mapFirebaseError(code: string): string {
  switch (code) {
    case "auth/email-already-in-use":  return "An account with this email already exists.";
    case "auth/invalid-email":         return "Invalid email address.";
    case "auth/weak-password":         return "Password is too weak. Use at least 6 characters.";
    case "auth/popup-closed-by-user":  return "Google sign-in was cancelled.";
    case "auth/unauthorized-domain":   return "This domain is not authorized. Add localhost to Firebase Authorized Domains.";
    default:                           return "An error occurred. Please try again.";
  }
}
