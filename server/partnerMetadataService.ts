import dns from 'node:dns/promises';
import net from 'node:net';
import { AuthorizationError } from './staffAuthService.ts';

export interface PartnerMetadataResult {
  websiteUrl: string;
  companyName: string;
  logoUrl: string;
  previewImageUrl: string;
  fetchStatus: 'fetched' | 'fallback';
  warning?: string;
}

export interface PartnerMetadataDeps {
  fetchImpl?: typeof fetch;
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  timeoutMs?: number;
}

const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 512 * 1024;
const DEFAULT_TIMEOUT_MS = 6000;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return null;
    result = (result << 8) | num;
  }
  return result >>> 0;
}

function inIpv4Cidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (0xffffffff << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const kind = net.isIP(ip);
  if (kind === 0) return false;

  if (kind === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    const blockedCidrs: Array<[string, number]> = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10],
      ['127.0.0.0', 8],
      ['169.254.0.0', 16],
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4],
      ['240.0.0.0', 4],
    ];
    return blockedCidrs.some(([base, prefix]) => inIpv4Cidr(ipInt, base, prefix));
  }

  // IPv6 checks: unspecified, loopback, IPv4-mapped, ULA (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIP(mapped) === 4) {
      return isBlockedIpAddress(mapped);
    }
    return true;
  }
  const firstHextetHex = ip.split(':')[0] || '0';
  const firstHextet = Number.parseInt(firstHextetHex, 16);
  if (!Number.isFinite(firstHextet)) return true;
  if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

export function assertValidPublicPartnerUrl(rawInput: string): URL {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new AuthorizationError(400, 'INVALID_PARTNER_URL', 'Please enter a travel partner website URL.');
  }
  if (trimmed.length > MAX_URL_LENGTH || /[\s<>"'`]/.test(trimmed) || trimmed.includes('..')) {
    throw new AuthorizationError(
      400,
      'INVALID_PARTNER_URL',
      'Website URL is too long or contains unsupported characters.'
    );
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new AuthorizationError(
      400,
      'INVALID_PARTNER_URL',
      'Enter a valid website address (for example https://partner-safaris.com).'
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AuthorizationError(
      400,
      'UNSAFE_PARTNER_URL',
      'Only standard web addresses (https:// or http://) are allowed.'
    );
  }

  if (parsed.username || parsed.password) {
    throw new AuthorizationError(
      400,
      'UNSAFE_PARTNER_URL',
      'Website URLs containing embedded credentials are not permitted.'
    );
  }

  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    throw new AuthorizationError(
      400,
      'UNSAFE_PARTNER_URL',
      'Non-standard website ports are not permitted.'
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (
    !host ||
    !host.includes('.') ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    throw new AuthorizationError(
      400,
      'UNSAFE_PARTNER_URL',
      'Private, local, or internal network hostnames are not permitted.'
    );
  }

  const strippedIp = host.replace(/^\[|\]$/g, '');
  if (net.isIP(strippedIp) !== 0) {
    if (isBlockedIpAddress(strippedIp)) {
      throw new AuthorizationError(
        400,
        'UNSAFE_PARTNER_URL',
        'Private or reserved IP addresses are not permitted.'
      );
    }
    // Reject bare public IP addresses as well for partner brand consistency & safety
    throw new AuthorizationError(
      400,
      'INVALID_PARTNER_URL',
      'Please enter the travel partner’s official domain name rather than a raw IP address.'
    );
  }

  return parsed;
}

async function assertSafeTargetDns(
  url: URL,
  deps?: PartnerMetadataDeps
): Promise<void> {
  const lookup =
    deps?.dnsLookup ??
    ((hostname: string) => dns.lookup(hostname, { all: true }));

  let records: Array<{ address: string; family: number }> = [];
  try {
    records = await lookup(url.hostname);
  } catch {
    // Network/DNS resolution failures for external domains are handled as fallback during fetch
    return;
  }

  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new AuthorizationError(
        400,
        'UNSAFE_PARTNER_URL',
        'Destination resolves to a private or restricted network address.'
      );
    }
  }
}

export function deriveCompanyNameFromHost(hostname: string): string {
  const cleanHost = hostname.replace(/^www\./i, '').toLowerCase();
  const baseLabel = cleanHost.split('.')[0] || cleanHost;
  const words = baseLabel
    .split(/[-_]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (words.length === 0) return cleanHost;
  return words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 120);
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 126
        ? String.fromCharCode(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 126
        ? String.fromCharCode(code)
        : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function resolveSafeHttpsResourceUrl(rawCandidate: string | undefined, baseUrl: string): string {
  const candidate = (rawCandidate || '').trim();
  if (!candidate || candidate.length > MAX_URL_LENGTH || /[\s<>"']/.test(candidate)) {
    return '';
  }
  if (/^(javascript|data|vbscript|file):/i.test(candidate)) {
    return '';
  }
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') {
      return '';
    }
    if (resolved.protocol === 'http:') {
      resolved.protocol = 'https:';
    }
    const host = resolved.hostname.toLowerCase();
    if (
      !host ||
      host.includes('..') ||
      BLOCKED_HOSTNAMES.has(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      isBlockedIpAddress(host)
    ) {
      return '';
    }
    const out = resolved.toString();
    if (out.length > MAX_URL_LENGTH || out.includes('..')) {
      return '';
    }
    return out;
  } catch {
    return '';
  }
}

export function extractPartnerMetadataFromHtml(
  html: string,
  pageUrl: string
): {
  companyName: string;
  logoUrl: string;
  previewImageUrl: string;
} {
  const metaValues: Record<string, string> = {};
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of metaTags.slice(0, 120)) {
    const attrs = parseAttributes(tag);
    const key = (attrs.property || attrs.name || '').toLowerCase();
    const content = attrs.content || '';
    if (key && content && !(key in metaValues)) {
      metaValues[key] = content;
    }
  }

  let htmlTitle = '';
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    htmlTitle = decodeHtmlEntities(titleMatch[1]).slice(0, 140);
  }

  const parsedPage = new URL(pageUrl);
  const rawTitleCandidate =
    metaValues['og:site_name'] ||
    metaValues['application-name'] ||
    metaValues['og:title'] ||
    metaValues['twitter:title'] ||
    htmlTitle ||
    '';

  let companyName = rawTitleCandidate
    .replace(/\s*[|\-–—]\s*(home|official website|welcome).*$/i, '')
    .trim()
    .slice(0, 120);

  if (companyName.length < 2) {
    companyName = deriveCompanyNameFromHost(parsedPage.hostname);
  }

  const previewCandidate =
    metaValues['og:image:secure_url'] ||
    metaValues['og:image'] ||
    metaValues['twitter:image'] ||
    metaValues['twitter:image:src'] ||
    '';
  const previewImageUrl = resolveSafeHttpsResourceUrl(previewCandidate, pageUrl);

  let logoCandidate = metaValues['og:logo'] || '';
  if (!logoCandidate) {
    const linkTags = html.match(/<link\b[^>]*>/gi) || [];
    const iconCandidates: Array<{ priority: number; href: string }> = [];
    for (const tag of linkTags.slice(0, 80)) {
      const attrs = parseAttributes(tag);
      const rel = (attrs.rel || '').toLowerCase();
      const href = attrs.href || '';
      if (!href) continue;
      if (rel.includes('apple-touch-icon')) {
        iconCandidates.push({ priority: 1, href });
      } else if (rel === 'icon' || rel === 'shortcut icon') {
        iconCandidates.push({ priority: 2, href });
      }
    }
    iconCandidates.sort((a, b) => a.priority - b.priority);
    logoCandidate = iconCandidates[0]?.href || '';
  }

  const logoUrl = resolveSafeHttpsResourceUrl(logoCandidate, pageUrl);

  return {
    companyName,
    logoUrl,
    previewImageUrl,
  };
}

async function readResponseTextBounded(resp: Response, maxBytes: number): Promise<string> {
  if (!resp.body) {
    const txt = await resp.text();
    return txt.slice(0, maxBytes);
  }
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks, total).toString('utf8');
}

function toCanonicalHttpsUrl(url: URL): string {
  const canonical = new URL(url.toString());
  canonical.protocol = 'https:';
  canonical.hash = '';
  return canonical.toString().slice(0, MAX_URL_LENGTH);
}

export async function fetchPartnerWebsiteMetadata(
  rawUrl: string,
  deps?: PartnerMetadataDeps
): Promise<PartnerMetadataResult> {
  let currentUrl = assertValidPublicPartnerUrl(rawUrl);
  await assertSafeTargetDns(currentUrl, deps);

  const fetchImpl = deps?.fetchImpl ?? fetch;
  const timeoutMs = deps?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const canonicalFallbackUrl = toCanonicalHttpsUrl(currentUrl);
  const hostFallbackName = deriveCompanyNameFromHost(currentUrl.hostname);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      response = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'User-Agent': 'AmboseliManjaroPartnerPreview/1.0 (+https://manjarowildlife.com)',
        },
      });

      if (
        response.status === 301 ||
        response.status === 302 ||
        response.status === 303 ||
        response.status === 307 ||
        response.status === 308
      ) {
        const locationHeader = response.headers.get('location');
        if (!locationHeader || hop === MAX_REDIRECTS) {
          break;
        }
        const nextUrl = assertValidPublicPartnerUrl(
          new URL(locationHeader, currentUrl).toString()
        );
        await assertSafeTargetDns(nextUrl, deps);
        currentUrl = nextUrl;
        continue;
      }

      break;
    }

    const storedWebsiteUrl = toCanonicalHttpsUrl(currentUrl);

    if (!response || !response.ok) {
      return {
        websiteUrl: storedWebsiteUrl,
        companyName: deriveCompanyNameFromHost(currentUrl.hostname),
        logoUrl: '',
        previewImageUrl: '',
        fetchStatus: 'fallback',
        warning:
          'The partner website restricted automated preview access. The domain name was prepared automatically so you can still save.',
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        websiteUrl: storedWebsiteUrl,
        companyName: deriveCompanyNameFromHost(currentUrl.hostname),
        logoUrl: '',
        previewImageUrl: '',
        fetchStatus: 'fallback',
        warning:
          'Website did not return standard HTML metadata. Domain title prepared so you can save or refine it.',
      };
    }

    const html = await readResponseTextBounded(response, MAX_HTML_BYTES);
    const extracted = extractPartnerMetadataFromHtml(html, currentUrl.toString());

    return {
      websiteUrl: storedWebsiteUrl,
      companyName: extracted.companyName,
      logoUrl: extracted.logoUrl,
      previewImageUrl: extracted.previewImageUrl,
      fetchStatus: 'fetched',
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      throw err;
    }
    return {
      websiteUrl: canonicalFallbackUrl,
      companyName: hostFallbackName,
      logoUrl: '',
      previewImageUrl: '',
      fetchStatus: 'fallback',
      warning:
        'Could not reach the partner website automatically right now. The website URL and domain title are ready to save.',
    };
  } finally {
    clearTimeout(timer);
  }
}
