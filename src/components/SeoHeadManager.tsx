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
  '/our-camp',
  '/experiences',
  '/dining',
  '/gallery',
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

    const routeMetaMap: Record<string, RouteSeoMeta> = {
      '/': {
        title: seo.siteTitle || 'Amboseli Manjaro Safari Camp – Where Luxury Meets the Wild.',
        description:
          seo.metaDescription ||
          'Amboseli Manjaro Safari Camp offers refined safari accommodation and warm Kenyan hospitality in Amboseli, Kenya. Where Luxury Meets the Wild.',
      },
      '/about': {
        title: 'About Amboseli Manjaro Safari Camp | Amboseli, Kenya',
        description:
          'Discover Amboseli Manjaro Safari Camp, a luxury safari camp in Amboseli, Kenya offering tranquil accommodation, genuine Kenyan hospitality, and Kilimanjaro views.',
      },
      '/accommodation': {
        title: 'Luxury Accommodation in Amboseli | Amboseli Manjaro Safari Camp',
        description:
          'Explore serene tented suites and safari accommodation at Amboseli Manjaro Safari Camp in Amboseli, Kenya.',
      },
      '/our-camp': {
        title: 'Our Camp, Facilities & Safari Experiences | Amboseli Manjaro Safari Camp',
        description:
          'Explore camp hospitality, bush dining, and safari experiences at Amboseli Manjaro Safari Camp in Amboseli, Kenya.',
      },
      '/experiences': {
        title: 'Safari Experiences & Camp Facilities | Amboseli Manjaro Safari Camp',
        description:
          'Guided wildlife viewing, camp hospitality, and safari experiences in Amboseli, Kenya with Amboseli Manjaro Safari Camp.',
      },
      '/dining': {
        title: 'Bush Dining & Hospitality | Amboseli Manjaro Safari Camp',
        description:
          'Fresh seasonal dining and warm Kenyan hospitality at Amboseli Manjaro Safari Camp in Amboseli, Kenya.',
      },
      '/gallery': {
        title: 'Camp Gallery | Amboseli Manjaro Safari Camp – Amboseli, Kenya',
        description:
          'Explore authentic photographs of Amboseli Manjaro Safari Camp, our accommodation, dining, and Amboseli landscapes.',
      },
      '/location': {
        title: 'Location & Directions in Amboseli | Amboseli Manjaro Safari Camp',
        description:
          'Find directions, airstrip transfer details, and location map for Amboseli Manjaro Safari Camp in Amboseli, Kenya.',
      },
      '/contact': {
        title: 'Contact & Stay Enquiries | Amboseli Manjaro Safari Camp',
        description:
          'Book your stay or contact Amboseli Manjaro Safari Camp via WhatsApp, telephone, email, or online enquiry form.',
      },
    };

    const meta: RouteSeoMeta = isAdmin
      ? {
          title: 'Management Portal | Amboseli Manjaro Safari Camp',
          description: 'Private management portal for Amboseli Manjaro Safari Camp.',
          noindex: true,
        }
      : routeMetaMap[cleanPath] || {
          title: 'Page Not Found | Amboseli Manjaro Safari Camp',
          description: 'Amboseli Manjaro Safari Camp in Amboseli, Kenya.',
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
        'Amboseli Manjaro Safari Camp, luxury safari camp Amboseli, Amboseli accommodation Kenya, Where Luxury Meets the Wild'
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
      name: 'Amboseli Manjaro Safari Camp',
      description:
        seo.metaDescription ||
        'Amboseli Manjaro Safari Camp offers luxury safari accommodation and warm Kenyan hospitality in Amboseli, Kenya.',
      slogan: hero.tagline || 'Where Luxury Meets the Wild.',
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
