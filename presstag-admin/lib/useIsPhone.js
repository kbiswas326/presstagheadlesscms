"use client";

import { useEffect, useState } from "react";

// Phone layout applies below Tailwind's md breakpoint (768px).
// Every phone-only change keys off this or a max-md: class, so desktop is untouched.
export const PHONE_QUERY = "(max-width: 767px)";

export function isPhoneNow() {
  return typeof window !== "undefined" && window.matchMedia(PHONE_QUERY).matches;
}

export default function useIsPhone() {
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isPhone;
}

// The top bar's menu button and the sidebar talk through this window event.
export const OPEN_MENU_EVENT = "pt:open-phone-menu";
export function openPhoneMenu() {
  window.dispatchEvent(new Event(OPEN_MENU_EVENT));
}

// TinyMCE settings for phones: the toolbar wraps onto more rows so every button
// stays reachable, and the File/Edit/View menu row is dropped. Desktop gets `init` unchanged.
export function withPhoneEditor(init) {
  if (!isPhoneNow()) return init;
  return { ...init, toolbar_mode: "wrap", menubar: false, toolbar_sticky: false };
}
