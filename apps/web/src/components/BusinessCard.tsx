import Image from 'next/image';
import Link from 'next/link';
import type { BusinessCard as Card } from '@/lib/types';
import { Pill } from './ui';

export function BusinessCard({
  business,
  priority = false,
}: {
  business: Card;
  priority?: boolean;
}) {
  const meta = [business.sector, business.city].filter(Boolean).join(' · ');
  return (
    <article className="group relative">
      <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-koma-line">
        {business.cover ? (
          <Image
            src={business.cover.url}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            priority={priority}
          />
        ) : null}
        {business.isDemo ? <Pill className="absolute left-3 top-3 bg-white/90">Demo</Pill> : null}
      </div>
      <div className="mt-4 flex items-start gap-3">
        {business.logo ? (
          <Image
            src={business.logo}
            alt=""
            width={44}
            height={44}
            className="h-11 w-11 rounded-full object-cover"
          />
        ) : null}
        <div className="min-w-0">
          <h3 className="text-lg font-bold leading-snug">
            <Link
              href={`/${business.slug}`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {business.name}
            </Link>
          </h3>
          {meta ? <p className="text-sm text-koma-ink-muted">{meta}</p> : null}
          {business.tagline ? (
            <p className="mt-1 line-clamp-2 text-sm text-koma-ink-muted">{business.tagline}</p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
