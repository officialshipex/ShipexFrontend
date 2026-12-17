/* eslint-disable react-refresh/only-export-components -- helper functions that open the popup */
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

// The app's own alert / confirm / prompt popups, used instead of the browser's window.alert / window.confirm /
// window.prompt (those show "<site address> says", cannot be styled and look like a security warning).
//
//   await appAlert("Saved.");                                    // OK button
//   if (!(await appConfirm("Delete this webhook?"))) return;     // true = confirmed
//   const typed = await appPrompt("Type NOT SENT to confirm:");  // null = cancelled
//
// Popups open one after another (a second call waits for the first to close), Escape / clicking outside = Cancel
// (for an alert: OK). The message keeps its line breaks. Brand colours: brand-*.

const DANGER_WORDS = /^\s*(delete|remove|revoke|cancel|turning on|request a hold)\b/i;

const TONE = {
  info: { icon: Info, circle: "bg-brand-secondary/10", iconColor: "text-brand-primary", button: "bg-brand-primary hover:opacity-90" },
  success: { icon: CheckCircle2, circle: "bg-brand-secondary/10", iconColor: "text-brand-primary", button: "bg-brand-primary hover:opacity-90" },
  warning: { icon: AlertTriangle, circle: "bg-amber-50", iconColor: "text-amber-500", button: "bg-brand-primary hover:opacity-90" },
  danger: { icon: AlertTriangle, circle: "bg-red-50", iconColor: "text-red-600", button: "bg-red-600 hover:bg-red-700" },
};

function Dialog({ kind, message, opts, onAnswer }) {
  const [value, setValue] = useState(opts.defaultValue ?? "");
  const inputRef = useRef(null);
  const tone = opts.tone || (kind !== "alert" && DANGER_WORDS.test(message) ? "danger" : kind === "alert" ? "info" : "warning");
  const t = TONE[tone] || TONE.info;
  const Icon = t.icon;
  const title = opts.title || (kind === "alert" ? "Please note" : "Please confirm");
  const cancel = () => onAnswer(kind === "prompt" ? null : kind === "confirm" ? false : true);
  const ok = () => onAnswer(kind === "prompt" ? value : true);

  useEffect(() => {
    // capture phase + stop: Escape closes only this popup, not the modal underneath that opened it
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      cancel();
    };
    window.addEventListener("keydown", onKey, true);
    if (kind === "prompt") setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="app-dialog-title">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={cancel} />
      <div className="relative bg-white rounded-lg shadow-lg w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-start gap-3 px-5 pt-5">
          <div className={`w-9 h-9 rounded-full ${t.circle} flex items-center justify-center shrink-0`}>
            <Icon className={`w-4 h-4 ${t.iconColor}`} />
          </div>
          <h3 id="app-dialog-title" className="flex-1 min-w-0 text-[14px] sm:text-[16px] font-bold text-gray-700 pt-1.5">{title}</h3>
          <button onClick={cancel} aria-label="Close" className="text-gray-400 hover:text-gray-700 shrink-0 pt-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 pt-3 pb-1 overflow-y-auto min-h-0">
          <p className="text-[12px] sm:text-[13px] text-gray-600 leading-relaxed whitespace-pre-wrap break-words">{message}</p>
          {kind === "prompt" && (
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ok(); } }}
              placeholder={opts.placeholder}
              className="mt-3 w-full h-9 px-3 rounded-lg border border-gray-200 text-[12px] sm:text-[13px] text-gray-700 focus:outline-none focus:border-brand-primary"
            />
          )}
        </div>
        <div className="flex gap-2 px-5 py-4 justify-end">
          {kind !== "alert" && (
            <button
              autoFocus={kind === "confirm"}
              onClick={cancel}
              className="h-9 px-4 rounded-lg border border-gray-200 text-gray-600 text-[12px] font-bold hover:bg-gray-50"
            >
              {opts.cancelText || "Cancel"}
            </button>
          )}
          <button
            autoFocus={kind === "alert"}
            onClick={ok}
            className={`h-9 px-5 rounded-lg ${t.button} text-white text-[12px] font-bold`}
          >
            {opts.confirmText || (kind === "alert" ? "OK" : "Confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

// one popup at a time: each call waits for the previous one to close
let queue = Promise.resolve();

function open(kind, message, opts = {}) {
  const run = () =>
    new Promise((resolve) => {
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);
      let done = false;
      const onAnswer = (v) => {
        if (done) return;
        done = true;
        root.unmount();
        host.remove();
        resolve(v);
      };
      root.render(<Dialog kind={kind} message={String(message ?? "")} opts={opts || {}} onAnswer={onAnswer} />);
    });
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}

export const appAlert = (message, opts) => open("alert", message, opts).then(() => undefined);
export const appConfirm = (message, opts) => open("confirm", message, opts);
export const appPrompt = (message, opts) => open("prompt", message, opts);
