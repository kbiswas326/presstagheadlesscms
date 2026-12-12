"use client";

// Phones only: "Add to Home Screen" in the menu. On Android Chrome it opens the
// browser's own install prompt; elsewhere (iPhone Safari) it shows the two taps to do.
import { useEffect, useState } from "react";
import { Smartphone, Share, MoreVertical, PlusSquare, X } from "lucide-react";

let deferredPrompt = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
  });
}

function isInstalled() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export default function InstallAppButton({ className = "", textClass = "" }) {
  const [installed, setInstalled] = useState(true);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    setInstalled(isInstalled());
  }, []);

  if (installed) return null;

  const onClick = async () => {
    if (deferredPrompt) {
      const p = deferredPrompt;
      deferredPrompt = null;
      try {
        await p.prompt();
        const choice = await p.userChoice;
        if (choice?.outcome === "accepted") setInstalled(true);
        return;
      } catch {}
    }
    setHelp(true);
  };

  const ios = isIOS();

  return (
    <>
      <button onClick={onClick} className={`md:hidden w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-colors ${className}`}>
        <Smartphone size={18} className={textClass} />
        <span className={`text-sm ${textClass}`}>Add to Home Screen</span>
      </button>
      {help ? (
        <div className="md:hidden fixed inset-0 z-[60] flex items-end bg-black/40" onClick={() => setHelp(false)}>
          <div
            className="w-full rounded-t-2xl bg-white dark:bg-gray-900 p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-gray-900 dark:text-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-3">
              <h3 className="text-base font-semibold">Add the admin to your home screen</h3>
              <button onClick={() => setHelp(false)} aria-label="Close" className="w-8 h-8 -m-1 flex items-center justify-center text-gray-500">
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">It then opens full-screen like an app, without the browser bars.</p>
            <ol className="space-y-3 text-sm">
              {ios ? (
                <>
                  <li className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center shrink-0"><Share size={16} /></span>
                    Tap the Share button in Safari&apos;s toolbar.
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center shrink-0"><PlusSquare size={16} /></span>
                    Choose &quot;Add to Home Screen&quot;, then Add.
                  </li>
                </>
              ) : (
                <>
                  <li className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center shrink-0"><MoreVertical size={16} /></span>
                    Tap the browser menu (⋮) at the top right.
                  </li>
                  <li className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center shrink-0"><PlusSquare size={16} /></span>
                    Choose &quot;Add to Home screen&quot; or &quot;Install app&quot;.
                  </li>
                </>
              )}
            </ol>
          </div>
        </div>
      ) : null}
    </>
  );
}
