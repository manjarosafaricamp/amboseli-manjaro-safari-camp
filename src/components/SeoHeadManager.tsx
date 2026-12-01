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

const KNOWN_PUBLIC_ROUTES = new Set([
  '/',
  '/about',
  '/accommodation',
  '/reserve',
  '/book',
  '/booking/track',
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

export const SeoHeadManager: React.FC = () => {
  const { pathname } = useLocation();
  const { seo, hero, location, contact } = useCampData();

  useEffect(() => {
    const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const isAdmin = cleanPath.startsWith('/admin');
    const isKnownPublic = KNOWN_PUBLIC_ROUTES.has(cleanPath);

    const pageOverrides = seo.pageSeo || {};
    const routeMetaMap: Record<string, RouteSeoMeta> = {
      '/': {
        title: seo.siteTitle || 'AMBOSELI MANJARO – Game Lodge & Camping Site',
        description:
          seo.metaDescription ||
          'AMBOSELI MANJARO – Game Lodge & Camping Site, home of Manjaro Wildlife Eco Camp inside Amboseli National Park, 3 km from the park main gate, with Mount Kilimanjaro in full view.',
      },
      '/about': {
        title:
          pageOverrides['/about']?.title ||
          'About | AMBOSELI MANJARO – Game Lodge & Camping Site',
        description:
          pageOverrides['/about']?.description ||
          'AMBOSELI MANJARO – Game Lodge & Camping Site, home of Manjaro Wildlife Eco Camp inside Amboseli National Park, 3 km from the park main gate, with Mount Kilimanjaro in full view.',
      },
      '/accommodation': {
        title:
          pageOverrides['/accommodation']?.title ||
          'Accommodation | AMBOSELI MANJARO – Game Lodge & Camping Site',
        description:
          pageOverrides['/accommodation']?.description ||
          'Game Lodge & Camping Site inside Amboseli National Park, 3 km from the park main gate, with Mount Kilimanjaro in full view from within the camp.',
      },
      '/our-camp': {
        title:
          pageOverrides['/our-camp']?.title || 'Our Camp & Rare Wildlife | AMBOSELI MANJARO',
        description:
          pageOverrides['/our-camp']?.description ||
          'Evenings at the Viewing Deck, Mount Kilimanjaro in full view, and rare wildlife around camp at AMBOSELI MANJARO inside Amboseli National Park.',
      },
      '/experiences': {
        title:
          pageOverrides['/experiences']?.title || 'Wildlife & Experiences | AMBOSELI MANJARO',
        description:
          pageOverrides['/experiences']?.description ||
          'Around 70% chance of spotting rare wildlife around camp during your stay at AMBOSELI MANJARO, plus evenings at the Viewing Deck.',
      },
      '/dining': {
        title: pageOverrides['/dining']?.title || 'Viewing Deck & Dining | AMBOSELI MANJARO',
        description:
          pageOverrides['/dining']?.description ||
          'Evenings at the Viewing Deck at AMBOSELI MANJARO: watch the sun set over Amboseli, with Mount Kilimanjaro in sight.',
      },
      '/gallery': {
        title:
          pageOverrides['/gallery']?.title || 'Gallery | AMBOSELI MANJARO – Amboseli National Park',
        description:
          pageOverrides['/gallery']?.description ||
          'Photographs of AMBOSELI MANJARO – Game Lodge & Camping Site and Manjaro Wildlife Eco Camp inside Amboseli National Park.',
      },
      '/location': {
        title:
          pageOverrides['/location']?.title ||
          'Our Location | AMBOSELI MANJARO – Inside Amboseli National Park',
        description:
          pageOverrides['/location']?.description ||
          'Inside Amboseli National Park, 3 km from the park main gate. Travel information and directions for AMBOSELI MANJARO.',
      },
      '/contact': {
        title: pageOverrides['/contact']?.title || 'Contact & Booking | AMBOSELI MANJARO',
        description:
          pageOverrides['/contact']?.description ||
          'Book your stay or enquire directly with AMBOSELI MANJARO – Game Lodge & Camping Site inside Amboseli National Park.',
      },
      '/reviews': {
        title: pageOverrides['/reviews']?.title || 'Guest Reviews | AMBOSELI MANJARO',
        description:
          pageOverrides['/reviews']?.description ||
          'Experiences shared by guests who have visited AMBOSELI MANJARO – Game Lodge & Camping Site inside Amboseli National Park.',
      },
      '/community': {
        title: pageOverrides['/community']?.title || 'Our Community | AMBOSELI MANJARO',
        description:
          pageOverrides['/community']?.description ||
          'Stories, people and activities connected to Amboseli at AMBOSELI MANJARO.',
      },
      '/careers': {
        title: pageOverrides['/careers']?.title || 'Careers | AMBOSELI MANJARO',
        description:
          pageOverrides['/careers']?.description ||
          'Explore opportunities to work with our team in Amboseli at AMBOSELI MANJARO.',
      },
      '/reserve': {
        title:
          pageOverrides['/reserve']?.title || 'Reserve & Confirm Full Payment | AMBOSELI MANJARO',
        description:
          pageOverrides['/reserve']?.description ||
          'Reserve accommodation and submit full 100% upfront payment confirmation at AMBOSELI MANJARO.',
      },
      '/book': {
        title:
          pageOverrides['/reserve']?.title || 'Reserve & Confirm Full Payment | AMBOSELI MANJARO',
        description:
          pageOverrides['/reserve']?.description ||
          'Reserve accommodation and submit full 100% upfront payment confirmation at AMBOSELI MANJARO.',
      },
      '/booking/track': {
        title:
          pageOverrides['/booking/track']?.title || 'Check Your Reservation | AMBOSELI MANJARO',
        description:
          pageOverrides['/booking/track']?.description ||
          'Verify your reservation reference or booking verification code and download your Official Booking Confirmation PDF.',
      },
    };

    const meta: RouteSeoMeta = isAdmin
      ? {
          title: 'Management Portal | AMBOSELI MANJARO',
          description: 'Private management portal for AMBOSELI MANJARO.',
          noindex: true,
        }
      : routeMetaMap[cleanPath] || {
          title: 'Page Not Found | AMBOSELI MANJARO',
          description: 'AMBOSELI MANJARO – Game Lodge & Camping Site inside Amboseli National Park.',
          noindex: true,
        };

    document.title = meta.title;

    const configuredBase = (seo.canonicalUrl || '').trim().replace(/\/+$/, '');
    const origin =
      configuredBase || (typeof window !== 'undefined' ? window.location.origin.replace(/\/+$/, '') : '');
    const canonicalHref = isAdmin
      ? `${origin}/admin`
      : isKnownPublic
      ? `${origin}${cleanPath === '/' ? '/' : cleanPath}`
      : `${origin}/`;

    const primaryImg = sanitizeMediaUrl(hero.fallbackImageUrl) || CAMP_ASSETS.luxuryTent;
    const absoluteOgImage = primaryImg.startsWith('https://')
      ? primaryImg
      : origin
      ? `${origin}${primaryImg.startsWith('/') ? '' : '/'}${primaryImg}`
      : primaryImg;

    const robotsValue = meta.noindex || !seo.sitePublished ? 'noindex, nofollow' : 'index, follow';

    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag(
      'name',
      'keywords',
      seo.keywords ||
        'Amboseli Manjaro, Manjaro Wildlife Eco Camp, Game Lodge and Camping Site, Amboseli National Park, Mount Kilimanjaro view'
    );
    upsertMetaTag('name', 'robots', robotsValue);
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

    if (!isAdmin && isKnownPublic && origin) {
      upsertLinkTag('canonical', canonicalHref);
    }

    // Dynamic Schema.org LodgingBusiness structured data
    const structuredData: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'LodgingBusiness',
      name: 'AMBOSELI MANJARO',
      description:
        seo.metaDescription ||
        'Game Lodge & Camping Site, home of Manjaro Wildlife Eco Camp inside Amboseli National Park, 3 km from the park main gate, with Mount Kilimanjaro in full view.',
      slogan: hero.subheadline || 'Inside Amboseli. Kilimanjaro in view.',
      url: origin ? `${origin}/` : undefined,
      image: absoluteOgImage || undefined,
      email: contact.officialEmail || undefined,
      telephone: contact.officialPhone || contact.whatsappNumber || undefined,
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
