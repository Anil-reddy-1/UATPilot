import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const homeByRole: Record<string, string> = {
  admin: "/dashboard/admin",
  pm_ba: "/dashboard/pm-ba",
  business_owner: "/dashboard/business-owner",
  business_user: "/dashboard/business-user",
};

/**
 * Redirects to the appropriate dashboard route based on the user's role.
 * An unrecognised role gets an explanation instead of silently landing on the tester view.
 */
export function RoleBasedHome() {
  const { profile, signOut } = useAuth();
  const home = profile?.role ? homeByRole[profile.role] : undefined;

  if (home) return <Navigate to={home} replace />;

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-8">
      <div className="max-w-md space-y-3 text-center">
        <h1 className="text-xl font-semibold">Your account doesn't have a role yet</h1>
        <p className="text-sm text-muted-foreground">
          {profile?.email ? <>You're signed in as <strong>{profile.email}</strong>, but </> : "Your account "}
          {profile?.role ? <>its role (<code>{profile.role}</code>) isn't one UATPilot recognises.</> : "has no role assigned."}{" "}
          Ask an admin to set your role, then sign in again.
        </p>
        <button className="text-sm underline text-muted-foreground hover:text-foreground" onClick={signOut}>
          Sign out
        </button>
      </div>
    </div>
  );
}
