import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "./auth";
import { EASE, SearchBox } from "./components";
import { Close, Lab as LabIcon, Logout, Menu, Peak, Plus, Search, Shield, User } from "./icons";
import Explore from "./pages/Explore";
import Detail from "./pages/Detail";
import Top from "./pages/Top";
import Saved from "./pages/Saved";
import Suggest from "./pages/Suggest";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import Profile from "./pages/Profile";
import Credits from "./pages/Credits";
import { CompareProvider, CompareTray } from "./compare";
import { Compass, Loader, ScrollProgress, Topo } from "./motion";

const Home = lazy(() => import("./pages/Home"));
const GlobeMap = lazy(() => import("./pages/GlobeMap"));
const Lab = lazy(() => import("./pages/Lab"));
const Compare = lazy(() => import("./pages/Compare"));

const nl = ({ isActive }: { isActive: boolean }) => `navlink ${isActive ? "active" : ""}`;
const LINKS: [string, string][] = [["/", "Home"], ["/explore", "Explore"], ["/globe", "Globe"], ["/rankings", "Rankings"], ["/saved", "Saved"]];

function useOutside(ref: React.RefObject<HTMLElement | null>, onOut: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOut(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  });
}

function Nav() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const overHero = pathname === "/";
  const [solid, setSolid] = useState(!overHero);
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useOutside(box, () => setMenu(false));

  useEffect(() => {
    setMenu(false); setMobile(false); setSearch(false);
    if (!overHero) { setSolid(true); return; }
    const on = () => setSolid(window.scrollY > 100);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [overHero, pathname]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setSearch(false); setMenu(false); setMobile(false); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const initials = user?.name.split(" ").map(s => s[0]).slice(0, 2).join("") ?? "";
  return (
    <>
      <header className={`topbar fixed inset-x-0 top-0 z-[1400] ${solid || mobile || search ? "is-solid" : ""}`}>
        <div className="wrap h-[76px] flex items-center gap-8">
          <Link to="/" className="flex items-center gap-3 shrink-0" aria-label="ATLAS home">
            <Peak width={22} height={22} className="text-gold" />
            <span className="text-[15px] font-semibold tracking-[0.32em]">ATLAS</span>
          </Link>
          <nav className="hidden lg:flex flex-1 justify-center gap-9" aria-label="Main">
            {LINKS.map(([to, l]) => (
              <NavLink key={to} to={to} end={to === "/"} className={nl}>
                {({ isActive }) => <>{l}{isActive && <motion.span layoutId="nav-ind" className="absolute left-0 right-0 bottom-[6px] h-px bg-gold" transition={{ duration: .4, ease: EASE }} />}</>}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto lg:ml-0 flex items-center gap-2">
            <button className="ctl !bg-transparent !border-transparent hover:!bg-raised" aria-label="Search" onClick={() => setSearch(s => !s)}><Search width={18} height={18} /></button>
            <div className="relative hidden lg:block" ref={box}>
              {user ? (
                <button className="flex items-center gap-2 h-10 pl-1 pr-2 rounded-lg hover:bg-raised cursor-pointer" aria-label={`Account menu for ${user?.name ?? ""}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(m => !m)}>
                  <span className="w-8 h-8 rounded-full bg-forest grid place-items-center text-[11px] font-bold tracking-wide">{initials}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button className="btn btn-quiet btn-sm" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(m => !m)}>More</button>
                  <Link to="/login" className="btn btn-sm btn-outline-light">Log in</Link>
                </div>
              )}
              <AnimatePresence>
                {menu && (
                  <motion.div className="menu" role="menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .2, ease: EASE }}>
                    {user && <div className="px-3 pt-2 pb-3 border-b border-line mb-1"><div className="text-sm font-semibold">{user.name}</div><div className="meta">{user.role}</div></div>}
                    {user && <Link to="/profile" role="menuitem"><User width={16} height={16} /> Profile</Link>}
                    <Link to="/suggest" role="menuitem"><Plus width={16} height={16} /> Suggest a place</Link>
                    <Link to="/lab" role="menuitem"><LabIcon width={16} height={16} /> Algorithm Lab</Link>
                    {user?.role === "admin" && <Link to="/admin" role="menuitem"><Shield width={16} height={16} /> Moderation</Link>}
                    {user && <button role="menuitem" onClick={() => { logout(); nav("/"); }}><Logout width={16} height={16} /> Log out</button>}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button className="ctl lg:hidden !bg-transparent !border-transparent" aria-label="Menu" aria-expanded={mobile} onClick={() => setMobile(m => !m)}>{mobile ? <Close /> : <Menu />}</button>
          </div>
        </div>
        <AnimatePresence>
          {search && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .3, ease: EASE }} className="overflow-visible">
              <div className="wrap pb-6 pt-2"><div className="max-w-2xl mx-auto"><SearchBox size="lg" autoFocus placeholder="Search a place or a country" onDone={() => setSearch(false)} /></div></div>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {mobile && (
            <motion.nav initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .25 }} className="lg:hidden border-t border-line" aria-label="Mobile">
              <div className="wrap py-6 grid gap-1">
                {LINKS.map(([to, l]) => <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `serif text-3xl py-2 ${isActive ? "text-gold" : "text-fg"}`}>{l}</NavLink>)}
                <div className="h-px bg-line my-4" />
                <Link to="/suggest" className="py-2 text-fg-2">Suggest a place</Link>
                <Link to="/lab" className="py-2 text-fg-2">Algorithm Lab</Link>
                {user?.role === "admin" && <Link to="/admin" className="py-2 text-fg-2">Moderation</Link>}
                {user ? <>
                  <Link to="/profile" className="py-2 text-fg-2">Profile</Link>
                  <button className="py-2 text-left text-fg-2" onClick={() => { logout(); nav("/"); }}>Log out</button>
                </> : <Link to="/login" className="btn btn-gold mt-3 w-fit">Log in</Link>}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}

function Footer() {
  const cols: [string, [string, string][]][] = [
    ["Explore", [["/explore", "All places"], ["/globe", "Interactive globe"], ["/rankings", "Rankings"], ["/explore?continent=Europe", "Europe"], ["/explore?continent=Asia", "Asia"]]],
    ["Platform", [["/saved", "Your world"], ["/profile", "Profile"], ["/suggest", "Suggest a place"], ["/lab", "Algorithm Lab"], ["/credits", "Photo credits"]]],
  ];
  return (
    <footer className="relative border-t border-line overflow-hidden">
      <Topo seed={4} opacity={0.05} className="text-gold" />
      <Compass size={30} className="absolute right-[var(--pad)] top-10 text-fg-3 opacity-60" />
      <div className="wrap pt-24 pb-10 grid gap-14 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className="grid gap-5 content-start max-w-sm">
          <Link to="/" className="flex items-center gap-3"><Peak width={22} height={22} className="text-gold" /><span className="text-[15px] font-semibold tracking-[0.32em]">ATLAS</span></Link>
          <p className="text-fg-2">A community atlas of remarkable natural places. Every place is checked by a moderator before it appears.</p>
        </div>
        {cols.map(([title, items]) => (
          <div key={title} className="grid gap-4 content-start">
            <span className="eyebrow">{title}</span>
            {items.map(([to, l]) => <Link key={to} to={to} className="text-fg-2 hover:text-fg transition-colors w-fit">{l}</Link>)}
          </div>
        ))}
        <div className="grid gap-4 content-start">
          <span className="eyebrow">Project</span>
          <p className="text-fg-2">Database Systems · Central Asian University, Fall 2026</p>
          <p className="text-fg-2">Toxirov Ibroxim · 250108 · CS1-25</p>
          <p className="meta">React · Express · PostgreSQL</p>
        </div>
      </div>
      <div className="wrap pb-10 flex flex-wrap justify-between gap-4 text-sm text-fg-3">
        <span>Photographs from Wikimedia Commons under their own licences. <Link to="/credits" className="link">Credits</Link></span>
        <span>Map data © OpenStreetMap contributors</span>
      </div>
      <div aria-hidden className="select-none pointer-events-none text-center serif leading-[0.75] text-[clamp(120px,24vw,420px)] tracking-[0.06em] text-[#141a16] -mb-[0.12em]">ATLAS</div>
    </footer>
  );
}

const Fallback = () => <div className="min-h-[100svh] bg-bg" />;

export default function App() {
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const bare = loc.pathname === "/globe" || loc.pathname === "/map";
  const flush = loc.pathname === "/" || bare || loc.pathname.startsWith("/destination/");
  return (
    <CompareProvider>
    <div className="min-h-screen flex flex-col">
      <Loader />
      {loc.pathname === "/" && <ScrollProgress />}
      <Nav />
      <AnimatePresence mode="wait">
        <motion.main key={loc.pathname} className={`flex-1 w-full ${flush ? "" : "pt-[76px]"}`}
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .36, ease: EASE }}>
          <Suspense fallback={<Fallback />}>
            <Routes location={loc}>
              <Route path="/" element={<Home />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/globe" element={<GlobeMap />} />
              <Route path="/map" element={<Navigate to="/globe" replace />} />
              <Route path="/destination/:id" element={<Detail />} />
              <Route path="/rankings" element={<Top />} />
              <Route path="/top" element={<Navigate to="/rankings" replace />} />
              <Route path="/saved" element={<Saved />} />
              <Route path="/suggest" element={<Suggest />} />
              <Route path="/submit" element={<Navigate to="/suggest" replace />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/login" element={<Login />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/credits" element={<Credits />} />
              <Route path="/lab" element={<Lab />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="*" element={<div className="wrap py-40 text-center grid gap-6 justify-items-center"><h1 className="display text-6xl">Off the map</h1><p className="text-fg-2">This page does not exist.</p><Link to="/" className="btn btn-gold">Back home</Link></div>} />
            </Routes>
          </Suspense>
        </motion.main>
      </AnimatePresence>
      {!bare && <Footer />}
      <CompareTray />
    </div>
    </CompareProvider>
  );
}
