'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Img } from '@/lib/types';

/** Galería del trabajo con lightbox accesible (<dialog> nativo: foco atrapado y Esc). */
export function WorkGallery({ images, title }: { images: Img[]; title: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const open = (i: number, opener: HTMLButtonElement) => {
    openerRef.current = opener;
    setIndex(i);
  };
  const close = useCallback(() => setIndex(null), []);
  const go = useCallback(
    (delta: number) =>
      setIndex((i) => (i === null ? i : (i + delta + images.length) % images.length)),
    [images.length],
  );

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (index !== null && !d.open) d.showModal();
    if (index === null && d.open) {
      d.close();
      openerRef.current?.focus();
    }
  }, [index]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, go]);

  if (!images.length) return null;
  const current = index !== null ? images[index] : null;
  const [first, ...rest] = images;

  return (
    <>
      <div className="grid gap-4">
        {[first!, ...rest].map((img, i) => (
          <button
            key={img.url}
            type="button"
            onClick={(e) => open(i, e.currentTarget)}
            className="group block overflow-hidden rounded-card bg-koma-line focus-visible:outline-offset-4"
            aria-label={`Ampliar imagen ${i + 1} de ${images.length}: ${img.alt}`}
          >
            <Image
              src={img.url}
              alt={img.alt}
              width={img.width}
              height={img.height}
              sizes="(min-width: 1024px) 800px, 100vw"
              priority={i === 0}
              className="mx-auto h-auto max-h-[85vh] w-auto max-w-full cursor-zoom-in object-contain transition-transform duration-500 group-hover:scale-[1.01]"
            />
          </button>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        aria-label={`Imágenes de ${title}`}
        onClose={close}
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
        className="m-0 h-full max-h-none w-full max-w-none bg-koma-black/95 p-0 text-koma-off backdrop:bg-koma-black/80"
      >
        {current ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between px-4 py-3">
              <p aria-live="polite" className="text-sm text-[#A5A5AC]">
                {index! + 1} de {images.length}
              </p>
              <button
                type="button"
                onClick={close}
                className="rounded-full px-4 py-2 font-semibold hover:bg-white/10"
                aria-label="Cerrar"
              >
                Cerrar ✕
              </button>
            </div>
            <div className="relative flex-1">
              <Image
                src={current.url}
                alt={current.alt}
                fill
                sizes="100vw"
                className="object-contain"
              />
            </div>
            <p className="px-4 py-3 text-center text-sm text-[#A5A5AC]">{current.alt}</p>
            {images.length > 1 ? (
              <div className="flex justify-center gap-3 pb-6">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  className="rounded-full border border-white/30 px-5 py-2 hover:bg-white/10"
                  aria-label="Imagen anterior"
                >
                  ← Anterior
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  className="rounded-full border border-white/30 px-5 py-2 hover:bg-white/10"
                  aria-label="Imagen siguiente"
                >
                  Siguiente →
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
