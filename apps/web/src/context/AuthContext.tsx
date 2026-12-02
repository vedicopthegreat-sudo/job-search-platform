
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { api } from "../lib/api";

type User = {
  id: string;
  email: string;
  role: string;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = sessionStorage.getItem("jobflow_token");

    if (!token) {
      setLoading(false);
      return;
    }

    api.me().then((result) => setUser(result.data.user))
      .catch(() => {
        sessionStorage.removeItem("jobflow_token");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const result = await api.login(email, password);

    sessionStorage.setItem("jobflow_token", result.data.token);
    setUser(result.data.user);
  }

  async function register(email: string, password: string) {
    const result = await api.register(email, password);

    sessionStorage.setItem("jobflow_token", result.data.token);
    setUser(result.data.user);
  }

  function logout() {
    sessionStorage.removeItem("jobflow_token");
    sessionStorage.removeItem("jobflow_api_key");
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
