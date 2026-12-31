import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Calendar,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  Users,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { PrivacyConsentModal } from "@/components/ui/PrivacyConsentModal";

interface NavItem {
  to: string;
  labelKey: string;
  icon: typeof MessageSquare;
  roles: string[];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", labelKey: "nav.chat", icon: MessageSquare, roles: ["guest", "student", "faculty", "hod", "admin"] },
  { to: "/student", labelKey: "nav.dashboard", icon: LayoutDashboard, roles: ["student"] },
  { to: "/academics", labelKey: "nav.academics", icon: BookOpen, roles: ["student"] },
  { to: "/profile", labelKey: "nav.profile", icon: User, roles: ["student"] },
  { to: "/faculty", labelKey: "nav.faculty", icon: Users, roles: ["faculty", "hod"] },
  { to: "/hod", labelKey: "nav.hod", icon: BarChart3, roles: ["hod"] },
  { to: "/admin", labelKey: "nav.admin", icon: Shield, roles: ["admin"] },
  { to: "/events", labelKey: "nav.events", icon: Calendar, roles: ["guest", "student", "faculty", "hod", "admin"] },
  { to: "/search", labelKey: "nav.search", icon: Search, roles: ["guest", "student", "faculty", "hod", "admin"] },
  { to: "/placement", labelKey: "Placement Hub", icon: Briefcase, roles: ["student", "faculty", "hod", "admin"] },
  { to: "/settings", labelKey: "nav.settings", icon: Settings, roles: ["student", "faculty", "hod", "admin"] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const {
    user,
    theme,
    language,
    sessions,
    activeSessionId,
    setTheme,
    setLanguage,
    createSession,
    selectSession,
    logout,
  } = useAppStore();

  const role = user?.role ?? "guest";
  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(role));

  const toggleLang = () => {
    const next = language === "en" ? "ta" : "en";
    setLanguage(next);
    void i18n.changeLanguage(next);
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const handleNewChat = () => {
    createSession("New conversation");
    navigate("/");
    setDrawerOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col glass-panel-subtle">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-outline-variant px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-container text-xs font-bold text-on-primary-container">
            SHA
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-on-surface">{t("app.name")}</span>
              <span className="rounded-full bg-warning-container px-1.5 py-0.5 text-[10px] font-bold text-on-warning-container">
                {t("app.demoBadge")}
              </span>
            </div>
            <p className="text-[11px] text-on-surface-variant">{t("app.college")}</p>
          </div>
        </div>
        <button
          type="button"
          className="rounded-md p-1 text-on-surface-variant lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* New Chat CTA */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-primary-container px-3 py-2 text-xs font-semibold text-on-primary-container hover:opacity-90"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{t("nav.newChat")}</span>
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="mt-3 space-y-0.5 px-3" aria-label="Primary navigation">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-primary-container/20 text-primary"
                    : "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Recent chat sessions */}
      {user && user.role !== "guest" && sessions.length > 0 && (
        <div className="mt-5 flex-1 overflow-y-auto px-3">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Recent Chats
          </p>
          <div className="mt-1.5 space-y-0.5">
            {sessions.slice(0, 8).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  selectSession(s.id);
                  navigate("/");
                  setDrawerOpen(false);
                }}
                className={`w-full truncate rounded-md px-3 py-1.5 text-left text-xs ${
                  activeSessionId === s.id
                    ? "bg-surface-container-high text-on-surface"
                    : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                }`}
              >
                {s.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer: user info, lang/theme toggles, sign out */}
      <div className="mt-auto border-t border-outline-variant p-3 space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="flex-1 rounded-md border border-outline-variant bg-surface-container px-2 py-1.5 text-xs font-semibold text-on-surface hover:border-primary"
          >
            {language === "en" ? "தமிழ்" : "EN"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-md border border-outline-variant bg-surface-container p-1.5 text-on-surface hover:border-primary"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-md bg-surface-container px-2.5 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-on-surface">
              {user?.full_name ?? "Guest"}
            </p>
            <div className="flex items-center gap-1.5">
              <GraduationCap className="h-3 w-3 text-primary" aria-hidden="true" />
              <span className="text-[11px] capitalize text-on-surface-variant">
                {t(`roles.${role}`)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate("/login");
            }}
            aria-label={t("common.signOut")}
            className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container-high hover:text-error"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  // Mobile bottom tabs (max 4 per design spec)
  const mobileTabs = [
    allowedNav.find((n) => n.to === "/"),
    allowedNav.find((n) => n.to === "/student" || n.to === "/faculty" || n.to === "/hod" || n.to === "/admin"),
    allowedNav.find((n) => n.to === "/academics" || n.to === "/events"),
    allowedNav.find((n) => n.to === "/search"),
  ].filter(Boolean) as NavItem[];

  return (
    <div className="relative flex h-screen overflow-hidden text-on-surface">
      {/* Fixed Ambient Gradient Background (behind all content, non-interactive) */}
      <div className="campus-ambient-bg" aria-hidden="true">
        <div className="campus-orb campus-orb-1" />
        <div className="campus-orb campus-orb-2" />
        <div className="campus-orb campus-orb-3" />
        <div className="campus-grid-overlay" />
      </div>

      {/* Desktop sidebar */}
      <aside className="relative z-10 hidden w-sidebar shrink-0 border-r border-outline-variant lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-50 h-full w-64 border-r border-outline-variant">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile hamburger + demo banner) */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-outline-variant glass-panel-subtle px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container-high lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-medium text-on-surface-variant hidden sm:inline">
              {t("app.demoNotice")}
            </span>
            <span className="text-xs font-semibold text-on-surface sm:hidden">
              {t("app.name")} · {t("app.college")}
            </span>
          </div>
          <span className="rounded-full bg-primary-container/20 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-primary">
            {t(`roles.${role}`)}
          </span>
        </header>

        <main className="flex-1 overflow-y-auto pb-16 lg:pb-0">{children}</main>

        {/* Mobile bottom tab bar */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-outline-variant glass-panel-subtle lg:hidden"
          aria-label="Mobile bottom navigation"
        >
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-medium ${
                    isActive ? "text-primary" : "text-on-surface-variant"
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{t(item.labelKey)}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <PrivacyConsentModal />
    </div>
  );
}
