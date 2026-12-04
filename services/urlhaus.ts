import { UrlHausEntry } from '../types';
import { fetchWithCors } from './http';

export const URLHAUS_MIRROR_TARGETS = [
    'https://raw.githubusercontent.com/curbengh/malware-filter/gh-pages/urlhaus-filter-online.txt',
    'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-online.txt',
];

const MAX_BROWSER_ENTRIES = 2000;

export const parseUrlHausMirror = (text: string, limit = MAX_BROWSER_ENTRIES): UrlHausEntry[] => {
    const entries: UrlHausEntry[] = [];
    const seen = new Set<string>();
    const lines = text.split('\n');
    let updatedAt = new Date().toISOString();

    for (let i = 0; i < Math.min(lines.length, 15); i++) {
        const match = lines[i].match(/^!\s*Updated:\s*(.+)$/i);
        if (match) {
            updatedAt = match[1].trim();
            break;
        }
    }

    for (const rawLine of lines) {
        if (entries.length >= limit) break;
        const trimmed = rawLine.trim();
        if (!trimmed || trimmed.startsWith('!') || trimmed.startsWith('#')) continue;

        let clean = trimmed.startsWith('||') ? trimmed.slice(2) : trimmed;
        clean = clean.replace(/\^(?:\$[a-z0-9,=_-]+)?$/i, '').trim();
        if (!clean || /https?:\/[^/]/i.test(clean)) continue;

        const urlValue = clean.includes('/')
            ? (/^https?:\/\//i.test(clean) ? clean : `http://${clean}`)
            : `http://${clean}/`;

        if (seen.has(urlValue)) continue;
        seen.add(urlValue);

        entries.push({
            id: `uh-${entries.length + 1}`,
            dateadded: updatedAt,
            url: urlValue,
            url_status: 'online',
            last_online: updatedAt,
            threat: 'malware_download',
            tags: ['urlhaus', 'online'],
            urlhaus_link: 'https://urlhaus.abuse.ch/',
            reporter: 'urlhaus-mirror',
        });
    }

    return entries;
};

export const fetchUrlHaus = async (): Promise<UrlHausEntry[]> => {
    for (const mirrorUrl of URLHAUS_MIRROR_TARGETS) {
        try {
            const raw = await fetchWithCors(mirrorUrl, {
                validate: (text) => text.trim().length > 0 && !text.trim().startsWith('<'),
            });
            const entries = parseUrlHausMirror(raw);
            if (entries.length > 0) {
                return entries;
            }
        } catch {
            // Try next mirror
        }
    }

    console.warn('Failed to fetch URLhaus mirror feed.');
    return [];
};
