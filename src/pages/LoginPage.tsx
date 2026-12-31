import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, GraduationCap, Shield, UserCheck, Users } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import type { UserRole } from "@/types/domain";

const DEMO_CARDS: Array<{
  role: UserRole;
  title: string;
  name: string;
  email: string;
  desc: string;
  icon: typeof GraduationCap;
}> = [
  {
    role: "student",
    title: "Student",
    name: "Arun Kumar R (DIT23CS001)",
    email: "arun.kumar@student.dit.example.edu",
    desc: "Own attendance, marks, fees, leave & AI chat",
    icon: GraduationCap,
  },
  {
    role: "faculty",
    title: "Faculty",
    name: "Prof. Karthik Raman (FAC002)",
    email: "karthik.raman@dit.example.edu",
    desc: "Mark attendance, marks entry & leave approvals",
    icon: Users,
  },
  {
    role: "hod",
    title: "HOD (CSE)",
    name: "Dr. Meenakshi Sundaram (FAC001)",
    email: "hod.cse@dit.example.edu",
    desc: "Department KPIs, heatmap & condonation",
    icon: BarChart3,
  },
  {
    role: "admin",
    title: "Office Admin",
    name: "Office Admin (ADMIN)",
    email: "admin@dit.example.edu",
    desc: "Users, RAG docs, fee payments & audit log",
    icon: Shield,
  },
];

export function LoginPage() {
  const navigate = useNavigate();
  const { loginAsDemo, loginWithEmail } = useAppStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("Demo@12345");
  const [error, setError] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError("Password is required.");
      return;
    }
    const res = loginWithEmail(email);
    if (!res.ok) {
      setError(res.error ?? "Sign-in failed.");
      return;
    }
    navigate("/");
  };

  const handleQuickRole = (role: UserRole) => {
    loginAsDemo(role);
    navigate("/");
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4 overflow-hidden">
      {/* Fixed Ambient Gradient Background */}
      <div className="campus-ambient-bg" aria-hidden="true">
        <div className="campus-orb campus-orb-1" />
        <div className="campus-orb campus-orb-2" />
        <div className="campus-orb campus-orb-3" />
        <div className="campus-grid-overlay" />
      </div>

      <div className="relative z-10 w-full max-w-4xl grid gap-6 lg:grid-cols-2">
        {/* Left: Brand & Email form */}
        <div className="rounded-xl glass-panel p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary-container text-sm font-bold text-on-primary-container">
              SHA
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-on-surface">CampusGPT</h1>
                <span className="rounded-full bg-warning-container px-2 py-0.5 text-[10px] font-bold text-on-warning-container">
                  DEMO
                </span>
              </div>
              <p className="text-xs text-on-surface-variant">SHA College · Bilingual AI Ecosystem</p>
            </div>
          </div>

          <p className="mt-4 text-sm text-on-surface-variant">
            Sign in with your institutional email to access verified college records, study aids, and role-scoped academic dashboards.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-on-surface">
                College Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                placeholder="arun.kumar@student.dit.example.edu"
                className="mt-1.5 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-on-surface">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface"
              />
            </div>

            {error && <p className="text-xs font-medium text-error">{error}</p>}

            <button
              type="submit"
              className="w-full rounded-md bg-primary-container px-4 py-2.5 text-sm font-semibold text-on-primary-container hover:opacity-90"
            >
              Sign In
            </button>
          </form>

          <button
            type="button"
            onClick={() => handleQuickRole("guest")}
            className="mt-3 w-full rounded-md border border-outline-variant bg-transparent px-4 py-2 text-xs font-semibold text-on-surface-variant hover:border-primary hover:text-on-surface"
          >
            Continue as Guest (Public Documents &amp; Events Only)
          </button>

          <p className="mt-4 text-[11px] text-on-surface-variant">
            Self-registration is disabled (SRS FR-AUTH-05). Demo logins use password{" "}
            <code className="font-mono text-primary">Demo@12345</code> and are disabled in production.
          </p>
        </div>

        {/* Right: Quick Demo Role Picker */}
        <div className="rounded-xl glass-panel p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-on-surface">
              Quick Demo Access (4 Loaded Roles)
            </h2>
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            Pre-loaded with the exact CSV rows and knowledge base documents from your uploaded demo pack.
          </p>

          <div className="mt-4 space-y-2.5">
            {DEMO_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.role}
                  type="button"
                  onClick={() => handleQuickRole(card.role)}
                  className="flex w-full items-start gap-3 rounded-md border border-outline-variant bg-surface-container p-3.5 text-left transition-colors hover:border-primary"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-container/20 text-primary">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-on-surface">{card.title}</span>
                      <span className="rounded-full bg-warning-container px-2 py-0.5 text-[10px] font-bold text-on-warning-container">
                        DEMO
                      </span>
                    </div>
                    <p className="truncate text-xs font-medium text-primary">{card.name}</p>
                    <p className="mt-0.5 text-[11px] text-on-surface-variant">{card.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
