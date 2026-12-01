import type { SocialLinks as Links } from '@komadeck/shared/types';

const labels: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  x: 'X',
  youtube: 'YouTube',
};

export function SocialLinks({ links, website }: { links: Links; website?: string | null }) {
  const entries = Object.entries(links).filter(
    ([, url]) => typeof url === 'string' && /^https?:\/\//.test(url),
  );
  if (!entries.length && !website) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Redes y web">
      {website ? (
        <li>
          <a
            href={website}
            rel="noopener noreferrer"
            target="_blank"
            className="rounded-full border border-koma-line bg-white px-3 py-1.5 text-sm font-medium hover:border-koma-ink"
          >
            Web
          </a>
        </li>
      ) : null}
      {entries.map(([key, url]) => (
        <li key={key}>
          <a
            href={url}
            rel="noopener noreferrer me"
            target="_blank"
            className="rounded-full border border-koma-line bg-white px-3 py-1.5 text-sm font-medium hover:border-koma-ink"
          >
            {labels[key] ?? key}
          </a>
        </li>
      ))}
    </ul>
  );
}
