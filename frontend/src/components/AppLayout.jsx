import React from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, LogOut, ChevronDown, ShieldCheck, Menu,
  Layers3, Database, Search, ArrowRight, ClipboardList, FileText, Sparkles
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { visibleModules, visibleTransactions, visibleReports, can } from "../utils/modules";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mastersOpen, setMastersOpen] = useState(location.pathname.startsWith("/master/"));
  const [transactionsOpen, setTransactionsOpen] = useState(location.pathname.startsWith("/transactions/"));
  const [reportsOpen, setReportsOpen] = useState(location.pathname.startsWith("/reports/"));
  const [tallyOpen, setTallyOpen] = useState(location.pathname.startsWith("/tally") && !location.pathname.startsWith("/tally/automations"));
  const [automationOpen, setAutomationOpen] = useState(location.pathname.startsWith("/tally/automations"));
  const [pendingAutomationWorkflow, setPendingAutomationWorkflow] = useState("");
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef(null);
  const modules = visibleModules(user);
  const transactions = visibleTransactions(user);
  const reports = visibleReports(user);
  const tallyNavItems = [
    ...(user?.role === "ADMIN" ? [["Tally Setting", "/tally/settings", null]] : []),
    ["Customer & Tally A/c Link", "/tally/customer-ledger", "customer-ledger"],
    ["Sub-Activity & Tally A/c Link", "/tally/activity-ledger", "activity-ledger"],
    ["Charges & Tally A/c Link", "/tally/charge-ledger", "charge-ledger"],
    ["Out of Pocket Expenses & Tally A/c Link", "/tally/expense-ledger", "expense-ledger"],
    ["Invoice Posting to Tally", "/tally/invoice-posting", "invoice-posting"],
    ["Expenses Voucher Posting Tally", "/tally/expense-posting", "expense-posting"],
    ["Sync & Approval History", "/tally/sync-history", "sync-history"],
    ["Account Explorer", "/tally/data/accounts", "tally-data"],
    ["Vouchers", "/tally/data/vouchers", "tally-data"],
    ["Day Book", "/tally/data/daybook", "tally-data"],
    ["Stock Items", "/tally/data/inventory", "tally-data"],
    ["Cost Centres", "/tally/data/costCentres", "tally-data"],
    ["Trial Balance", "/tally/data/trialBalance", "tally-data"],
    ["Profit & Loss", "/tally/data/profitLoss", "tally-data"],
    ["Balance Sheet", "/tally/data/balanceSheet", "tally-data"],
    ["Outstanding Bills", "/tally/data/outstanding", "tally-data"],
    ["Financial Reports & Compliance", "/tally/data/financialCompliance", "tally-data"]
  ].filter(([, , permission]) => !permission || can(user, permission, "read") || (permission === "tally-data" && user?.permissions?.some(p => ["customer-ledger","activity-ledger","charge-ledger","expense-ledger","invoice-posting","expense-posting","sync-history"].includes(p.module) && p.actions?.includes("read"))));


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
  const reportGroups = useMemo(() => {
    const map = new Map();
    reports.forEach((report) => {
      if (!map.has(report.group)) map.set(report.group, []);
      map.get(report.group).push(report);
    });
    return [...map.entries()];
  }, [reports]);

  const destinations = useMemo(() => [
    { label: "Overview", detail: "Workspace dashboard", to: "/", keywords: "home dashboard" },
    ...(user?.role === "ADMIN" || can(user, "tally-data", "read") ? [{ label: "Automation", detail: "TallyPrime compliance workflows", to: "/tally/automations", keywords: "tally cash flow gst tds reminders monthly mis" }] : []),
    ...(user?.role === "ADMIN" ? [{ label: "Employee access", detail: "Manage employees and permissions", to: "/employees", keywords: "users staff access" }] : []),
    ...modules.map((m) => ({ label: m.label, detail: `${m.group} · Master`, to: `/master/${m.key}`, keywords: `${m.group} master ${m.key}` })),
    ...transactions.map((t) => ({ label: t.label, detail: `${t.group} · Transaction`, to: `/transactions/${t.key}`, keywords: `${t.group} transaction ${t.key}` })),
    ...reports.map((r) => ({ label: r.label, detail: `${r.group} · Report`, to: `/reports/${r.key}`, keywords: `${r.group} report ${r.key}` }))
  ], [modules, transactions, reports, user?.role]);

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
    const handlePointerDown = (event) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target)) {
        setSearchFocused(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSearchFocused(false);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith("/master/")) setMastersOpen(true);
    if (location.pathname.startsWith("/transactions/")) setTransactionsOpen(true);
    if (location.pathname.startsWith("/reports/")) setReportsOpen(true);
    const onAutomationRoute = location.pathname.startsWith("/tally/automations");
    if (onAutomationRoute) {
      setTallyOpen(false);
      setAutomationOpen(true);
    } else if (location.pathname.startsWith("/tally")) {
      setTallyOpen(true);
      setAutomationOpen(false);
    }
    setMobileOpen(false);
    setSearch("");
    setSearchFocused(false);
    if (location.pathname.startsWith("/tally/automations")) {
      const clearTimer = window.setTimeout(() => setPendingAutomationWorkflow(""), 320);
      return () => window.clearTimeout(clearTimer);
    }
    setPendingAutomationWorkflow("");
  }, [location.pathname, location.search]);

  const goTo = (to) => {
    navigate(to);
    setSearch("");
    setSearchFocused(false);
    setMobileOpen(false);
  };
  const signOut = () => { logout(); navigate("/login"); };
  const closeMobile = () => setMobileOpen(false);

  return <div className="app-shell min-h-screen bg-slate-50 text-slate-800">
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <div className="brand">
        <div className="brand-mark !rounded-xl !bg-brand-500 shadow-sm"><Layers3 size={21}/></div>
        <div className="brand-copy"><strong>Northstar</strong><span>MIS WORKSPACE</span></div>
      </div>

              <div className="sidebar-search-wrap" ref={searchWrapRef}>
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
                if (e.key === "Escape") { setSearchFocused(false); e.currentTarget.blur(); }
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
        {tallyNavItems.length > 0 && <section className={`accordion-section ${tallyOpen ? "is-open" : ""}`}>
          <button type="button" className={`accordion-heading ${location.pathname.startsWith("/tally") && !location.pathname.startsWith("/tally/automations") ? "section-active" : ""}`}
            aria-expanded={tallyOpen} onClick={() => setTallyOpen((open) => !open)}>
            <span className="accordion-heading-main"><Database size={17}/><span>TallyPrime</span></span>
            <ChevronDown size={17} className="accordion-chevron"/>
          </button>
          <div className="accordion-panel" aria-hidden={!tallyOpen}>
            <div className="accordion-panel-inner">
              <div className="nav-group">
                <div className="nav-subheading">INTEGRATION & MAPPINGS</div>
                {tallyNavItems.map(([label, to], index) => <React.Fragment key={to}>
                  {to.startsWith("/tally/data/") && (index===0 || !tallyNavItems[index-1][1].startsWith("/tally/data/")) && <div className="nav-subheading">LIVE DATA & REPORTS</div>}
                  <NavLink to={to} className={({isActive}) => `nav-subitem ${isActive ? "active" : ""}`} onClick={closeMobile}>
                    <span className="subitem-marker"/><span>{label}</span>
                  </NavLink>
                </React.Fragment>)}

              </div>
            </div>
          </div>
        </section>}
        {(user?.role === "ADMIN" || can(user, "tally-data", "read")) && <section className={`accordion-section ${automationOpen ? "is-open" : ""}`}>
          <button type="button" className={`accordion-heading ${location.pathname.startsWith("/tally/automations") ? "section-active" : ""}`} aria-expanded={automationOpen} onClick={() => setAutomationOpen(open => !open)}>
            <span className="accordion-heading-main"><Sparkles size={17}/><span>Automation</span></span><ChevronDown size={17} className="accordion-chevron"/>
          </button>
          <div className="accordion-panel" aria-hidden={!automationOpen}><div className="accordion-panel-inner"><div className="nav-group">
            <div className="nav-subheading">TALLYPRIME AUTOMATIONS</div>
            {[ ["Cash-flow mapping","cash-flow"], ["Monthly MIS email","monthly"], ["GSTR-1 preparation","gstr1"], ["GSTR-2B reconciliation","gstr2b"], ["Bank reconciliation","bank-recon"], ["GST validation","gst"], ["TDS reconciliation","tds"], ["Debtor reminders","debtors"], ["Automation settings","config"] ].map(([label,workflow])=><NavLink key={workflow} to={`/tally/automations?workflow=${workflow}`} className={({isActive}) => `nav-subitem ${isActive && new URLSearchParams(location.search).get("workflow")===workflow ? "active" : ""}`} onClick={closeMobile}><span className="subitem-marker"/><span>{label}</span></NavLink>)}
          </div></div></div>
        </section>}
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
        {reports.length > 0 && <section className={`accordion-section ${reportsOpen ? "is-open" : ""}`}>
          <button type="button" className={`accordion-heading ${location.pathname.startsWith("/reports/") ? "section-active" : ""}`}
            aria-expanded={reportsOpen} onClick={() => setReportsOpen(open => !open)}>
            <span className="accordion-heading-main"><FileText size={17}/><span>Reports</span></span>
            <ChevronDown size={17} className="accordion-chevron"/>
          </button>
          <div className="accordion-panel" aria-hidden={!reportsOpen}>
            <div className="accordion-panel-inner">
              {reportGroups.map(([group, items]) => <div className="nav-group" key={group}>
                <div className="nav-subheading">{group}</div>
                {items.map(report => <NavLink key={report.key} to={`/reports/${report.key}`}
                  className={({isActive}) => `nav-subitem ${isActive ? "active" : ""}`} onClick={closeMobile}>
                  <span className="subitem-marker"/><span>{report.label}</span>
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
    <main className="main-area bg-slate-50">
      <header className="topbar !bg-white !border-b !border-slate-200 !h-16 !px-4 md:!px-8">
        <button type="button" className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation menu" aria-expanded={mobileOpen}><Menu size={21}/></button>
        <div className="breadcrumb">MIS <span>/</span> Workspace</div>
        <div className="topbar-right"><span className="online-dot"/> Secure session <div className="top-avatar">{user?.name?.slice(0,1)?.toUpperCase()}</div></div>
      </header>
      <div className="page-content !px-4 !py-6 md:!px-8 md:!py-8"><div className="mx-auto w-full max-w-[1600px]"><Outlet/></div></div>
    </main>
  </div>;
}
