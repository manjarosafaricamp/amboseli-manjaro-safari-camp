import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useCampData } from '../contexts/CampDataContext';
import { CAMP_ASSETS } from '../lib/defaults';
import { sanitizeMediaUrl } from '../lib/firebase';

interface RouteSeoMeta {
  title: string;
  description: string;
  noindex?: boolean;
}

const CANONICAL_PUBLIC_ORIGIN = 'https://manjarowildlife.com';

const INDEXABLE_PUBLIC_ROUTES = new Set([
  '/',
  '/about',
  '/accommodation',
  '/camping',
  '/rates',
  '/partners',
  '/reserve',
  '/book',
  '/our-camp',
  '/experiences',
  '/dining',
  '/gallery',
  '/reviews',
  '/community',
  '/careers',
  '/location',
  '/contact',
]);

function normalizeCanonicalBase(rawUrl: string | undefined): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed || !/^https?:\/\/[^/\s]+/i.test(trimmed)) {
    return CANONICAL_PUBLIC_ORIGIN;
  }
  if (/^https?:\/\/(www\.)?manjarowildlife\.com$/i.test(trimmed)) {
    return CANONICAL_PUBLIC_ORIGIN;
  }
  return trimmed;
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function removeLinkTag(rel: string): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll(`link[rel="${rel}"]`).forEach((el) => el.remove());
}

export const SeoHeadManager: React.FC = () => {
  const { pathname } = useLocation();
  const { seo, hero, location, contact } = useCampData();

  useEffect(() => {
    const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const isAdmin = cleanPath.startsWith('/admin');
    const isPrivateTracking = cleanPath.startsWith('/booking/track');
    const isKnownPublic = INDEXABLE_PUBLIC_ROUTES.has(cleanPath);

    const pageOverrides = seo.pageSeo || {};
    const routeMetaMap: Record<string, RouteSeoMeta> = {
      '/': {
        title: seo.siteTitle || 'AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          seo.metaDescription ||
          "AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, offering Amboseli accommodation, camping, wildlife, birdwatching & Mount Kilimanjaro views.",
      },
      '/about': {
        title:
          pageOverrides['/about']?.title ||
          'About | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/about']?.description ||
          'Learn about AMBOSELI MANJARO — Game Lodge & Camping Site, home of Manjaro Wildlife Eco Camp inside Amboseli National Park with Mount Kilimanjaro views.',
      },
      '/accommodation': {
        title:
          pageOverrides['/accommodation']?.title ||
          'Amboseli Accommodation & Camping | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/accommodation']?.description ||
          "Explore luxury tents, game lodge suites, and camping in Amboseli National Park at AMBOSELI MANJARO, approximately 7 minutes' drive from Amboseli National Park Gate.",
      },
      '/camping': {
        title:
          pageOverrides['/camping']?.title ||
          'Camping in Amboseli National Park | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/camping']?.description ||
          "Pitch camp inside Amboseli National Park at AMBOSELI MANJARO, approximately 7 minutes' drive from Amboseli National Park Gate, with viewing deck evenings and Mount Kilimanjaro views.",
      },
      '/rates': {
        title:
          pageOverrides['/rates']?.title ||
          'Rates & Safari Packages | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/rates']?.description ||
          'View official accommodation rates, camping tariffs, and Amboseli safari packages at AMBOSELI MANJARO inside Amboseli National Park.',
      },
      '/partners': {
        title:
          pageOverrides['/partners']?.title ||
          'Trusted Travel Partners | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/partners']?.description ||
          'Meet our trusted tour operators and travel partners working with AMBOSELI MANJARO inside Amboseli National Park, Kenya.',
      },
      '/our-camp': {
        title:
          pageOverrides['/our-camp']?.title ||
          'Our Camp & Viewing Deck | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/our-camp']?.description ||
          'Experience our Amboseli safari lodge inside the park, evenings at the Viewing Deck, Mount Kilimanjaro views from Amboseli, and wildlife around camp.',
      },
      '/experiences': {
        title:
          pageOverrides['/experiences']?.title ||
          'Wildlife & Birdwatching in Amboseli | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/experiences']?.description ||
          'Discover Amboseli wildlife experiences, elephant sightings, and birdwatching in Amboseli from AMBOSELI MANJARO inside Amboseli National Park.',
      },
      '/dining': {
        title:
          pageOverrides['/dining']?.title ||
          'Viewing Deck & Dining | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/dining']?.description ||
          'Enjoy camp dining and golden evenings at the Viewing Deck overlooking Amboseli National Park with Mount Kilimanjaro views from Amboseli.',
      },
      '/gallery': {
        title:
          pageOverrides['/gallery']?.title ||
          'Photo & Video Gallery | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/gallery']?.description ||
          'Browse photographs and videos of AMBOSELI MANJARO — Game Lodge & Camping Site, wildlife, suites, and Mount Kilimanjaro views in Amboseli.',
      },
      '/location': {
        title:
          pageOverrides['/location']?.title ||
          'Location & Directions | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/location']?.description ||
          "Find AMBOSELI MANJARO inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with road and airstrip access details in southern Kenya.",
      },
      '/contact': {
        title:
          pageOverrides['/contact']?.title ||
          'Contact & Enquiries | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/contact']?.description ||
          'Contact AMBOSELI MANJARO — Game Lodge & Camping Site for Amboseli accommodation bookings, camping enquiries, and safari planning.',
      },
      '/reviews': {
        title:
          pageOverrides['/reviews']?.title ||
          'Guest Reviews | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/reviews']?.description ||
          'Read verified guest experiences shared by visitors to AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park.',
      },
      '/community': {
        title:
          pageOverrides['/community']?.title ||
          'Our Community | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/community']?.description ||
          'Discover community stories, people, and conservation stewardship connected to Amboseli National Park at AMBOSELI MANJARO.',
      },
      '/careers': {
        title:
          pageOverrides['/careers']?.title ||
          'Careers & Vacancies | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/careers']?.description ||
          'Explore current hospitality and safari camp job opportunities with AMBOSELI MANJARO in Amboseli National Park, Kenya.',
      },
      '/reserve': {
        title:
          pageOverrides['/reserve']?.title ||
          'Reserve Your Stay | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/reserve']?.description ||
          'Check availability and book Amboseli accommodation or camping at AMBOSELI MANJARO inside Amboseli National Park with full-payment reservation confirmation.',
      },
      '/book': {
        title:
          pageOverrides['/reserve']?.title ||
          'Reserve Your Stay | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
        description:
          pageOverrides['/reserve']?.description ||
          'Check availability and book Amboseli accommodation or camping at AMBOSELI MANJARO inside Amboseli National Park with full-payment reservation confirmation.',
      },
    };

    const meta: RouteSeoMeta = isAdmin
      ? {
          title: 'Management Portal | AMBOSELI MANJARO',
          description: 'Private management portal for AMBOSELI MANJARO.',
          noindex: true,
        }
      : isPrivateTracking
      ? {
          title: 'Check Your Reservation | AMBOSELI MANJARO',
          description: 'Private guest reservation verification portal for AMBOSELI MANJARO.',
          noindex: true,
        }
      : routeMetaMap[cleanPath] || {
          title: 'Page Not Found | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
          description:
            'AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park.',
          noindex: true,
        };

    document.title = meta.title;

    const origin = normalizeCanonicalBase(seo.canonicalUrl);
    const canonicalPath = cleanPath === '/book' ? '/reserve' : cleanPath;
    const canonicalHref =
      !meta.noindex && isKnownPublic
        ? `${origin}${canonicalPath === '/' ? '/' : canonicalPath}`
        : `${origin}/`;

    const primaryImg = sanitizeMediaUrl(hero.fallbackImageUrl) || CAMP_ASSETS.luxuryTent;
    const absoluteOgImage = primaryImg.startsWith('https://')
      ? primaryImg
      : `${origin}${primaryImg.startsWith('/') ? '' : '/'}${primaryImg}`;

    const robotsValue = meta.noindex || !seo.sitePublished ? 'noindex, nofollow' : 'index, follow';

    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag(
      'name',
      'keywords',
      seo.keywords ||
        'AMBOSELI MANJARO, Amboseli accommodation, camping in Amboseli National Park, Amboseli safari lodge, Amboseli wildlife experiences, birdwatching in Amboseli, Mount Kilimanjaro views from Amboseli'
    );
    upsertMetaTag('name', 'robots', robotsValue);
    upsertMetaTag('property', 'og:site_name', 'AMBOSELI MANJARO — GAME LODGE & CAMPING SITE');
    upsertMetaTag('property', 'og:title', cleanPath === '/' && seo.ogTitle ? seo.ogTitle : meta.title);
    upsertMetaTag(
      'property',
      'og:description',
      cleanPath === '/' && seo.ogDescription ? seo.ogDescription : meta.description
    );
    upsertMetaTag('property', 'og:url', canonicalHref);
    if (absoluteOgImage) {
      upsertMetaTag('property', 'og:image', absoluteOgImage);
      upsertMetaTag('name', 'twitter:image', absoluteOgImage);
    }
    upsertMetaTag('name', 'twitter:title', meta.title);
    upsertMetaTag('name', 'twitter:description', meta.description);

    if (!meta.noindex && isKnownPublic) {
      upsertLinkTag('canonical', canonicalHref);
    } else {
      removeLinkTag('canonical');
    }

    // Dynamic Schema.org LodgingBusiness structured data
    const structuredData: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'LodgingBusiness',
      name: 'AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        seo.metaDescription ||
        "AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, offering Amboseli accommodation, camping, wildlife experiences, birdwatching, and Mount Kilimanjaro views.",
      slogan: hero.subheadline || 'Inside Amboseli. Kilimanjaro in view.',
      url: `${origin}/`,
      image: absoluteOgImage || undefined,
      email: contact.officialEmail || undefined,
      telephone: contact.officialPhone || contact.whatsappNumber || undefined,
      hasMap: location.mapsUrl || 'https://maps.app.goo.gl/xxoKzDMUZTGYNUCm8?g_st=aw',
      address: {
        '@type': 'PostalAddress',
        streetAddress: location.coordinatesVerified && location.verifiedAddress ? location.verifiedAddress : undefined,
        addressLocality: 'Amboseli',
        addressRegion: 'Kajiado County',
        addressCountry: 'KE',
      },
    };

    if (
      location.coordinatesVerified &&
      typeof location.latitude === 'number' &&
      typeof location.longitude === 'number'
    ) {
      structuredData.geo = {
        '@type': 'GeoCoordinates',
        latitude: location.latitude,
        longitude: location.longitude,
      };
    }

    const existingScript = document.getElementById('manjaro-structured-data');
    if (existingScript) {
      existingScript.textContent = JSON.stringify(structuredData);
    } else {
      const script = document.createElement('script');
      script.id = 'manjaro-structured-data';
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(structuredData);
      document.head.appendChild(script);
    }
  }, [pathname, seo, hero, location, contact]);

  return null;
};
