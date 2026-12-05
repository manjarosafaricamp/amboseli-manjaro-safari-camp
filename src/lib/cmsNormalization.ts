import {
  DEFAULT_ABOUT,
  DEFAULT_CONTACT,
  DEFAULT_DINING,
  DEFAULT_FOOTER,
  DEFAULT_HERO,
  DEFAULT_LOCATION,
  DEFAULT_NAVIGATION,
  DEFAULT_OUR_CAMP,
  DEFAULT_PAGE_COPY,
  DEFAULT_SEO,
  DEFAULT_WELCOME,
  DEFAULT_WHO_WE_ARE,
  DEFAULT_WHY_STAY,
  OFFICIAL_CAMP_LATITUDE,
  OFFICIAL_CAMP_LONGITUDE,
  OFFICIAL_CAMP_MAPS_URL,
} from './defaults';
import {
  sanitizeHttpsLink,
  sanitizeImageUrlList,
  validateCanonicalUrl,
  validateImageUrlArray,
  validateOptionalMediaUrl,
} from './mediaUrls';
import {
  AboutContent,
  CampFacilityHighlight,
  ContactContent,
  DiningContent,
  FooterContent,
  HeroContent,
  LocationContent,
  NavLinkItem,
  NavigationContent,
  OurCampContent,
  PageCopyContent,
  RouteSeoEntry,
  SeoContent,
  SiteContentSectionKey,
  WelcomeContent,
  WhoWeAreContent,
  WhyStayAttraction,
  WhyStayContent,
} from '../types/cms';

export const ALL_SITE_SECTION_KEYS: readonly SiteContentSectionKey[] = [
  'hero',
  'welcome',
  'whoWeAre',
  'whyStay',
  'about',
  'dining',
  'ourCamp',
  'location',
  'contact',
  'navigation',
  'footer',
  'pageCopy',
  'seo',
];

export interface SiteContentStateMap {
  hero: HeroContent;
  welcome: WelcomeContent;
  whoWeAre: WhoWeAreContent;
  whyStay: WhyStayContent;
  about: AboutContent;
  dining: DiningContent;
  ourCamp: OurCampContent;
  location: LocationContent;
  contact: ContactContent;
  navigation: NavigationContent;
  footer: FooterContent;
  pageCopy: PageCopyContent;
  seo: SeoContent;
}

export function createDefaultSiteStateMap(): SiteContentStateMap {
  return {
    hero: DEFAULT_HERO,
    welcome: DEFAULT_WELCOME,
    whoWeAre: DEFAULT_WHO_WE_ARE,
    whyStay: DEFAULT_WHY_STAY,
    about: DEFAULT_ABOUT,
    dining: DEFAULT_DINING,
    ourCamp: DEFAULT_OUR_CAMP,
    location: DEFAULT_LOCATION,
    contact: DEFAULT_CONTACT,
    navigation: DEFAULT_NAVIGATION,
    footer: DEFAULT_FOOTER,
    pageCopy: DEFAULT_PAGE_COPY,
    seo: DEFAULT_SEO,
  };
}

export function createDefaultPublishedMap(): Record<SiteContentSectionKey, boolean> {
  return {
    hero: true,
    welcome: true,
    whoWeAre: true,
    whyStay: true,
    about: true,
    dining: true,
    ourCamp: true,
    location: true,
    contact: true,
    navigation: true,
    footer: true,
    pageCopy: true,
    seo: true,
  };
}

export function clampFocalCoord(value: unknown, fallback = 50): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

const GATE_DISTANCE_CLAIM_REGEX =
  /(?:located\s+)?(?:just\s+)?3\s*(?:km|kilometres?|kilometers?)\s+from\s+(?:the\s+)?(?:(?:Amboseli\s+National\s+Park(?:'s)?|Amboseli\s+Park(?:'s)?|park(?:'s)?)\s+)?(?:(?:main|park)\s+)*(?:gate)\b/gi;

export function normalizeGateDistanceCopy(value: string): string {
  if (!value || !/3\s*(?:km|kilometres?|kilometers?)/i.test(value)) {
    return value;
  }

  return value.replace(GATE_DISTANCE_CLAIM_REGEX, (match, offset: number, full: string) => {
    const hasLeadingLocated = /^located\s+/i.test(match);
    const isAllCaps = match === match.toUpperCase() && /[A-Z]/.test(match);
    const before = full.slice(0, offset).trimEnd();
    const startsSentence =
      before.length === 0 ||
      before.endsWith('.') ||
      before.endsWith('!') ||
      before.endsWith('?') ||
      before.endsWith('·') ||
      before.endsWith('—') ||
      before.endsWith(':');

    if (isAllCaps) {
      return hasLeadingLocated
        ? "LOCATED APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE"
        : "APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE";
    }

    if (hasLeadingLocated) {
      return startsSentence
        ? "Approximately 7 minutes' drive from Amboseli National Park Gate"
        : "located approximately 7 minutes' drive from Amboseli National Park Gate";
    }

    return startsSentence
      ? "Approximately 7 minutes' drive from Amboseli National Park Gate"
      : "approximately 7 minutes' drive from Amboseli National Park Gate";
  });
}

function normalizeTextRecordFields<T extends object>(record: T): T {
  const output: Record<string, unknown> = { ...(record as Record<string, unknown>) };
  for (const [key, val] of Object.entries(output)) {
    if (typeof val === 'string') {
      output[key] = normalizeGateDistanceCopy(val);
    }
  }
  return output as T;
}

export function upgradeExactLegacyString(
  value: unknown,
  legacyMap: Record<string, string>
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed in legacyMap) {
    return legacyMap[trimmed];
  }
  return normalizeGateDistanceCopy(value);
}

const LEGACY_HERO_HEADLINES: Record<string, string> = {
  'MANJARO WILDLIFE ECO CAMP': DEFAULT_HERO.headline,
  'Manjaro Wildlife Eco Camp': DEFAULT_HERO.headline,
  'Discover Luxury in the Heart of Amboseli': DEFAULT_HERO.headline,
};

const LEGACY_HERO_SUBHEADLINES: Record<string, string> = {
  'Where the Wilderness Meets Timeless Luxury.': DEFAULT_HERO.subheadline,
  'Experience exceptional safari hospitality, beautiful accommodation and the remarkable landscapes of Amboseli, Kenya, at Amboseli Manjaro Safari Camp.':
    DEFAULT_HERO.subheadline,
};

const LEGACY_HERO_TAGLINES: Record<string, string> = {
  'Experience Nature. Discover the Wild.': DEFAULT_HERO.tagline,
  'Where Luxury Meets the Wild.': DEFAULT_HERO.tagline,
  'A Manjaro Wildlife Eco Camp property.': DEFAULT_HERO.tagline,
  'INSIDE AMBOSELI NATIONAL PARK · 3 KM FROM THE PARK MAIN GATE': DEFAULT_HERO.tagline,
};

const LEGACY_WELCOME_KICKERS: Record<string, string> = {
  'Amboseli, Kenya': DEFAULT_WELCOME.kicker,
  'GAME LODGE & CAMPING SITE': DEFAULT_WELCOME.kicker,
  'INSIDE AMBOSELI NATIONAL PARK · 3 KM FROM THE PARK MAIN GATE': DEFAULT_WELCOME.kicker,
};

const LEGACY_WELCOME_TITLES: Record<string, string> = {
  'A Private Safari Sanctuary Where Luxury Meets the Wild': DEFAULT_WELCOME.title,
  'KILIMANJARO FROM CAMP': DEFAULT_WELCOME.title,
};

const LEGACY_WELCOME_BODIES: Record<string, string> = {
  'Amboseli Manjaro Safari Camp is an intimate luxury safari camp in Amboseli, Kenya. Framed by acacia horizons and unhurried Kenyan hospitality, our camp welcomes discerning travellers seeking serene accommodation, genuine warmth, and effortless access to remarkable landscapes.':
    DEFAULT_WELCOME.body,
  'Enjoy direct views of Mount Kilimanjaro from within the camp. Inside Amboseli National Park, just 3 km from the park gate.':
    DEFAULT_WELCOME.body,
};

const LEGACY_WELCOME_QUOTES: Record<string, string> = {
  'Thoughtful safari hospitality crafted to honour the quiet beauty of Amboseli.':
    DEFAULT_WELCOME.highlightQuote,
  'Watch the sunset. Enjoy the mountain view. Relax and unwind.': DEFAULT_WELCOME.highlightQuote,
};

const LEGACY_ABOUT_TITLES: Record<string, string> = {
  'Manjaro Wildlife Eco Camp': DEFAULT_ABOUT.storyTitle,
  'MANJARO WILDLIFE ECO CAMP': DEFAULT_ABOUT.storyTitle,
  'Amboseli Manjaro Safari Camp': DEFAULT_ABOUT.storyTitle,
};

const LEGACY_ABOUT_BODIES: Record<string, string> = {
  'Set on quiet savannah plains in Amboseli, Kenya, Amboseli Manjaro Safari Camp offers refined safari hospitality, tranquil tented accommodation, and personal care beneath open African skies.':
    DEFAULT_ABOUT.storyBody,
  'Game Lodge & Camping Site inside Amboseli National Park, just 3 km from the park gate. A Manjaro Wildlife Eco Camp property.':
    DEFAULT_ABOUT.storyBody,
  'Game Lodge & Camping Site inside Amboseli National Park, 3 km from the park main gate. Home of Manjaro Wildlife Eco Camp hospitality, with Mount Kilimanjaro in full view.':
    DEFAULT_ABOUT.storyBody,
};

const LEGACY_PHILOSOPHY_TITLES: Record<string, string> = {
  'Hospitality Philosophy': DEFAULT_ABOUT.philosophyTitle,
  'Kilimanjaro From Camp': DEFAULT_ABOUT.philosophyTitle,
};

const LEGACY_PHILOSOPHY_BODIES: Record<string, string> = {
  'Where Luxury Meets the Wild is expressed through quiet attentiveness, generous privacy, warm Kenyan welcome, and deep respect for the surrounding landscape.':
    DEFAULT_ABOUT.philosophyBody,
  'Enjoy direct views of Mount Kilimanjaro from within the camp.': DEFAULT_ABOUT.philosophyBody,
};

const LEGACY_WILDLIFE_TITLES: Record<string, string> = {
  'Nature & Wildlife Encounter': DEFAULT_ABOUT.wildlifeSectionTitle,
  'Evenings on the Viewing Deck': DEFAULT_ABOUT.wildlifeSectionTitle,
};

const LEGACY_WILDLIFE_BODIES: Record<string, string> = {
  'Positioned within the greater Amboseli region, guests enjoy convenient access to classic safari drives, sweeping views toward Mount Kilimanjaro, and golden equatorial twilight.':
    DEFAULT_ABOUT.wildlifeSectionBody,
  'Watch the sunset. Enjoy the mountain view. Relax and unwind.': DEFAULT_ABOUT.wildlifeSectionBody,
};

const LEGACY_REGION_TITLES: Record<string, string> = {
  'The Amboseli Region': DEFAULT_ABOUT.regionTitle,
  'Our Location': DEFAULT_ABOUT.regionTitle,
};

const LEGACY_REGION_BODIES: Record<string, string> = {
  'In southern Kenya near the foothills of Kilimanjaro, Amboseli is celebrated for open savannah plains, iconic elephant herds, and unforgettable morning light.':
    DEFAULT_ABOUT.regionBody,
  'Inside Amboseli National Park, just 3 km from the park gate.': DEFAULT_ABOUT.regionBody,
  'Inside Amboseli National Park · 3 km from the park main gate.': DEFAULT_ABOUT.regionBody,
};

const LEGACY_WHY_VISIT_TITLES: Record<string, string> = {
  'Why Guests Choose Manjaro': DEFAULT_ABOUT.whyVisitTitle,
  'Why Guests Choose Amboseli Manjaro Safari Camp': DEFAULT_ABOUT.whyVisitTitle,
  'What to Expect at Amboseli Manjaro': DEFAULT_ABOUT.whyVisitTitle,
};

const LEGACY_DINING_HEADLINES: Record<string, string> = {
  'Dining Under Open Kenyan Skies': DEFAULT_DINING.headline,
  'Evenings on the Viewing Deck & Dining': DEFAULT_DINING.headline,
};

const LEGACY_DINING_INTROS: Record<string, string> = {
  'Seasonal regional flavours, warm Kenyan hospitality, and relaxed open-air dining crafted at Amboseli Manjaro Safari Camp.':
    DEFAULT_DINING.intro,
  'Watch the sunset. Enjoy the mountain view. Relax and unwind. Fresh meals are served daily in camp for lodge and camping guests.':
    DEFAULT_DINING.intro,
};

const LEGACY_LOCATION_REGIONS: Record<string, string> = {
  'Amboseli, Kajiado County, Kenya': DEFAULT_LOCATION.regionName,
};

const LEGACY_LOCATION_DESCRIPTIONS: Record<string, string> = {
  'Situated within the greater Amboseli ecosystem in southern Kenya, framed by sweeping savannah plains and views toward Mount Kilimanjaro.':
    DEFAULT_LOCATION.regionDescription,
  'Inside Amboseli National Park, just 3 km from the park gate.': DEFAULT_LOCATION.regionDescription,
  'Inside Amboseli National Park · 3 km from the park main gate.': DEFAULT_LOCATION.regionDescription,
};

const LEGACY_CONTACT_NOTES: Record<string, string> = {
  'Send your preferred dates or message Amboseli Manjaro Safari Camp directly to check availability and plan your stay.':
    DEFAULT_CONTACT.responseNote,
  'Send your preferred dates or message  to Amboseli Manjaro Safari Camp directly to check availability and plan your stay.':
    DEFAULT_CONTACT.responseNote,
};

const LEGACY_CONTACT_EMAILS: Record<string, string> = {
  'manjarowildlife@gmail.com': DEFAULT_CONTACT.officialEmail,
  'MANJAROWILDLIFE@GMAIL.COM': DEFAULT_CONTACT.officialEmail,
};

const LEGACY_SEO_TITLES: Record<string, string> = {
  'Manjaro Wildlife Eco Camp – Amboseli Tented Camp, Kenya': DEFAULT_SEO.siteTitle,
  'Amboseli Manjaro Safari Camp – Where Luxury Meets the Wild.': DEFAULT_SEO.siteTitle,
};

const LEGACY_SEO_DESCRIPTIONS: Record<string, string> = {
  'Amboseli Manjaro Safari Camp offers refined safari accommodation and warm Kenyan hospitality in Amboseli, Kenya. Where Luxury Meets the Wild.':
    DEFAULT_SEO.metaDescription,
  'Discover luxury in the heart of Amboseli with authentic camp hospitality, serene accommodation, and unforgettable Kenyan safari experiences.':
    DEFAULT_SEO.ogDescription,
  'AMBOSELI MANJARO, a Manjaro Wildlife Eco Camp property. Inside Amboseli National Park, just 3 km from the park gate, with direct views of Mount Kilimanjaro.':
    DEFAULT_SEO.metaDescription,
  'AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park, 3 km from the main gate, offering Amboseli accommodation, camping, wildlife, birdwatching & Mount Kilimanjaro views.':
    DEFAULT_SEO.metaDescription,
  'Inside Amboseli. Kilimanjaro in view. A Manjaro Wildlife Eco Camp property inside Amboseli National Park, just 3 km from the park gate.':
    DEFAULT_SEO.ogDescription,
};

function sanitizeNavLinks(raw: unknown, fallback: NavLinkItem[]): NavLinkItem[] {
  if (!Array.isArray(raw)) return fallback;
  const cleaned = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry) => ({
      label: typeof entry.label === 'string' ? entry.label.trim().slice(0, 80) : '',
      to: typeof entry.to === 'string' ? entry.to.trim().slice(0, 120) : '/',
    }))
    .filter((item) => item.label.length > 0 && item.to.startsWith('/'));
  return cleaned.length > 0 ? cleaned.slice(0, 16) : fallback;
}

function ensureRequiredLinks(
  links: NavLinkItem[],
  required: NavLinkItem[]
): NavLinkItem[] {
  const existingPaths = new Set(links.map((item) => item.to));
  const result = [...links];
  for (const req of required) {
    if (!existingPaths.has(req.to)) {
      const locationIdx = result.findIndex((item) => item.to === '/location');
      if (locationIdx >= 0) {
        result.splice(locationIdx, 0, req);
      } else {
        result.push(req);
      }
      existingPaths.add(req.to);
    }
  }
  return result.slice(0, 16);
}

function sanitizeAttractions(raw: unknown): WhyStayAttraction[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_WHY_STAY.attractions;
  const cleaned = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => {
      const check = validateOptionalMediaUrl(
        typeof entry.imageUrl === 'string' ? entry.imageUrl : '',
        'image'
      );
      return {
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim().slice(0, 60)
            : `attraction-${idx + 1}`,
        title: typeof entry.title === 'string' ? entry.title.trim().slice(0, 120) : '',
        description:
          typeof entry.description === 'string' ? entry.description.trim().slice(0, 600) : '',
        imageUrl: check.valid ? check.normalizedUrl : '',
        imageAltText:
          typeof entry.imageAltText === 'string' ? entry.imageAltText.trim().slice(0, 240) : '',
        imageCaption:
          typeof entry.imageCaption === 'string' ? entry.imageCaption.trim().slice(0, 240) : '',
      };
    })
    .filter((item) => item.title.length > 0);
  return cleaned.length > 0 ? cleaned.slice(0, 8) : DEFAULT_WHY_STAY.attractions;
}

function sanitizeFacilities(raw: unknown): CampFacilityHighlight[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_OUR_CAMP.facilities;
  const cleaned = raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => {
      const iconKey: CampFacilityHighlight['iconKey'] =
        entry.iconKey === 'eye' ||
        entry.iconKey === 'mountain' ||
        entry.iconKey === 'mapPin' ||
        entry.iconKey === 'compass'
          ? entry.iconKey
          : 'compass';
      return {
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim().slice(0, 60)
            : `facility-${idx + 1}`,
        iconKey,
        title:
          typeof entry.title === 'string'
            ? normalizeGateDistanceCopy(entry.title.trim().slice(0, 140))
            : '',
        description:
          typeof entry.description === 'string'
            ? normalizeGateDistanceCopy(entry.description.trim().slice(0, 500))
            : '',
      };
    })
    .filter((item) => item.title.length > 0);
  return cleaned.length > 0 ? cleaned.slice(0, 8) : DEFAULT_OUR_CAMP.facilities;
}

export function normalizeSectionData<K extends SiteContentSectionKey>(
  sectionKey: K,
  rawData: Record<string, unknown>
): SiteContentStateMap[K] {
  switch (sectionKey) {
    case 'hero': {
      const incoming = rawData as Partial<HeroContent>;
      const result: HeroContent = {
        ...DEFAULT_HERO,
        ...incoming,
        headline:
          upgradeExactLegacyString(incoming.headline, LEGACY_HERO_HEADLINES) ||
          DEFAULT_HERO.headline,
        subheadline:
          upgradeExactLegacyString(incoming.subheadline, LEGACY_HERO_SUBHEADLINES) ||
          DEFAULT_HERO.subheadline,
        tagline:
          upgradeExactLegacyString(incoming.tagline, LEGACY_HERO_TAGLINES) ||
          DEFAULT_HERO.tagline,
        primaryCtaLabel:
          incoming.primaryCtaLabel === 'Make an Enquiry'
            ? DEFAULT_HERO.primaryCtaLabel
            : incoming.primaryCtaLabel || DEFAULT_HERO.primaryCtaLabel,
        secondaryCtaLabel:
          incoming.secondaryCtaLabel === 'Explore the Camp'
            ? DEFAULT_HERO.secondaryCtaLabel
            : incoming.secondaryCtaLabel || DEFAULT_HERO.secondaryCtaLabel,
        tertiaryCtaLabel:
          incoming.tertiaryCtaLabel === 'Discover Accommodation' ||
          incoming.tertiaryCtaLabel === 'Discover Safari Experiences'
            ? DEFAULT_HERO.tertiaryCtaLabel
            : incoming.tertiaryCtaLabel || DEFAULT_HERO.tertiaryCtaLabel,
        imageUrls: sanitizeImageUrlList(incoming.imageUrls, 20),
        desktopFocalX: clampFocalCoord(incoming.desktopFocalX, 50),
        desktopFocalY: clampFocalCoord(incoming.desktopFocalY, 50),
        mobileFocalX: clampFocalCoord(incoming.mobileFocalX, 50),
        mobileFocalY: clampFocalCoord(incoming.mobileFocalY, 50),
      };
      return result as SiteContentStateMap[K];
    }
    case 'welcome': {
      const incoming = rawData as Partial<WelcomeContent>;
      const result: WelcomeContent = {
        ...DEFAULT_WELCOME,
        ...incoming,
        kicker:
          upgradeExactLegacyString(incoming.kicker, LEGACY_WELCOME_KICKERS) ||
          DEFAULT_WELCOME.kicker,
        title:
          upgradeExactLegacyString(incoming.title, LEGACY_WELCOME_TITLES) ||
          DEFAULT_WELCOME.title,
        body:
          upgradeExactLegacyString(incoming.body, LEGACY_WELCOME_BODIES) || DEFAULT_WELCOME.body,
        highlightQuote:
          upgradeExactLegacyString(incoming.highlightQuote, LEGACY_WELCOME_QUOTES) ||
          DEFAULT_WELCOME.highlightQuote,
        imageUrls: sanitizeImageUrlList(incoming.imageUrls, 20),
      };
      return result as SiteContentStateMap[K];
    }
    case 'whoWeAre': {
      const incoming = rawData as Partial<WhoWeAreContent>;
      const imgCheck = validateOptionalMediaUrl(incoming.imageUrl || '', 'image');
      const result: WhoWeAreContent = normalizeTextRecordFields({
        ...DEFAULT_WHO_WE_ARE,
        ...incoming,
        imageUrl: imgCheck.valid ? imgCheck.normalizedUrl : '',
      });
      return result as SiteContentStateMap[K];
    }
    case 'whyStay': {
      const incoming = rawData as Partial<WhyStayContent>;
      const result: WhyStayContent = normalizeTextRecordFields({
        ...DEFAULT_WHY_STAY,
        ...incoming,
        attractions: sanitizeAttractions(incoming.attractions),
      });
      return result as SiteContentStateMap[K];
    }
    case 'about': {
      const incoming = rawData as Partial<AboutContent>;
      const result: AboutContent = {
        ...DEFAULT_ABOUT,
        ...incoming,
        imageUrls: sanitizeImageUrlList(incoming.imageUrls, 20),
        storyTitle:
          upgradeExactLegacyString(incoming.storyTitle, LEGACY_ABOUT_TITLES) ||
          DEFAULT_ABOUT.storyTitle,
        storyBody:
          upgradeExactLegacyString(incoming.storyBody, LEGACY_ABOUT_BODIES) ||
          DEFAULT_ABOUT.storyBody,
        philosophyTitle:
          upgradeExactLegacyString(incoming.philosophyTitle, LEGACY_PHILOSOPHY_TITLES) ||
          DEFAULT_ABOUT.philosophyTitle,
        philosophyBody:
          upgradeExactLegacyString(incoming.philosophyBody, LEGACY_PHILOSOPHY_BODIES) ||
          DEFAULT_ABOUT.philosophyBody,
        wildlifeSectionTitle:
          upgradeExactLegacyString(incoming.wildlifeSectionTitle, LEGACY_WILDLIFE_TITLES) ||
          DEFAULT_ABOUT.wildlifeSectionTitle,
        wildlifeSectionBody:
          upgradeExactLegacyString(incoming.wildlifeSectionBody, LEGACY_WILDLIFE_BODIES) ||
          DEFAULT_ABOUT.wildlifeSectionBody,
        regionTitle:
          upgradeExactLegacyString(incoming.regionTitle, LEGACY_REGION_TITLES) ||
          DEFAULT_ABOUT.regionTitle,
        regionBody:
          upgradeExactLegacyString(incoming.regionBody, LEGACY_REGION_BODIES) ||
          DEFAULT_ABOUT.regionBody,
        whyVisitTitle:
          upgradeExactLegacyString(incoming.whyVisitTitle, LEGACY_WHY_VISIT_TITLES) ||
          DEFAULT_ABOUT.whyVisitTitle,
        whyVisitPoints: Array.isArray(incoming.whyVisitPoints)
          ? incoming.whyVisitPoints.map((pt) =>
              typeof pt === 'string' ? normalizeGateDistanceCopy(pt) : String(pt ?? '')
            )
          : DEFAULT_ABOUT.whyVisitPoints,
      };
      return result as SiteContentStateMap[K];
    }
    case 'dining': {
      const incoming = rawData as Partial<DiningContent>;
      const result: DiningContent = {
        ...DEFAULT_DINING,
        ...incoming,
        headline:
          upgradeExactLegacyString(incoming.headline, LEGACY_DINING_HEADLINES) ||
          DEFAULT_DINING.headline,
        intro:
          upgradeExactLegacyString(incoming.intro, LEGACY_DINING_INTROS) || DEFAULT_DINING.intro,
        imageUrls: sanitizeImageUrlList(incoming.imageUrls, 20),
      };
      return result as SiteContentStateMap[K];
    }
    case 'ourCamp': {
      const incoming = rawData as Partial<OurCampContent>;
      const result: OurCampContent = normalizeTextRecordFields({
        ...DEFAULT_OUR_CAMP,
        ...incoming,
        facilities: sanitizeFacilities(incoming.facilities),
      });
      return result as SiteContentStateMap[K];
    }
    case 'location': {
      const incoming = rawData as Partial<LocationContent>;
      const homeImgCheck = validateOptionalMediaUrl(incoming.homeImageUrl || '', 'image');
      const incomingLat =
        typeof incoming.latitude === 'number' && Number.isFinite(incoming.latitude)
          ? incoming.latitude
          : null;
      const incomingLng =
        typeof incoming.longitude === 'number' && Number.isFinite(incoming.longitude)
          ? incoming.longitude
          : null;
      const isLegacyUnverifiedPlaceholder =
        !incoming.coordinatesVerified ||
        incomingLat === null ||
        incomingLng === null ||
        (Math.abs(incomingLat - -2.6527) < 0.0005 && Math.abs(incomingLng - 37.2606) < 0.0005);

      const safeMapsUrl =
        sanitizeHttpsLink(typeof incoming.mapsUrl === 'string' ? incoming.mapsUrl : '') ||
        OFFICIAL_CAMP_MAPS_URL;

      const result: LocationContent = {
        ...DEFAULT_LOCATION,
        ...incoming,
        latitude: isLegacyUnverifiedPlaceholder ? OFFICIAL_CAMP_LATITUDE : incomingLat,
        longitude: isLegacyUnverifiedPlaceholder ? OFFICIAL_CAMP_LONGITUDE : incomingLng,
        coordinatesVerified: isLegacyUnverifiedPlaceholder
          ? true
          : Boolean(incoming.coordinatesVerified),
        verifiedAddress:
          typeof incoming.verifiedAddress === 'string' && incoming.verifiedAddress.trim()
            ? incoming.verifiedAddress.trim()
            : DEFAULT_LOCATION.verifiedAddress,
        mapsUrl: safeMapsUrl,
        homeImageUrl:
          incoming.homeImageUrl !== undefined
            ? homeImgCheck.valid
              ? homeImgCheck.normalizedUrl
              : DEFAULT_LOCATION.homeImageUrl
            : DEFAULT_LOCATION.homeImageUrl,
        regionName:
          upgradeExactLegacyString(incoming.regionName, LEGACY_LOCATION_REGIONS) ||
          DEFAULT_LOCATION.regionName,
        regionDescription:
          upgradeExactLegacyString(incoming.regionDescription, LEGACY_LOCATION_DESCRIPTIONS) ||
          DEFAULT_LOCATION.regionDescription,
        directionsText:
          typeof incoming.directionsText === 'string' && incoming.directionsText.trim()
            ? normalizeGateDistanceCopy(incoming.directionsText)
            : DEFAULT_LOCATION.directionsText,
        nearbyAttractions: Array.isArray(incoming.nearbyAttractions)
          ? incoming.nearbyAttractions.map((item) =>
              typeof item === 'string' ? normalizeGateDistanceCopy(item) : String(item ?? '')
            )
          : DEFAULT_LOCATION.nearbyAttractions,
        travelInfo:
          typeof incoming.travelInfo === 'string' && incoming.travelInfo.trim()
            ? normalizeGateDistanceCopy(incoming.travelInfo)
            : DEFAULT_LOCATION.travelInfo,
        conservancyImageUrls: sanitizeImageUrlList(incoming.conservancyImageUrls, 24),
        viewpointsImageUrls: sanitizeImageUrlList(incoming.viewpointsImageUrls, 24),
        facilitiesImageUrls: sanitizeImageUrlList(incoming.facilitiesImageUrls, 24),
      };
      return result as SiteContentStateMap[K];
    }
    case 'contact': {
      const incoming = rawData as Partial<ContactContent>;
      const normalizedEmail =
        typeof incoming.officialEmail === 'string' && incoming.officialEmail.trim()
          ? incoming.officialEmail.trim().toLowerCase() === 'manjarowildlife@gmail.com'
            ? DEFAULT_CONTACT.officialEmail
            : upgradeExactLegacyString(incoming.officialEmail.trim(), LEGACY_CONTACT_EMAILS) ||
              incoming.officialEmail.trim()
          : DEFAULT_CONTACT.officialEmail;
      const result: ContactContent = {
        ...DEFAULT_CONTACT,
        ...incoming,
        officialEmail: normalizedEmail,
        responseNote:
          upgradeExactLegacyString(incoming.responseNote, LEGACY_CONTACT_NOTES) ||
          DEFAULT_CONTACT.responseNote,
      };
      return result as SiteContentStateMap[K];
    }
    case 'navigation': {
      const incoming = rawData as Partial<NavigationContent>;
      const sanitizedLinks = sanitizeNavLinks(incoming.links, DEFAULT_NAVIGATION.links);
      const result: NavigationContent = {
        brandWordmark:
          typeof incoming.brandWordmark === 'string' && incoming.brandWordmark.trim()
            ? incoming.brandWordmark.trim()
            : DEFAULT_NAVIGATION.brandWordmark,
        links: ensureRequiredLinks(sanitizedLinks, [
          { label: 'Guest Reviews', to: '/reviews' },
          { label: 'Careers', to: '/careers' },
        ]),
        ctaLabel:
          typeof incoming.ctaLabel === 'string' && incoming.ctaLabel.trim()
            ? incoming.ctaLabel.trim()
            : DEFAULT_NAVIGATION.ctaLabel,
        ctaTo:
          typeof incoming.ctaTo === 'string' && incoming.ctaTo.trim().startsWith('/')
            ? incoming.ctaTo.trim()
            : DEFAULT_NAVIGATION.ctaTo,
      };
      return result as SiteContentStateMap[K];
    }
    case 'footer': {
      const incoming = rawData as Partial<FooterContent>;
      const sanitizedExplore = sanitizeNavLinks(
        incoming.exploreLinks,
        DEFAULT_FOOTER.exploreLinks
      );
      const sanitizedBottom = sanitizeNavLinks(
        incoming.bottomLinks,
        DEFAULT_FOOTER.bottomLinks
      );
      const result: FooterContent = {
        ...DEFAULT_FOOTER,
        ...incoming,
        exploreLinks: ensureRequiredLinks(sanitizedExplore, [
          { label: 'Camping', to: '/camping' },
          { label: 'Rates & Packages', to: '/rates' },
          { label: 'Travel Partners', to: '/partners' },
          { label: 'Guest Reviews', to: '/reviews' },
          { label: 'Careers', to: '/careers' },
          { label: 'Check Reservation', to: '/booking/track' },
        ]),
        bottomLinks: ensureRequiredLinks(sanitizedBottom, [
          { label: 'Rates & Packages', to: '/rates' },
          { label: 'Check Reservation', to: '/booking/track' },
        ]),
      };
      return result as SiteContentStateMap[K];
    }
    case 'pageCopy': {
      const incoming = rawData as Partial<PageCopyContent>;
      return normalizeTextRecordFields({
        ...DEFAULT_PAGE_COPY,
        ...incoming,
      }) as SiteContentStateMap[K];
    }
    case 'seo': {
      const incoming = rawData as Partial<SeoContent>;
      const defaultPageSeo = DEFAULT_SEO.pageSeo || {};
      const incomingPageSeo =
        incoming.pageSeo && typeof incoming.pageSeo === 'object' ? incoming.pageSeo : {};
      const mergedPageSeo: Record<string, RouteSeoEntry> = {};
      const allRoutes = new Set([
        ...Object.keys(defaultPageSeo),
        ...Object.keys(incomingPageSeo),
      ]);
      for (const route of allRoutes) {
        const baseEntry = defaultPageSeo[route] || { title: '', description: '' };
        const override = (incomingPageSeo as Record<string, Partial<RouteSeoEntry> | undefined>)[route];
        mergedPageSeo[route] = {
          title:
            typeof override?.title === 'string' && override.title.trim()
              ? normalizeGateDistanceCopy(override.title)
              : baseEntry.title,
          description:
            typeof override?.description === 'string' && override.description.trim()
              ? normalizeGateDistanceCopy(override.description)
              : baseEntry.description,
        };
      }

      const result: SeoContent = {
        ...DEFAULT_SEO,
        ...incoming,
        siteTitle:
          upgradeExactLegacyString(incoming.siteTitle, LEGACY_SEO_TITLES) ||
          DEFAULT_SEO.siteTitle,
        metaDescription:
          upgradeExactLegacyString(incoming.metaDescription, LEGACY_SEO_DESCRIPTIONS) ||
          DEFAULT_SEO.metaDescription,
        ogTitle:
          upgradeExactLegacyString(incoming.ogTitle, LEGACY_SEO_TITLES) || DEFAULT_SEO.ogTitle,
        ogDescription:
          upgradeExactLegacyString(incoming.ogDescription, LEGACY_SEO_DESCRIPTIONS) ||
          DEFAULT_SEO.ogDescription,
        pageSeo: mergedPageSeo,
      };
      return result as SiteContentStateMap[K];
    }
  }
}

export function sanitizeSectionPayloadForWrite(
  sectionKey: SiteContentSectionKey,
  data: Record<string, unknown>
): Record<string, unknown> {
  const sanitizedData: Record<string, unknown> = { ...data };

  const validateSectionField = (field: string, kind: 'image' | 'video' | 'canonical') => {
    if (!(field in sanitizedData) || sanitizedData[field] === undefined) return;
    const raw = String(sanitizedData[field] ?? '');
    const check =
      kind === 'canonical' ? validateCanonicalUrl(raw) : validateOptionalMediaUrl(raw, kind);
    if (!check.valid) {
      throw new Error(check.error || `Invalid URL in ${field}.`);
    }
    sanitizedData[field] = check.normalizedUrl;
  };

  if (sectionKey === 'hero') {
    validateSectionField('videoUrl', 'video');
    validateSectionField('fallbackImageUrl', 'image');
    validateSectionField('secondaryImageUrl', 'image');
    if ('imageUrls' in sanitizedData) {
      sanitizedData.imageUrls = validateImageUrlArray(sanitizedData.imageUrls, 'Hero Gallery', 20);
    }
    if ('desktopFocalX' in sanitizedData) {
      sanitizedData.desktopFocalX = clampFocalCoord(sanitizedData.desktopFocalX, 50);
    }
    if ('desktopFocalY' in sanitizedData) {
      sanitizedData.desktopFocalY = clampFocalCoord(sanitizedData.desktopFocalY, 50);
    }
    if ('mobileFocalX' in sanitizedData) {
      sanitizedData.mobileFocalX = clampFocalCoord(sanitizedData.mobileFocalX, 50);
    }
    if ('mobileFocalY' in sanitizedData) {
      sanitizedData.mobileFocalY = clampFocalCoord(sanitizedData.mobileFocalY, 50);
    }
    if (typeof sanitizedData.heroPhotoLabel === 'string') {
      sanitizedData.heroPhotoLabel = sanitizedData.heroPhotoLabel.trim().slice(0, 140);
    }
  } else if (sectionKey === 'welcome') {
    validateSectionField('imageUrl', 'image');
    if ('imageUrls' in sanitizedData) {
      sanitizedData.imageUrls = validateImageUrlArray(
        sanitizedData.imageUrls,
        'Welcome Photographs',
        20
      );
    }
  } else if (sectionKey === 'whoWeAre') {
    validateSectionField('imageUrl', 'image');
  } else if (sectionKey === 'whyStay') {
    if (Array.isArray(sanitizedData.attractions)) {
      sanitizedData.attractions = sanitizedData.attractions.map((item, idx) => {
        if (!item || typeof item !== 'object') return item;
        const rec = item as Record<string, unknown>;
        const rawUrl = typeof rec.imageUrl === 'string' ? rec.imageUrl : '';
        const check = validateOptionalMediaUrl(rawUrl, 'image');
        if (!check.valid) {
          throw new Error(
            check.error || `Attraction #${idx + 1} photograph must be a valid HTTPS image URL.`
          );
        }
        return {
          ...rec,
          imageUrl: check.normalizedUrl,
        };
      });
    }
  } else if (sectionKey === 'about') {
    validateSectionField('heroImageUrl', 'image');
    validateSectionField('editorialImageUrl', 'image');
    if ('imageUrls' in sanitizedData) {
      sanitizedData.imageUrls = validateImageUrlArray(
        sanitizedData.imageUrls,
        'About Photographs',
        20
      );
    }
  } else if (sectionKey === 'dining') {
    validateSectionField('heroImageUrl', 'image');
    validateSectionField('secondaryImageUrl', 'image');
    if ('imageUrls' in sanitizedData) {
      sanitizedData.imageUrls = validateImageUrlArray(
        sanitizedData.imageUrls,
        'Dining Photographs',
        20
      );
    }
  } else if (sectionKey === 'location') {
    validateSectionField('homeImageUrl', 'image');
    if ('mapsUrl' in sanitizedData) {
      const rawMapsUrl = String(sanitizedData.mapsUrl ?? '').trim();
      if (!rawMapsUrl) {
        sanitizedData.mapsUrl = OFFICIAL_CAMP_MAPS_URL;
      } else {
        const cleanedMaps = sanitizeHttpsLink(rawMapsUrl);
        if (!cleanedMaps) {
          throw new Error('Official Google Maps link must be a valid HTTPS URL.');
        }
        sanitizedData.mapsUrl = cleanedMaps;
      }
    }
    if ('conservancyImageUrls' in sanitizedData) {
      sanitizedData.conservancyImageUrls = validateImageUrlArray(
        sanitizedData.conservancyImageUrls,
        'Conservancy Photographs',
        24
      );
    }
    if ('viewpointsImageUrls' in sanitizedData) {
      sanitizedData.viewpointsImageUrls = validateImageUrlArray(
        sanitizedData.viewpointsImageUrls,
        'Viewing Tower & Viewpoints Photographs',
        24
      );
    }
    if ('facilitiesImageUrls' in sanitizedData) {
      sanitizedData.facilitiesImageUrls = validateImageUrlArray(
        sanitizedData.facilitiesImageUrls,
        'Camp Facilities Photographs',
        24
      );
    }
  } else if (sectionKey === 'navigation') {
    if ('links' in sanitizedData && Array.isArray(sanitizedData.links)) {
      sanitizedData.links = sanitizeNavLinks(sanitizedData.links, DEFAULT_NAVIGATION.links);
    }
  } else if (sectionKey === 'footer') {
    if ('exploreLinks' in sanitizedData && Array.isArray(sanitizedData.exploreLinks)) {
      sanitizedData.exploreLinks = sanitizeNavLinks(
        sanitizedData.exploreLinks,
        DEFAULT_FOOTER.exploreLinks
      );
    }
    if ('bottomLinks' in sanitizedData && Array.isArray(sanitizedData.bottomLinks)) {
      sanitizedData.bottomLinks = sanitizeNavLinks(
        sanitizedData.bottomLinks,
        DEFAULT_FOOTER.bottomLinks
      );
    }
  } else if (sectionKey === 'seo') {
    validateSectionField('canonicalUrl', 'canonical');
  }

  return sanitizedData;
}
