import { useEffect, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";

export function PublicLayout({ children }: { children?: ReactNode }) {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const targetId = hash.slice(1);
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return;
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname, hash]);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F5F8FC] text-[#07152E]">
      <LandingNavbar />
      <main>{children ?? <Outlet />}</main>
      <LandingFooter />
    </div>
  );
}
