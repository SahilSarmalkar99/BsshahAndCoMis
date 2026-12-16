import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Eye, EyeOff, Layers3, LockKeyhole, Mail, LoaderCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault(); setError(""); setBusy(true);
    try { const user = await login(email, password); navigate(user.role === "ADMIN" ? "/" : "/"); }
    catch (err) { setError(err.response?.data?.message || "Unable to sign in. Check the server connection."); }
    finally { setBusy(false); }
  };

  return <div className="login-page">
    <div className="login-visual">
      <div className="login-brand"><div className="brand-mark"><Layers3 size={21}/></div><strong>Northstar <span>MIS</span></strong></div>
      <div className="visual-content">
        <div className="eyebrow"><span/> BUSINESS OPERATIONS PLATFORM</div>
        <h1>One workspace.<br/><em>Clear control.</em></h1>
        <p>Bring your teams, operations and business data together in one secure management workspace.</p>
        <div className="visual-metrics">
          <div><strong>01</strong><span>Centralized data</span></div>
          <div><strong>02</strong><span>Role-based access</span></div>
          <div><strong>03</strong><span>Operational clarity</span></div>
        </div>
      </div>
      <div className="visual-footer">© {new Date().getFullYear()} Northstar MIS <span>Secure business access</span></div>
    </div>
    <div className="login-panel">
      <div className="login-form-wrap">
        <div className="mobile-login-brand"><div className="brand-mark"><Layers3 size={20}/></div><strong>Northstar MIS</strong></div>
        <div className="form-kicker">WELCOME BACK</div>
        <h2>Sign in to your workspace</h2>
        <p className="muted">Enter your company credentials to continue.</p>
        <form onSubmit={submit} className="login-form">
          <label>Email address</label>
          <div className="field-icon"><Mail size={17}/><input type="email" placeholder="name@company.com" value={email} onChange={(e)=>setEmail(e.target.value)} required autoComplete="username"/></div>
          <label>Password</label>
          <div className="field-icon"><LockKeyhole size={17}/><input type={show ? "text" : "password"} placeholder="Enter your password" value={password} onChange={(e)=>setPassword(e.target.value)} required autoComplete="current-password"/><button type="button" className="show-password" onClick={()=>setShow(!show)}>{show ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
          {error && <div className="error-message">{error}</div>}
          <button className="primary-button login-submit" disabled={busy}>{busy ? <><LoaderCircle size={16} className="animate-spin motion-reduce:animate-none"/> Signing in…</> : <>Sign in <ArrowUpRight size={17}/></>}</button>
        </form>
        <div className="login-security"><LockKeyhole size={14}/> Your access is protected by role-based permissions.</div>
      </div>
    </div>
  </div>;
}
