// The red "LIVE" mark on a live blog's article page, next to the category
// label. It is drawn on the server from the post's isLive flag (an ended live
// blog has isLive false, so it shows nothing) and has a fixed size, so the
// headline never moves. The dot pulses only for readers who allow motion.
export default function LiveBadge({ live, className = '' }) {
  if (!live) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm bg-red-600 px-2 py-0.5 text-[11px] font-extrabold uppercase leading-[18px] tracking-[0.12em] text-white ${className}`}
    >
      <span className="relative flex h-2 w-2 flex-none" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
      </span>
      <span aria-hidden="true">Live</span>
      <span className="sr-only">Live blog, updating now</span>
    </span>
  );
}
