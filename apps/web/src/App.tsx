
import { Navigate, Outlet, Route, Routes, Link } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import AdminSources from "./pages/AdminSources";
import AdminCrawler from "./pages/AdminCrawler";

import {
  Dashboard,
  ApiKeys,
  JobExplorer,
  Analytics,
  Playground,
  Crawler,
} from "./pages/Workspace";

import Documentation from "./pages/Documentation";
type Role = "admin" | "staff" | "developer";

function homeForRole(role?: string) {
  if (role === "admin") return "/admin";
  if (role === "staff") return "/admin/crawler";
  return "/";
}

function ProtectedLayout() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        Loading JobFlow...
      </div>
    );
  }

  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

function RoleGate({
  roles,
  children,
}: {
  roles: Role[];
  children: ReactNode;
}) {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  if (!roles.includes(user.role as Role)) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }

  return <>{children}</>;
}

function RoleHomeRedirect() {
  const { user } = useAuth();

  if (user?.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  if (user?.role === "staff") {
    return <Navigate to="/admin/crawler" replace />;
  }

  return <Dashboard />;
}

function AdminHome() {
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div>
        <p className="text-sm font-medium text-blue-600">Administration</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">
          JobFlow Admin Dashboard
        </h1>
        <p className="mt-2 text-slate-500">
          Manage API sources, monitor crawlers, and access the developer workspace.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Link
          to="/admin/sources"
          className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-blue-300 hover:shadow-sm"
        >
          <h2 className="text-lg font-semibold text-slate-900">
            API Sources
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Add, configure, test, edit, and manage external job APIs.
          </p>
          <p className="mt-4 text-sm font-semibold text-blue-600">
            Manage sources →
          </p>
        </Link>

        <Link
          to="/admin/crawler"
          className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-blue-300 hover:shadow-sm"
        >
          <h2 className="text-lg font-semibold text-slate-900">
            Crawler Monitor
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Monitor job ingestion, queue activity, and crawl results.
          </p>
          <p className="mt-4 text-sm font-semibold text-blue-600">
            Open crawler monitor →
          </p>
        </Link>

        <Link
          to="/"
          className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-blue-300 hover:shadow-sm md:col-span-2"
        >
          <h2 className="text-lg font-semibold text-slate-900">
            Developer Workspace
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Open the existing jobs, API keys, analytics, playground, and documentation pages.
          </p>
          <p className="mt-4 text-sm font-semibold text-blue-600">
            Open workspace →
          </p>
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route element={<ProtectedLayout />}>
          <Route element={<Layout />}>
          <Route
  path="/workspace"
  element={
    <RoleGate roles={["admin", "developer"]}>
      <Dashboard />
    </RoleGate>
  }
/>

          

            <Route index element={<RoleHomeRedirect />} />

            <Route
              path="/admin"
              element={
                <RoleGate roles={["admin"]}>
                  <AdminHome />
                </RoleGate>
              }
            />

            <Route
              path="/admin/sources"
              element={
                <RoleGate roles={["admin", "staff"]}>
                  <AdminSources />
                </RoleGate>
              }
            />

            <Route
              path="/admin/crawler"
              element={
                <RoleGate roles={["admin", "staff"]}>
                  <AdminCrawler />
                </RoleGate>
              }
            />

            <Route
              path="/"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <Dashboard />
                </RoleGate>
              }
            />

            <Route
              path="/jobs"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <JobExplorer />
                </RoleGate>
              }
            />

            <Route
              path="/keys"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <ApiKeys />
                </RoleGate>
              }
            />

            <Route
              path="/analytics"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <Analytics />
                </RoleGate>
              }
            />

            <Route
              path="/playground"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <Playground />
                </RoleGate>
              }
            />

            <Route
              path="/crawler"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <Crawler />
                </RoleGate>
              }
            />

            <Route
              path="/docs"
              element={
                <RoleGate roles={["admin", "developer"]}>
                  <Documentation />
                </RoleGate>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
