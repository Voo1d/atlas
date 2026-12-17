import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { api, type Dest } from "../api";
import { useAuth } from "../auth";
import { Img, useToast } from "../components";

export default function Login() {
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [bg, setBg] = useState<Dest | null>(null);
  const { toast, el } = useToast();
  useEffect(() => { api("/top?k=3").then(r => setBg(r.places[2] ?? r.places[0] ?? null)).catch(() => {}); }, []);
  if (user) return <Navigate to="/" />;

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    try { mode === "login" ? await login(email, pw) : await register(name, email, pw); nav("/"); }
    catch (e: any) { toast(e.message, false); }
  };
  const demo = (e: string, p: string) => { setMode("login"); setEmail(e); setPw(p); };

  return (
    <div className="wrap pt-8 pb-20 grid lg:grid-cols-2 gap-6 min-h-[calc(100svh-76px)]">
      {el}
      <div className="photo hidden lg:block fade">
        {bg && <Img src={bg.image} eager className="absolute inset-0 w-full h-full" />}
        <div className="scrim" />
        {bg && <p className="absolute bottom-8 left-8 z-10 text-white/80 text-sm">{bg.name}, {bg.country}</p>}
      </div>
      <div className="grid place-items-center py-8">
        <div className="w-full max-w-md grid gap-6">
          <form onSubmit={go} className="grid gap-5">
            <div className="grid gap-2">
              <h1 className="display text-5xl">{mode === "login" ? "Welcome to ATLAS" : "Create an account"}</h1>
              <p className="text-fg-2">{mode === "login" ? "Log in to like, save and review places." : "Join to save places and suggest new ones."}</p>
            </div>
            {mode === "register" && <label className="field">Full name<input className="input" required value={name} onChange={e => setName(e.target.value)} /></label>}
            <label className="field">E-mail<input className="input" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
            <label className="field">Password<input className="input" type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={pw} onChange={e => setPw(e.target.value)} /></label>
            <button className="btn btn-primary btn-lg">{mode === "login" ? "Log in" : "Create account"}</button>
            <button type="button" className="text-sm text-fg-2 hover:text-fg justify-self-start cursor-pointer" onClick={() => setMode(mode === "login" ? "register" : "login")}>
              {mode === "login" ? "No account yet? Register" : "Already registered? Log in"}
            </button>
          </form>
          <div className="panel p-4 grid gap-2">
            <p className="text-sm text-fg-3 px-1">Demo accounts from the seed data</p>
            <button className="btn justify-between !rounded-xl" onClick={() => demo("admin@atlas.dev", "admin123")}><span>Administrator</span><span className="meta">admin@atlas.dev</span></button>
            <button className="btn justify-between !rounded-xl" onClick={() => demo("aziza.karimova@atlas.dev", "password123")}><span>Member</span><span className="meta">aziza.karimova@atlas.dev</span></button>
          </div>
        </div>
      </div>
    </div>
  );
}
