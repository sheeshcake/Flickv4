/** Minimal M3U/M3U8 playlist parser (no React Native imports so it is unit-testable). */
export interface M3uEntry {
  name: string;
  url: string;
  group?: string;
  logo?: string;
}

const ATTR_RE = /([A-Za-z0-9_-]+)="([^"]*)"/g;

export const parseM3u = (text: string): M3uEntry[] => {
  const entries: M3uEntry[] = [];
  let pending: { name: string; group?: string; logo?: string } | null = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (/^#EXTINF:/i.test(line)) {
      const rest = line.replace(/^#EXTINF:\s*-?\d+(\.\d+)?/i, '');
      const attrs: Record<string, string> = {};
      for (const m of rest.matchAll(ATTR_RE)) attrs[m[1].toLowerCase()] = m[2];
      const withoutAttrs = rest.replace(ATTR_RE, '');
      const comma = withoutAttrs.indexOf(',');
      const display = (comma >= 0 ? withoutAttrs.slice(comma + 1) : '').trim();
      const name = display || attrs['tvg-name'] || '';
      pending = name
        ? {
            name,
            group: attrs['group-title'] || undefined,
            logo: attrs['tvg-logo'] || undefined,
          }
        : null;
      continue;
    }

    if (line.startsWith('#')) continue;
    if (!pending) continue;

    try {
      const href = new URL(line).href;
      if (href.startsWith('http://') || href.startsWith('https://')) {
        entries.push({ ...pending, url: href });
      }
    } catch {
      /* skip invalid URLs */
    }
    pending = null;
  }
  return entries;
};
