import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Accessible password input with a keyboard-friendly visibility toggle. */
export default function PasswordInput({
  value, onChange, className = "", inputClassName = "",
  autoComplete = "new-password", ...props
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={`relative w-full min-w-0 ${className}`}>
      <input
        {...props}
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        className={`w-full min-w-0 pr-11 ${inputClassName}`}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        title={visible ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-1"
      >
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
  );
}
