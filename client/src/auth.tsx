import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, setToken, type User } from "./api";

interface Ctx {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try { return JSON.parse(localStorage.getItem("atlas_user") ?? "null"); } catch { return null; }
  });
  useEffect(() => {
    if (user) localStorage.setItem("atlas_user", JSON.stringify(user)); else localStorage.removeItem("atlas_user");
  }, [user]);

  const finish = (r: { token: string; user: User }) => { setToken(r.token); setUser(r.user); };
  return (
    <AuthCtx.Provider value={{
      user,
      login: async (email, password) => finish(await api("/auth/login", { body: { email, password } })),
      register: async (fullName, email, password) => finish(await api("/auth/register", { body: { fullName, email, password } })),
      logout: () => { setToken(null); setUser(null); },
    }}>{children}</AuthCtx.Provider>
  );
}
