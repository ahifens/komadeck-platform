import Image from 'next/image';
import Link from 'next/link';
import type { PublicWork } from '@/lib/types';

export function WorkCard({
  work,
  businessSlug,
  priority = false,
}: {
  work: PublicWork;
  businessSlug: string;
  priority?: boolean;
}) {
  const cover = work.images[0];
  return (
    <article className="group relative mb-6 break-inside-avoid">
      <div className="relative overflow-hidden rounded-card bg-koma-line">
        {cover ? (
          <Image
            src={cover.url}
            alt={cover.alt}
            width={cover.width}
            height={cover.height}
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.02]"
            priority={priority}
          />
        ) : (
          <div className="aspect-[4/3]" />
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <h3 className="font-display text-base font-bold">
          <Link
            href={`/${businessSlug}/trabajos/${work.slug}`}
            className="after:absolute after:inset-0"
          >
            {work.title}
          </Link>
        </h3>
        {work.category ? (
          <span className="shrink-0 text-sm text-koma-ink-muted">{work.category}</span>
        ) : null}
      </div>
    </article>
  );
}
