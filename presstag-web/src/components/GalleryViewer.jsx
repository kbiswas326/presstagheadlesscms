'use client';
// The photo-gallery part of a gallery post (picture, title, caption, text,
// thumbnails and a full-screen view), for the templates other than Classic.
// The page around it (title, featured image, byline, sidebar, tags, author,
// Read More) is the template's own article design. Classic keeps GalleryClient.
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { FaTimes, FaChevronLeft, FaChevronRight, FaSearchPlus, FaTh } from 'react-icons/fa';
import AdSpot from './AdSpot';
import { getImageUrl } from '@/lib/imageHelper';
import wrapTables from '@/lib/wrapTables';
import cleanPastedHtml from '@/lib/cleanPastedHtml';

export default function GalleryViewer({ images: rawImages, content = '', proseClass = '' }) {
  const images = Array.isArray(rawImages) ? rawImages : [];
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const count = images.length;
  const next = (e) => { e?.stopPropagation(); setIndex((i) => (i + 1) % Math.max(1, count)); };
  const prev = (e) => { e?.stopPropagation(); setIndex((i) => (i - 1 + Math.max(1, count)) % Math.max(1, count)); };

  useEffect(() => {
    if (!open) return undefined;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, count]);

  const current = images[index] || null;
  const heading = current?.heading || current?.title || current?.caption || `Image ${index + 1}`;
  const navBtn = 'px-3 py-2 rounded-lg border border-gray-200 hover:border-[var(--primary-color)] hover:text-[var(--primary-color)] disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div>
      <div className="flex items-center justify-between mb-6 gap-4">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <FaTh style={{ color: 'var(--primary-color)' }} aria-hidden="true" />
          Gallery Photos <span className="text-gray-500 text-lg font-normal">({count})</span>
        </h2>
        <div className="flex items-center gap-2">
          <button type="button" onClick={prev} disabled={count <= 1} className={navBtn} aria-label="Previous image"><FaChevronLeft /></button>
          <div className="text-sm text-gray-500 tabular-nums">{count ? `${index + 1} / ${count}` : '0 / 0'}</div>
          <button type="button" onClick={next} disabled={count <= 1} className={navBtn} aria-label="Next image"><FaChevronRight /></button>
        </div>
      </div>

      <AdSpot position="article_top" />

      {current ? (
        <div className="my-8">
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4">{heading}</h2>
          <figure className="w-full mb-4 overflow-hidden border border-gray-100 cursor-pointer" onClick={() => setOpen(true)}>
            <div className="relative w-full" style={{ aspectRatio: '16/9' }}>
              <Image src={getImageUrl(current)} alt={current?.alt || current?.caption || `Gallery image ${index + 1}`} fill sizes="(max-width: 1024px) 100vw, 800px" className="object-cover" />
              <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition hover:bg-black/10 hover:opacity-100">
                <FaSearchPlus className="text-white drop-shadow-lg" size={32} aria-hidden="true" />
              </div>
            </div>
            {current?.caption ? <figcaption className="p-3 text-center text-sm text-gray-800 border-t border-gray-100 bg-white">{current.caption}</figcaption> : null}
          </figure>
          {current?.description ? <div className={proseClass}><p>{current.description}</p></div> : null}
          {count > 1 ? (
            <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
              {images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`relative w-20 h-14 rounded-lg overflow-hidden border flex-shrink-0 ${i === index ? 'ring-2 ring-[var(--primary-color)] border-[var(--primary-color)]' : 'border-gray-200 hover:border-gray-300'}`}
                  aria-label={`Go to image ${i + 1}`}
                >
                  <Image src={getImageUrl(img)} alt="" fill sizes="80px" className="object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="text-center py-20 text-gray-500">No gallery images found.</div>
      )}

      <AdSpot position="article_bottom" />

      {content ? <div className={`mt-12 ${proseClass}`} dangerouslySetInnerHTML={{ __html: wrapTables(cleanPastedHtml(content)) }} /> : null}

      {open && current ? (
        <div className="fixed inset-0 z-[1000] bg-black/95 flex items-center justify-center" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Gallery">
          <button type="button" className="absolute top-4 right-4 p-2 text-white/70 hover:text-white" onClick={() => setOpen(false)} aria-label="Close"><FaTimes size={32} /></button>
          <button type="button" className="absolute left-4 p-4 text-white/70 hover:text-white hover:bg-white/10 rounded-full" onClick={prev} aria-label="Previous image"><FaChevronLeft size={40} /></button>
          <div className="relative w-full h-full max-w-6xl max-h-[90vh] p-4" onClick={(e) => e.stopPropagation()}>
            <div className="relative w-full h-full"><Image src={getImageUrl(current)} alt={current?.alt || current?.caption || `Gallery image ${index + 1}`} fill sizes="100vw" className="object-contain" /></div>
            {current?.caption ? <div className="absolute bottom-8 left-0 right-0 text-center"><p className="text-white/90 text-lg font-medium bg-black/50 inline-block px-6 py-2 rounded-full">{current.caption}</p></div> : null}
            <div className="absolute top-4 left-4 text-white/80 font-mono text-sm">{index + 1} / {count}</div>
          </div>
          <button type="button" className="absolute right-4 p-4 text-white/70 hover:text-white hover:bg-white/10 rounded-full" onClick={next} aria-label="Next image"><FaChevronRight size={40} /></button>
        </div>
      ) : null}
    </div>
  );
}
