import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, LogOut, ChevronDown, ShieldCheck,
  Menu, X, Layers3, Database, Search, ArrowRight, ClipboardList
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { visibleModules, visibleTransactions } from "../utils/modules";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mastersOpen, setMastersOpen] = useState(location.pathname.startsWith("/master/"));
  const [transactionsOpen, setTransactionsOpen] = useState(location.pathname.startsWith("/transactions/"));
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const modules = visibleModules(user);
  const transactions = visibleTransactions(user);

  const transactionGroups = useMemo(() => {
    const map = new Map();
    transactions.forEach((item) => {
      if (!map.has(item.group)) map.set(item.group, []);
      map.get(item.group).push(item);
    });
    return [...map.entries()];
  }, [transactions]);

  const groups = useMemo(() => {
    const map = new Map();
    modules.forEach((module) => {
      if (!map.has(module.group)) map.set(module.group, []);
      map.get(module.group).push(module);
    });
    return [...map.entries()];
  }, [modules]);

  const destinations = useMemo(() => [
    { label: "Overview", detail: "Workspace dashboard", to: "/", keywords: "home dashboard" },
    ...(user?.role === "ADMIN" ? [{ label: "Employee access", detail: "Manage employees and permissions", to: "/employees", keywords: "users staff access" }] : []),
    ...modules.map((m) => ({ label: m.label, detail: `${m.group} · Master`, to: `/master/${m.key}`, keywords: `${m.group} master ${m.key}` })),
    ...transactions.map((t) => ({ label: t.label, detail: `${t.group} · Transaction`, to: `/transactions/${t.key}`, keywords: `${t.group} transaction ${t.key}` }))
  ], [modules, transactions, user?.role]);

  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return destinations.slice(0, 6);
    return destinations.map((item) => {
      const label = item.label.toLowerCase();
      const words = `${item.label} ${item.detail} ${item.keywords}`.toLowerCase();
      const score = label === q ? 0 : label.startsWith(q) ? 1 : label.includes(q) ? 2 : words.includes(q) ? 3 : 99;
      return { ...item, score };
    }).filter((item) => item.score < 99).sort((a,b) => a.score - b.score).slice(0, 7);
  }, [destinations, search]);

  useEffect(() => {
    if (location.pathname.startsWith("/master/")) setMastersOpen(true);
    if (location.pathname.startsWith("/transactions/")) setTransactionsOpen(true);
    setMobileOpen(false);
    setSearch("");
    setSearchFocused(false);
  }, [location.pathname]);

  const goTo = (to) => {
    navigate(to);
    setSearch("");
    setSearchFocused(false);
    setMobileOpen(false);
  };
  const signOut = () => { logout(); navigate("/login"); };
  const closeMobile = () => setMobileOpen(false);

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <div className="brand">
        <div className="brand-mark"><Layers3 size={21}/></div>
        <div className="brand-copy"><strong>Northstar</strong><span>MIS WORKSPACE</span></div>
        <button className="icon-button mobile-close" onClick={closeMobile} aria-label="Close navigation"><X size={18}/></button>
      </div>

              <div className="sidebar-search-wrap">
          <div className="sidebar-search">
            <Search size={16}/>
            <input
              aria-label="Search navigation"
              placeholder="Search navigation..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && suggestions[0]) goTo(suggestions[0].to);
                if (e.key === "Escape") { setSearch(""); setSearchFocused(false); e.currentTarget.blur(); }
              }}
            />
            <kbd>↵</kbd>
          </div>
          {searchFocused && <div className="nav-suggestions">
            <div className="suggestion-caption">{search.trim() ? "SUGGESTED DESTINATIONS" : "QUICK ACCESS"}</div>
            {suggestions.length ? suggestions.map((item) => <button key={item.to} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => goTo(item.to)}>
              <span className="suggestion-icon">{item.to === "/" ? <LayoutDashboard size={15}/> : item.to === "/employees" ? <Users size={15}/> : <Database size={15}/>}</span>
              <span className="suggestion-copy"><strong>{item.label}</strong><small>{item.detail}</small></span>
              <ArrowRight size={14}/>
            </button>) : <p className="no-suggestions">No matching navigation found.</p>}
          </div>}
        </div>
      <div className="sidebar-scroll">
        <div className="side-caption">WORKSPACE</div>
        <NavLink to="/" end className={({isActive}) => `nav-item ${isActive ? "active" : ""}`} onClick={closeMobile}>
          <LayoutDashboard size={17}/><span>Overview</span>
        </NavLink>
        {user?.role === "ADMIN" && <NavLink to="/employees" className={({isActive}) => `nav-item ${isActive ? "active" : ""}`} onClick={closeMobile}>
          <Users size={17}/><span>Employee access</span>
        </NavLink>}

        <div className="side-caption nav-section-label">MODULES</div>
        {modules.length > 0 && <section className={`accordion-section ${mastersOpen ? "is-open" : ""}`}>
          <button type="button" className={`accordion-heading ${location.pathname.startsWith("/master/") ? "section-active" : ""}`}
            aria-expanded={mastersOpen} onClick={() => setMastersOpen((open) => !open)}>
            <span className="accordion-heading-main"><Database size={17}/><span>Masters</span></span>
            <ChevronDown size={17} className="accordion-chevron"/>
          </button>
          <div className="accordion-panel" aria-hidden={!mastersOpen}>
            <div className="accordion-panel-inner">
              {groups.map(([group, items]) => <div className="nav-group" key={group}>
                <div className="nav-subheading">{group}</div>
                {items.map((module) => <NavLink key={module.key} to={`/master/${module.key}`}
                  className={({isActive}) => `nav-subitem ${isActive ? "active" : ""}`} onClick={closeMobile}>
                  <span className="subitem-marker"/><span>{module.label}</span>
                </NavLink>)}
              </div>)}
            </div>
          </div>
        </section>}
        {transactions.length > 0 && <section className={`accordion-section ${transactionsOpen ? "is-open" : ""}`}>
          <button type="button" className={`accordion-heading ${location.pathname.startsWith("/transactions/") ? "section-active" : ""}`}
            aria-expanded={transactionsOpen} onClick={() => setTransactionsOpen((open) => !open)}>
            <span className="accordion-heading-main"><ClipboardList size={17}/><span>Transactions</span></span>
            <ChevronDown size={17} className="accordion-chevron"/>
          </button>
          <div className="accordion-panel" aria-hidden={!transactionsOpen}>
            <div className="accordion-panel-inner">
              {transactionGroups.map(([group, items]) => <div className="nav-group" key={group}>
                <div className="nav-subheading">{group}</div>
                {items.map((item) => <NavLink key={item.key} to={`/transactions/${item.key}`}
                  className={({isActive}) => `nav-subitem ${isActive ? "active" : ""}`} onClick={closeMobile}>
                  <span className="subitem-marker"/><span>{item.label}</span>
                </NavLink>)}
              </div>)}
            </div>
          </div>
        </section>}
      </div>

      <div className="sidebar-bottom">
        <div className="security-note"><ShieldCheck size={16}/><span>Access controlled workspace</span></div>
        <button className="profile-row" onClick={signOut} title="Sign out">
          <div className="avatar">{user?.name?.slice(0,1)?.toUpperCase() || "U"}</div>
          <div className="profile-copy"><strong>{user?.name}</strong><span>{user?.role === "ADMIN" ? "Administrator" : user?.role === "PARTNER" ? "Partner" : "Employee"}</span></div>
          <LogOut size={16}/>
        </button>
      </div>
    </aside>

    {mobileOpen && <button className="mobile-scrim" onClick={closeMobile} aria-label="Close navigation"/>}
    <main className="main-area">
      <header className="topbar">
        <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20}/></button>
        <div className="breadcrumb">MIS <span>/</span> Workspace</div>
        <div className="topbar-right"><span className="online-dot"/> Secure session <div className="top-avatar">{user?.name?.slice(0,1)?.toUpperCase()}</div></div>
      </header>
      <div className="page-content"><Outlet/></div>
    </main>
  </div>;
}
