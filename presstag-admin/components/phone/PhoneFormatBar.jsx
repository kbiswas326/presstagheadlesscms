"use client";

// Phones only: while you type in a text editor, a row of large formatting buttons
// sits just above the keyboard (bold, italic, heading, link, quote, list, photo,
// undo). It drives the TinyMCE editor that has focus, through TinyMCE's own commands.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bold, Italic, Heading2, Heading3, Link2, Quote, List, ListOrdered, ImagePlus, Undo2, ChevronDown } from "lucide-react";

// Open the editor's own photo picker (camera, phone photos, media library) straight
// away, instead of TinyMCE's image dialog first.
function openPhotoPicker(ed) {
  let picker = null;
  try { picker = ed.options?.get?.("file_picker_callback"); } catch {}
  if (!picker) picker = ed.settings?.file_picker_callback;
  if (typeof picker === "function") {
    window.tinymce?.setActive?.(ed);
    picker.call(ed, () => {}, "", { filetype: "image" });
  } else {
    ed.execCommand("mceImage");
  }
}

const BUTTONS = [
  { key: "bold", icon: Bold, label: "Bold", run: (ed) => ed.execCommand("Bold"), on: (ed) => ed.queryCommandState("Bold") },
  { key: "italic", icon: Italic, label: "Italic", run: (ed) => ed.execCommand("Italic"), on: (ed) => ed.queryCommandState("Italic") },
  { key: "h2", icon: Heading2, label: "Heading", run: (ed) => ed.execCommand("mceToggleFormat", false, "h2"), on: (ed) => ed.formatter.match("h2") },
  { key: "h3", icon: Heading3, label: "Subheading", run: (ed) => ed.execCommand("mceToggleFormat", false, "h3"), on: (ed) => ed.formatter.match("h3") },
  { key: "link", icon: Link2, label: "Link", run: (ed) => ed.execCommand("mceLink") },
  { key: "quote", icon: Quote, label: "Quote", run: (ed) => ed.execCommand("mceBlockQuote"), on: (ed) => ed.formatter.match("blockquote") },
  { key: "ul", icon: List, label: "Bullet list", run: (ed) => ed.execCommand("InsertUnorderedList"), on: (ed) => ed.queryCommandState("InsertUnorderedList") },
  { key: "ol", icon: ListOrdered, label: "Numbered list", run: (ed) => ed.execCommand("InsertOrderedList"), on: (ed) => ed.queryCommandState("InsertOrderedList") },
  { key: "image", icon: ImagePlus, label: "Photo", run: openPhotoPicker },
  { key: "undo", icon: Undo2, label: "Undo", run: (ed) => ed.execCommand("Undo") },
];

export default function PhoneFormatBar({ onActiveChange }) {
  const [editor, setEditor] = useState(null);
  const [states, setStates] = useState({});
  const [bottom, setBottom] = useState(0);
  const hideTimer = useRef(null);

  // Find editors as TinyMCE creates them, and follow focus.
  useEffect(() => {
    const hooked = new WeakSet();
    const hook = (ed) => {
      if (!ed || hooked.has(ed)) return;
      hooked.add(ed);
      const refresh = () => {
        const next = {};
        for (const b of BUTTONS) {
          try { next[b.key] = b.on ? Boolean(b.on(ed)) : false; } catch { next[b.key] = false; }
        }
        setStates(next);
      };
      ed.on("focus", () => {
        clearTimeout(hideTimer.current);
        setEditor(ed);
        refresh();
      });
      ed.on("blur", () => {
        // A tap on our own bar blurs nothing (pointerdown is cancelled), so this is a real blur.
        hideTimer.current = setTimeout(() => setEditor((cur) => (cur === ed ? null : cur)), 150);
      });
      ed.on("NodeChange", refresh);
    };
    let tm = null;
    const onAdd = (e) => hook(e.editor);
    const attach = () => {
      tm = window.tinymce;
      if (!tm) return false;
      (tm.get?.() || []).forEach(hook);
      tm.on("AddEditor", onAdd);
      return true;
    };
    let poll = null;
    if (!attach()) {
      poll = setInterval(() => attach() && clearInterval(poll), 800);
    }
    return () => {
      clearInterval(poll);
      clearTimeout(hideTimer.current);
      try { tm?.off("AddEditor", onAdd); } catch {}
    };
  }, []);

  // Keep the bar on top of the on-screen keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const place = () => setBottom(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    place();
    vv.addEventListener("resize", place);
    vv.addEventListener("scroll", place);
    return () => {
      vv.removeEventListener("resize", place);
      vv.removeEventListener("scroll", place);
    };
  }, []);

  useEffect(() => {
    onActiveChange?.(Boolean(editor));
  }, [editor, onActiveChange]);

  if (!editor || typeof document === "undefined") return null;

  const tap = (b) => (e) => {
    e.preventDefault(); // keep the keyboard open and the cursor where it is
    try {
      editor.focus();
      b.run(editor);
      editor.nodeChanged();
    } catch {}
    // The photo sheet covers the screen: step out of its way until typing resumes.
    if (b.key === "image") setEditor(null);
  };

  return createPortal(
    <div
      className="md:hidden fixed inset-x-0 z-50 border-t border-gray-200 dark:border-white/10 bg-white dark:bg-gray-900 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]"
      style={{ bottom }}
      role="toolbar"
      aria-label="Formatting"
    >
      <div className="flex items-center">
        <div className="flex-1 flex items-center overflow-x-auto px-1 py-1.5 [scrollbar-width:none]">
          {BUTTONS.map((b) => (
            <button
              key={b.key}
              type="button"
              aria-label={b.label}
              aria-pressed={b.on ? Boolean(states[b.key]) : undefined}
              onPointerDown={tap(b)}
              onClick={(e) => e.preventDefault()}
              className={`shrink-0 w-11 h-11 flex items-center justify-center rounded-lg ${
                states[b.key] ? "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" : "text-gray-700 dark:text-gray-200"
              }`}
            >
              <b.icon size={20} />
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Hide keyboard"
          onPointerDown={(e) => {
            e.preventDefault();
            try { editor.getBody()?.blur(); editor.getWin()?.blur(); } catch {}
            setEditor(null);
          }}
          className="shrink-0 w-12 h-11 flex items-center justify-center border-l border-gray-200 dark:border-white/10 text-gray-500"
        >
          <ChevronDown size={20} />
        </button>
      </div>
    </div>,
    document.body
  );
}
