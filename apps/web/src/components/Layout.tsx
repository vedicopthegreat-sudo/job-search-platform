
import {
  Activity,
  BookOpen,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Code2,
  KeyRound,
  LogOut,
  Workflow,
  Settings,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Layout() {
  const { user, logout } = useAuth();

  const adminLinks = [
    { to: "/admin", label: "Admin Dashboard", icon: Settings },
    { to: "/admin/sources", label: "API Sources", icon: Workflow },
    { to: "/admin/crawler", label: "Crawler Monitor", icon: Activity },
    { to: "/workspace", label: "Developer Overview", icon: ChartNoAxesCombined },
    { to: "/jobs", label: "Job Explorer", icon: BriefcaseBusiness },
    { to: "/keys", label: "API Keys", icon: KeyRound },
    { to: "/analytics", label: "Usage Analytics", icon: Activity },
    { to: "/playground", label: "API Playground", icon: Code2 },
    { to: "/docs", label: "Documentation", icon: BookOpen },
  ];

  const staffLinks = [
    { to: "/admin/sources", label: "API Sources", icon: Workflow },
    { to: "/admin/crawler", label: "Crawler Monitor", icon: Activity },
  ];

  const developerLinks = [
    { to: "/", label: "Overview", icon: ChartNoAxesCombined },
    { to: "/jobs", label: "Job Explorer", icon: BriefcaseBusiness },
    { to: "/keys", label: "API Keys", icon: KeyRound },
    { to: "/analytics", label: "Usage Analytics", icon: Activity },
    { to: "/playground", label: "API Playground", icon: Code2 },
    { to: "/crawler", label: "Crawler", icon: Workflow },
    { to: "/docs", label: "Documentation", icon: BookOpen },
  ];

  const links =
    user?.role === "admin"
      ? adminLinks
      : user?.role === "staff"
        ? staffLinks
        : developerLinks;

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <aside className="w-full border-r border-slate-200 bg-white p-5 md:fixed md:inset-y-0 md:w-64 md:overflow-y-auto">
        <div className="mb-8 flex items-center gap-3">
          <div className="rounded-xl bg-blue-600 p-2 text-white">
            <Workflow size={23} />
          </div>
          <div>
            <h1 className="text-xl font-bold">JobFlow</h1>
            <p className="text-xs text-slate-500">Developer Platform</p>
          </div>
        </div>

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {user?.role === "admin"
            ? "Administration"
            : user?.role === "staff"
              ? "Monitoring"
              : "Workspace"}
        </p>

        <nav className="grid grid-cols-2 gap-1 md:grid-cols-1">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/" || to === "/admin"}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ${
                  isActive
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-8 border-t border-slate-100 pt-5">
          <p className="truncate text-sm font-medium">{user?.email}</p>
          <p className="text-xs capitalize text-slate-500">{user?.role}</p>
          <button
            onClick={logout}
            className="mt-4 flex items-center gap-2 text-sm text-red-600 hover:text-red-700"
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-5 md:ml-64 md:p-9">
        <Outlet />
      </main>
    </div>
  );
}
