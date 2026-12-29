import { useEffect, useRef, useState } from "react";

/**
 * Animates numeric values from their previous value to the latest value.
 * Supports numeric strings, currency prefixes/suffixes and Indian number grouping.
 */
export default function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  decimals,
  duration = 650,
  className = "",
  format = true
}) {
  const numeric = Number(value ?? 0);
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  const [display, setDisplay] = useState(safeValue);
  const previous = useRef(safeValue);

  useEffect(() => {
    const from = previous.current;
    const to = safeValue;
    previous.current = to;

    if (from === to) {
      setDisplay(to);
      return undefined;
    }

    const reduceMotion = typeof window !== "undefined"
      && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduceMotion || duration <= 0) {
      setDisplay(to);
      return undefined;
    }

    let frame = 0;
    let startTime;
    const tick = (now) => {
      if (startTime === undefined) startTime = now;
      const progress = Math.min(1, (now - startTime) / duration);
      // Ease-out cubic: quick initial movement, gentle settle on the final value.
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [safeValue, duration]);

  const fractionDigits = Number.isInteger(decimals)
    ? Math.max(0, Math.min(6, decimals))
    : (Number.isInteger(safeValue) ? 0 : 2);

  const rendered = format
    ? display.toLocaleString("en-IN", {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits
      })
    : String(Number(display.toFixed(fractionDigits)));

  return (
    <span className={`animated-number ${className}`} aria-label={`${prefix}${safeValue}${suffix}`}>
      {prefix}{rendered}{suffix}
    </span>
  );
}
