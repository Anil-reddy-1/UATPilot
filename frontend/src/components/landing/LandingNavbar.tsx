import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

const FEATURE_MENU_LINKS = [
  { label: "Platform Overview", to: "/features" },
  { label: "AI Test Case Generation", to: "/features#ai-generation" },
  { label: "Requirements & BRDs", to: "/features#brd-traceability" },
  { label: "Role Workspaces", to: "/roles" },
  { label: "Issues & Jira Sync", to: "/integrations" },
  { label: "Sign-Off & Audit Trail", to: "/how-it-works" },
];

const NAV_LINKS = [
  { to: "/roles", label: "Roles" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/integrations", label: "Integrations" },
  { to: "/about", label: "About Us" },
  { to: "/contact", label: "Contact" },
];

export function UatPilotLogo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={cn(
          "relative flex size-7.5 items-center justify-center rounded-lg shadow-xs",
          dark
            ? "bg-gradient-to-br from-[#1D4ED8] to-[#0EA5E9] text-white ring-1 ring-white/20"
            : "bg-[#07152E] text-white"
        )}
      >
        <Check className="size-4 text-[#38BDF8]" strokeWidth={3} aria-hidden />
      </span>
      <span
        className={cn(
          "text-[17px] font-semibold tracking-[-0.025em]",
          dark ? "text-white" : "text-[#07152E]"
        )}
      >
        UATPilot
      </span>
    </span>
  );
}

export function LandingNavbar() {
  const location = useLocation();
  const routeKey = `${location.pathname}${location.hash}`;
  const [featuresRoute, setFeaturesRoute] = useState<string | null>(null);
  const [mobileRoute, setMobileRoute] = useState<string | null>(null);
  const [mobileFeaturesOpen, setMobileFeaturesOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimer = useRef<number | null>(null);

  const featuresOpen = featuresRoute === routeKey;
  const mobileOpen = mobileRoute === routeKey;

  const setFeaturesOpen = (open: boolean) => setFeaturesRoute(open ? routeKey : null);
  const setMobileOpen = (open: boolean) => setMobileRoute(open ? routeKey : null);

  const clearHoverTimer = () => {
    if (hoverCloseTimer.current !== null) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
  };

  const openOnHover = () => {
    clearHoverTimer();
    setFeaturesRoute(routeKey);
  };

  const closeOnLeave = () => {
    clearHoverTimer();
    hoverCloseTimer.current = window.setTimeout(() => {
      setFeaturesRoute(null);
    }, 120);
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setFeaturesRoute(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFeaturesRoute(null);
        setMobileRoute(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      clearHoverTimer();
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const isFeaturesRoute = location.pathname === "/features";

  return (
    <header className="sticky top-0 z-50 w-full px-3 pt-3 sm:px-6 lg:px-8">
      <nav
        aria-label="Primary navigation"
        className="relative mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full border border-[#D8E2F0]/90 bg-white/95 px-4 shadow-[0_10px_32px_-8px_rgba(7,21,46,0.16)] backdrop-blur-md sm:px-6"
      >
        {/* Left: Brand */}
        <Link
          to="/"
          className="rounded-full py-1 focus-visible:outline-2 focus-visible:outline-offset-4"
          aria-label="UATPilot Home"
        >
          <UatPilotLogo />
        </Link>

        {/* Center: Clean Editorial Links + Hover Split Mega-Menu */}
        <div className="hidden items-center gap-1 lg:flex">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                "rounded-full px-3 py-1.5 text-[13.5px] font-medium transition-colors",
                isActive || location.pathname === "/home"
                  ? "text-[#07152E] underline decoration-[#1D4ED8] decoration-2 underline-offset-8"
                  : "text-slate-600 hover:text-[#07152E]"
              )
            }
          >
            Home
          </NavLink>

          {/* Features Hover + Click Mega-Dropdown */}
          <div
            className="relative"
            ref={dropdownRef}
            onMouseEnter={openOnHover}
            onMouseLeave={closeOnLeave}
          >
            <Link
              to="/features"
              aria-expanded={featuresOpen}
              aria-haspopup="true"
              onFocus={openOnHover}
              onClick={() => setFeaturesOpen(false)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13.5px] font-medium transition-colors",
                isFeaturesRoute || featuresOpen
                  ? "text-[#07152E] underline decoration-[#1D4ED8] decoration-2 underline-offset-8"
                  : "text-slate-600 hover:text-[#07152E]"
              )}
            >
              Features
              <ChevronDown
                className={cn(
                  "size-3.5 text-[#1D4ED8] transition-transform duration-150",
                  featuresOpen && "rotate-180"
                )}
                aria-hidden
              />
            </Link>

            {featuresOpen && (
              <div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3.5">
                <div
                  role="menu"
                  aria-label="Features navigation"
                  className="grid w-[560px] grid-cols-12 gap-3 rounded-2xl border border-[#D8E2F0] bg-white p-3 shadow-[0_24px_56px_-12px_rgba(7,21,46,0.24)] ring-1 ring-black/[0.04]"
                >
                  {/* Left: Clean Link List */}
                  <div className="col-span-6 flex flex-col justify-between py-1 pl-2">
                    <div className="space-y-0.5">
                      {FEATURE_MENU_LINKS.map((item) => (
                        <Link
                          key={item.label}
                          to={item.to}
                          role="menuitem"
                          onClick={() => setFeaturesOpen(false)}
                          className="group flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] font-medium text-[#07152E] transition-colors hover:bg-[#EDF3FB] hover:text-[#1D4ED8]"
                        >
                          <span>{item.label}</span>
                          <ArrowRight
                            className="size-3.5 text-[#1D4ED8] opacity-0 -translate-x-1 transition-all group-hover:translate-x-0 group-hover:opacity-100"
                            aria-hidden
                          />
                        </Link>
                      ))}
                    </div>

                    <Link
                      to="/features"
                      onClick={() => setFeaturesOpen(false)}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Explore all capabilities
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </div>

                  {/* Right: Sculpted Blue-Cyan Gradient Visual Card */}
                  <Link
                    to="/features"
                    onClick={() => setFeaturesOpen(false)}
                    className="group relative col-span-6 flex min-h-[224px] flex-col justify-between overflow-hidden rounded-xl bg-[#07152E] p-5 text-white"
                  >
                    <img
                      src="/images/blue-gradient.jpg"
                      alt=""
                      aria-hidden
                      className="absolute inset-0 h-full w-full object-cover opacity-95 transition-transform duration-500 group-hover:scale-105"
                    />
                    <div
                      aria-hidden
                      className="absolute inset-0 bg-gradient-to-tr from-[#07152E]/85 via-[#07152E]/35 to-transparent"
                    />
                    <div className="relative z-10 mt-auto">
                      <p className="text-xl font-semibold leading-tight tracking-[-0.02em] text-white">
                        Releases
                        <br />
                        built to last
                      </p>
                      <p className="mt-2 text-[11.5px] text-[#BAE6FD]">
                        BRD traceability &amp; human sign-off
                      </p>
                    </div>
                    <div className="relative z-10 mt-4 flex items-center justify-end">
                      <span className="flex size-6 items-center justify-center rounded-md bg-white/15 backdrop-blur-xs">
                        <Check className="size-3.5 text-[#38BDF8]" strokeWidth={3} aria-hidden />
                      </span>
                    </div>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  "rounded-full px-3 py-1.5 text-[13.5px] font-medium transition-colors",
                  isActive
                    ? "text-[#07152E] underline decoration-[#1D4ED8] decoration-2 underline-offset-8"
                    : "text-slate-600 hover:text-[#07152E]"
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>

        {/* Right: Auth Pill CTAs */}
        <div className="hidden items-center gap-2 lg:flex">
          <Link
            to="/login"
            className="inline-flex h-9 items-center justify-center rounded-full border border-[#D8E2F0] bg-white px-4 text-[13px] font-medium text-[#07152E] transition-colors hover:border-[#1D4ED8]/40 hover:bg-[#F5F8FC]"
          >
            Sign In
          </Link>
          <Link
            to="/signup"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#07152E] px-4.5 text-[13px] font-medium text-white transition-colors hover:bg-[#0F2A56]"
          >
            Get Started
            <ArrowRight className="size-3.5 text-[#38BDF8]" aria-hidden />
          </Link>
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
          className="inline-flex items-center justify-center rounded-full p-2 text-[#07152E] hover:bg-[#EDF3FB] lg:hidden cursor-pointer"
        >
          {mobileOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="mx-auto mt-2 max-w-6xl rounded-2xl border border-[#D8E2F0] bg-white p-4 shadow-xl lg:hidden">
          <div className="space-y-1">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#07152E] hover:bg-[#EDF3FB]"
            >
              Home
            </Link>

            <div>
              <button
                type="button"
                aria-expanded={mobileFeaturesOpen}
                onClick={() => setMobileFeaturesOpen((prev) => !prev)}
                className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#07152E] hover:bg-[#EDF3FB] cursor-pointer"
              >
                Features
                <ChevronDown
                  className={cn("size-4 transition-transform", mobileFeaturesOpen && "rotate-180")}
                  aria-hidden
                />
              </button>
              {mobileFeaturesOpen && (
                <div className="mt-1 space-y-1 pl-4">
                  {FEATURE_MENU_LINKS.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-[#EDF3FB] hover:text-[#07152E]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:bg-[#EDF3FB] hover:text-[#07152E]"
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#D8E2F0] pt-4">
            <Link
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 w-full items-center justify-center rounded-full border border-[#D8E2F0] bg-white text-sm font-medium text-[#07152E] hover:bg-[#F5F8FC]"
            >
              Sign In
            </Link>
            <Link
              to="/signup"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 w-full items-center justify-center rounded-full bg-[#07152E] text-sm font-medium text-white hover:bg-[#0F2A56]"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
