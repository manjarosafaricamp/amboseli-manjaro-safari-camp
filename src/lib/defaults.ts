import {
  AboutContent,
  ContactContent,
  DiningContent,
  FooterContent,
  GalleryItem,
  HeroContent,
  LocationContent,
  NavigationContent,
  OurCampContent,
  PageCopyContent,
  SeoContent,
  WelcomeContent,
  WhoWeAreContent,
  WhyStayContent,
  WildlifeItem,
} from '../types/cms';

export const CAMP_ASSETS = {
  heroElephants: '/src/assets/images/hero_amboseli_elephants_1795689908629.jpg',
  luxuryTent: '/src/assets/images/camp_luxury_tent_1795689908183.jpg',
  bushDining: '/src/assets/images/safari_bush_dining_1795689908309.jpg',
  lionessDusk: '/src/assets/images/wildlife_lioness_dusk_1795689908093.jpg',
  acaciaKilimanjaro: '/src/assets/images/amboseli_landscape_acacia_1795689908475.jpg',
} as const;

export const STARTER_ILLUSTRATIVE_WILDLIFE_URLS: ReadonlySet<string> = new Set([
  CAMP_ASSETS.heroElephants,
  CAMP_ASSETS.lionessDusk,
  CAMP_ASSETS.acaciaKilimanjaro,
]);

export function isIllustrativeWildlifeAssetUrl(url?: string | null): boolean {
  if (!url) return false;
  return STARTER_ILLUSTRATIVE_WILDLIFE_URLS.has(url.trim());
}

export const VIEWING_DECK_KILIMANJARO_URL =
  'https://res.cloudinary.com/nzdlsobv/image/upload/v1795853404/manjaro-wildlife-eco-camp/content/t6lpvc1vrscxippxxdiz.jpg';

export const DEFAULT_HERO: HeroContent = {
  eyebrowLabel: 'GAME LODGE & CAMPING SITE',
  headline: 'AMBOSELI MANJARO',
  subheadline: 'Inside Amboseli. Kilimanjaro in view.',
  tagline: "INSIDE AMBOSELI NATIONAL PARK · APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE",
  videoUrl: '',
  fallbackImageUrl: CAMP_ASSETS.luxuryTent,
  secondaryImageUrl: CAMP_ASSETS.heroElephants,
  imageUrls: [],
  heroPhotoAltText: 'AMBOSELI MANJARO – Game Lodge & Camping Site inside Amboseli National Park',
  heroPhotoCaption: '',
  desktopFocalX: 50,
  desktopFocalY: 50,
  mobileFocalX: 50,
  mobileFocalY: 50,
  heroPhotoLabel: '',
  primaryCtaLabel: 'Book Your Stay',
  secondaryCtaLabel: 'Explore Our Camp',
  tertiaryCtaLabel: 'Wildlife & Experiences',
};

export const DEFAULT_WHO_WE_ARE: WhoWeAreContent = {
  kicker: 'AMBOSELI MANJARO',
  heading: 'WHO WE ARE',
  body: "Amboseli Manjaro is a game lodge and camping site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate.",
  supportingLine: 'A place within the park, with Kilimanjaro in view.',
  imageUrl: '',
  imageAltText: 'Amboseli Manjaro game lodge and camping site inside Amboseli National Park',
  imageCaption: '',
  ctaLabel: 'About Manjaro Wildlife Eco Camp',
  ctaTo: '/about',
};

export const DEFAULT_WHY_STAY: WhyStayContent = {
  kicker: 'AMBOSELI MANJARO',
  heading: 'WHY STAY AT AMBOSELI MANJARO?',
  intro: '',
  attractions: [
    {
      id: 'kilimanjaro-views',
      title: 'KILIMANJARO VIEWS',
      description: 'Clear views of Mount Kilimanjaro from within the camp.',
      imageUrl: '',
      imageAltText: 'Mount Kilimanjaro seen from within Amboseli Manjaro',
      imageCaption: '',
    },
    {
      id: 'evening-viewing-deck',
      title: 'THE EVENING VIEWING DECK',
      description: 'A place to watch the sunset with the mountain in view.',
      imageUrl: VIEWING_DECK_KILIMANJARO_URL,
      imageAltText: 'The Evening Viewing Deck at Amboseli Manjaro with Mount Kilimanjaro in view',
      imageCaption: 'Evenings at the Viewing Deck',
    },
    {
      id: 'wildlife-around-camp',
      title: 'WILDLIFE AROUND THE CAMP',
      description:
        'Around 70% chance of spotting at least one of these less-seen animals during your stay.',
      imageUrl: '',
      imageAltText: 'Rare nocturnal and quiet wildlife habitat around Amboseli Manjaro camp grounds',
      imageCaption: '',
    },
  ],
  wildlifeKicker: 'SPECIAL SIGHTINGS AROUND CAMP',
  wildlifeHeading: 'Less-Seen Wildlife Around Camp',
  wildlifeIntro:
    'Around 70% chance of spotting at least one of these special animals during your stay:',
  wildlifeCtaLabel: 'Explore Our Camp',
};

export const DEFAULT_SPECIAL_WILDLIFE: WildlifeItem[] = [
  {
    id: 'starter-slender-mongoose',
    name: 'Slender mongoose (black-tailed mongoose)',
    description: 'Agile daytime hunter often seen moving quietly along camp clearings.',
    imageUrl: '',
    altText: 'Slender mongoose (black-tailed mongoose) around Amboseli Manjaro',
    caption: '',
    published: true,
    sortOrder: 1,
  },
  {
    id: 'starter-genet',
    name: 'Genet',
    description: 'Spotted nocturnal visitor glimpsed near acacia trees after dusk.',
    imageUrl: '',
    altText: 'Genet sighting around Amboseli Manjaro',
    caption: '',
    published: true,
    sortOrder: 2,
  },
  {
    id: 'starter-serval',
    name: 'Serval',
    description: 'Elusive wild cat active around tall grass at dawn and twilight.',
    imageUrl: '',
    altText: 'Serval cat around Amboseli Manjaro',
    caption: '',
    published: true,
    sortOrder: 3,
  },
  {
    id: 'starter-african-wildcat',
    name: 'African wildcat',
    description: 'Quiet dusk prowler along the natural park boundary around camp.',
    imageUrl: '',
    altText: 'African wildcat near Amboseli Manjaro',
    caption: '',
    published: true,
    sortOrder: 4,
  },
  {
    id: 'starter-african-barn-owl',
    name: 'African barn owl',
    description: 'Heard and spotted silently gliding overhead during clear Amboseli nights.',
    imageUrl: '',
    altText: 'African barn owl spotted at Amboseli Manjaro',
    caption: '',
    published: true,
    sortOrder: 5,
  },
];

export const DEFAULT_WELCOME: WelcomeContent = {
  kicker: "INSIDE AMBOSELI NATIONAL PARK · APPROXIMATELY 7 MINUTES' DRIVE FROM AMBOSELI NATIONAL PARK GATE",
  title: 'MOUNT KILIMANJARO, FROM THE CAMP',
  body: 'Mount Kilimanjaro is in full view from within the camp.',
  highlightQuote: 'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.',
  ctaLabel: 'About Manjaro Wildlife Eco Camp',
  imageUrl: CAMP_ASSETS.luxuryTent,
  imageAltText: 'AMBOSELI MANJARO camp view inside Amboseli National Park',
  imageCaption: '',
  imageUrls: [],
};

export const DEFAULT_ABOUT: AboutContent = {
  eyebrowLabel: 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE',
  storyTitle: 'AMBOSELI MANJARO',
  storyBody:
    "Game Lodge & Camping Site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Home of Manjaro Wildlife Eco Camp hospitality, with Mount Kilimanjaro in full view.",
  storyConfigured: false,
  pillarOneLabel: '01 · Mount Kilimanjaro',
  philosophyTitle: 'MOUNT KILIMANJARO, FROM THE CAMP',
  philosophyBody: 'Mount Kilimanjaro is in full view from within the camp.',
  pillarTwoLabel: '02 · Viewing Deck',
  wildlifeSectionTitle: 'EVENINGS AT THE VIEWING DECK',
  wildlifeSectionBody: 'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.',
  pillarThreeLabel: '03 · Location',
  regionTitle: 'OUR LOCATION',
  regionBody: "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate.",
  whyVisitEyebrow: 'MANJARO WILDLIFE ECO CAMP',
  whyVisitTitle: 'Manjaro Wildlife Eco Camp in Amboseli',
  whyVisitPoints: [
    "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate",
    'Mount Kilimanjaro is in full view from within the camp',
    'Evenings at the Viewing Deck: watch the sun set over Amboseli, with Mount Kilimanjaro in sight',
    'Around 70% chance of spotting slender mongoose (black-tailed mongoose), genet, serval, African wildcat, and African barn owl around camp',
  ],
  heroImageUrl: CAMP_ASSETS.acaciaKilimanjaro,
  heroImageAltText: 'Amboseli National Park landscape and Mount Kilimanjaro view from camp',
  editorialImageUrl: CAMP_ASSETS.luxuryTent,
  editorialImageAltText: 'AMBOSELI MANJARO camp grounds',
  imageUrls: [],
};

export const DEFAULT_DINING: DiningContent = {
  eyebrowLabel: 'VIEWING DECK & DINING · AMBOSELI MANJARO',
  headline: 'EVENINGS AT THE VIEWING DECK',
  intro: 'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.',
  environmentLabel: '01 · Atmosphere',
  environmentTitle: 'EVENINGS AT THE VIEWING DECK',
  environmentDescription:
    'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight. Fresh daily meals are prepared in camp for lodge and camping guests.',
  mealInformationLabel: '02 · Cuisine & Meals',
  mealInformationTitle: 'Camp Meals & Dietary Requests',
  mealInformation:
    'Daily meals and any dietary requirements are arranged directly with our camp team before or during your stay.',
  arrangementsLabel: '03 · Private Tables',
  arrangementsTitle: 'Group & Private Arrangements',
  arrangementsNote:
    'Custom meal times and group dining requests can be coordinated directly with camp management.',
  heroImageUrl: VIEWING_DECK_KILIMANJARO_URL,
  heroImageAltText: 'Viewing deck at Amboseli Manjaro with Mount Kilimanjaro in sight',
  secondaryImageUrl: CAMP_ASSETS.luxuryTent,
  secondaryImageAltText: 'AMBOSELI MANJARO dining and camp grounds',
  imageUrls: [],
};

export const DEFAULT_OUR_CAMP: OurCampContent = {
  eyebrowLabel: 'OUR CAMP · AMBOSELI MANJARO',
  headline: 'Game Lodge, Camping Site & Wildlife',
  intro:
    "Inside Amboseli. Kilimanjaro in view. Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate.",
  highlightsEyebrow: 'AMBOSELI MANJARO',
  highlightsHeadline: 'Inside Amboseli. Kilimanjaro in View.',
  facilities: [
    {
      id: 'viewing-deck',
      iconKey: 'eye',
      title: 'EVENINGS AT THE VIEWING DECK',
      description: 'Watch the sun set over Amboseli, with Mount Kilimanjaro in sight.',
    },
    {
      id: 'kilimanjaro',
      iconKey: 'mountain',
      title: 'MOUNT KILIMANJARO, FROM THE CAMP',
      description: 'Mount Kilimanjaro is in full view from within the camp.',
    },
    {
      id: 'location',
      iconKey: 'mapPin',
      title: 'OUR LOCATION',
      description:
        "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate.",
    },
    {
      id: 'lodge-camping',
      iconKey: 'compass',
      title: 'GAME LODGE & CAMPING SITE',
      description:
        'Amboseli Manjaro – Game Lodge & Camping Site, home of Manjaro Wildlife Eco Camp hospitality.',
    },
  ],
  wildlifeEyebrow: 'WILDLIFE AROUND THE CAMP',
  wildlifeHeadline: 'RARE WILDLIFE AROUND CAMP',
  wildlifeIntro:
    'Around 70% chance of spotting at least one of these less-seen animals during your stay:',
};

export const OFFICIAL_CAMP_MAPS_URL = 'https://maps.app.goo.gl/xxoKzDMUZTGYNUCm8?g_st=aw';
export const OFFICIAL_CAMP_LATITUDE = -2.7428214;
export const OFFICIAL_CAMP_LONGITUDE = 37.3807833;

export const DEFAULT_LOCATION: LocationContent = {
  eyebrowLabel: 'OUR LOCATION · AMBOSELI MANJARO',
  regionName: 'Inside Amboseli National Park, Kenya',
  regionDescription:
    "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate.",
  verifiedAddress: 'AMBOSELI MANJARO — Game Lodge & Camping Site, Amboseli, Kenya',
  latitude: OFFICIAL_CAMP_LATITUDE,
  longitude: OFFICIAL_CAMP_LONGITUDE,
  coordinatesVerified: true,
  mapsUrl: OFFICIAL_CAMP_MAPS_URL,
  directionsText:
    "Amboseli Manjaro is inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Use the official Google Maps link for exact turn-by-turn navigation to the camp entrance.",
  nearbyAttractions: [
    "Inside Amboseli National Park · Approximately 7 minutes' drive from Amboseli National Park Gate",
    'Mount Kilimanjaro is in full view from within the camp',
    'Evenings at the Viewing Deck',
    'Rare wildlife sightings around camp',
  ],
  travelInfo:
    'Guests can reach Amboseli National Park by road from Nairobi or by scheduled flight to Amboseli airstrip. Contact our team for arrival details.',
  homeImageUrl: CAMP_ASSETS.acaciaKilimanjaro,
  homeImageAltText: 'Inside Amboseli National Park with Mount Kilimanjaro view',
  homeImageCaption: 'Illustrative view toward Mount Kilimanjaro from Amboseli.',
  conservancyImageUrls: [],
  viewpointsImageUrls: [],
  facilitiesImageUrls: [],
};

export const DEFAULT_CONTACT: ContactContent = {
  eyebrowLabel: 'AMBOSELI MANJARO · BOOKING & CONTACT',
  pageHeadline: 'Make a Booking Enquiry',
  formTitle: 'Stay Enquiry Form',
  formSubtitle:
    'Enquiries are reviewed personally by camp management prior to reservation confirmation.',
  officialPhone: '',
  whatsappNumber: '',
  officialEmail: 'info@manjarowildlife.com',
  reservationHours: 'Monday – Sunday · 07:00 – 20:00 EAT',
  responseNote:
    'Send your travel dates or message Amboseli Manjaro directly to check lodge or camping availability.',
};

export const DEFAULT_NAVIGATION: NavigationContent = {
  brandWordmark: 'AMBOSELI MANJARO',
  links: [
    { label: 'Home', to: '/' },
    { label: 'About Us', to: '/about' },
    { label: 'Accommodation', to: '/accommodation' },
    { label: 'Camping', to: '/camping' },
    { label: 'Safari Experiences', to: '/experiences' },
    { label: 'Gallery', to: '/gallery' },
    { label: 'Dining', to: '/dining' },
    { label: 'Rates & Packages', to: '/rates' },
    { label: 'Travel Partners', to: '/partners' },
    { label: 'Guest Reviews', to: '/reviews' },
    { label: 'Contact & Booking', to: '/contact' },
  ],
  ctaLabel: 'Book / Enquire',
  ctaTo: '/contact',
};

export const DEFAULT_FOOTER: FooterContent = {
  brandTitle: 'AMBOSELI MANJARO',
  brandSubtitle: 'Game Lodge & Camping Site',
  secondaryBrand: 'Manjaro Wildlife Eco Camp',
  exploreHeading: 'Explore',
  enquiriesHeading: 'Reservations & Enquiries',
  exploreLinks: [
    { label: 'About Us', to: '/about' },
    { label: 'Accommodation', to: '/accommodation' },
    { label: 'Camping', to: '/camping' },
    { label: 'Safari Experiences', to: '/experiences' },
    { label: 'Dining & Viewing Deck', to: '/dining' },
    { label: 'Rates & Packages', to: '/rates' },
    { label: 'Travel Partners', to: '/partners' },
    { label: 'Gallery', to: '/gallery' },
    { label: 'Guest Reviews', to: '/reviews' },
    { label: 'Our Community', to: '/community' },
    { label: 'Careers', to: '/careers' },
    { label: 'Check Reservation', to: '/booking/track' },
    { label: 'Location & Travel', to: '/location' },
  ],
  bottomLinks: [
    { label: 'Rates & Packages', to: '/rates' },
    { label: 'Check Reservation', to: '/booking/track' },
    { label: 'Amboseli Location', to: '/location' },
    { label: 'Contact & Booking', to: '/contact' },
  ],
  copyrightNotice: 'AMBOSELI MANJARO – Game Lodge & Camping Site · Manjaro Wildlife Eco Camp.',
};

export const DEFAULT_PAGE_COPY: PageCopyContent = {
  homeAccommodationEyebrow: 'Accommodation',
  homeAccommodationHeading: 'Game Lodge & Camping Site',
  homeAccommodationEmptyTitle: 'Stay Inside Amboseli National Park',
  homeAccommodationEmptyBody:
    "Lodge rooms and camping grounds inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with direct views of Mount Kilimanjaro from within the camp.",
  homeGalleryEyebrow: 'AMBOSELI MANJARO · GALLERY',
  homeGalleryHeading: 'Photographs From Camp & Amboseli',
  homeLocationEyebrow: 'OUR LOCATION',
  homeLocationHeading: 'Inside Amboseli National Park',
  homeCtaEyebrow: 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE',
  homeCtaHeading: 'Plan Your Stay at Amboseli Manjaro',
  homeCtaBody:
    "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Send your preferred travel dates to enquire directly.",
  homeCtaButtonLabel: 'Book Your Stay',
  accommodationEyebrow: 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE',
  accommodationHeadline: 'Lodge Rooms & Camping Site',
  accommodationIntro:
    "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with Mount Kilimanjaro in full view from within the camp.",
  accommodationEmptyTitle: 'Game Lodge & Camping Site',
  accommodationEmptyBody:
    "Stay inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate. Mount Kilimanjaro is in full view from within the camp, with evenings at the Viewing Deck. Contact us for current availability and rates.",
  galleryEyebrow: 'AMBOSELI MANJARO – GAME LODGE & CAMPING SITE',
  galleryHeadline: 'Camp & Wildlife Gallery',
  galleryIntro:
    'Photographs and videos from Amboseli Manjaro and Manjaro Wildlife Eco Camp inside Amboseli National Park.',
};

export const DEFAULT_SEO: SeoContent = {
  siteTitle: 'AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
  metaDescription:
    "AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, offering Amboseli accommodation, camping, wildlife, birdwatching & Mount Kilimanjaro views.",
  ogTitle: 'AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
  ogDescription:
    'Amboseli safari lodge and camping site inside Amboseli National Park with wildlife experiences, birdwatching, and Mount Kilimanjaro views.',
  keywords:
    'AMBOSELI MANJARO, Amboseli accommodation, camping in Amboseli National Park, Amboseli safari lodge, Amboseli wildlife experiences, birdwatching in Amboseli, Mount Kilimanjaro views from Amboseli',
  canonicalUrl: 'https://manjarowildlife.com',
  sitePublished: true,
  maintenanceMessage:
    'AMBOSELI MANJARO is currently updating its website. Please contact our team directly by email or WhatsApp.',
  pageSeo: {
    '/about': {
      title: 'About | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Learn about AMBOSELI MANJARO — Game Lodge & Camping Site, home of Manjaro Wildlife Eco Camp inside Amboseli National Park with Mount Kilimanjaro views.',
    },
    '/accommodation': {
      title: 'Amboseli Accommodation & Camping | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        "Explore luxury tents, game lodge suites, and camping in Amboseli National Park at AMBOSELI MANJARO, approximately 7 minutes' drive from Amboseli National Park Gate.",
    },
    '/camping': {
      title: 'Camping in Amboseli National Park | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        "Pitch camp inside Amboseli National Park at AMBOSELI MANJARO, approximately 7 minutes' drive from Amboseli National Park Gate, with viewing deck evenings and Mount Kilimanjaro views.",
    },
    '/rates': {
      title: 'Rates & Safari Packages | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'View official accommodation rates, camping tariffs, and Amboseli safari packages at AMBOSELI MANJARO inside Amboseli National Park.',
    },
    '/partners': {
      title: 'Trusted Travel Partners | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Meet our trusted tour operators and travel partners working with AMBOSELI MANJARO inside Amboseli National Park, Kenya.',
    },
    '/reserve': {
      title: 'Reserve Your Stay | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Check availability and book Amboseli accommodation or camping at AMBOSELI MANJARO inside Amboseli National Park with full-payment reservation confirmation.',
    },
    '/our-camp': {
      title: 'Our Camp & Viewing Deck | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Experience our Amboseli safari lodge inside the park, evenings at the Viewing Deck, Mount Kilimanjaro views from Amboseli, and wildlife around camp.',
    },
    '/experiences': {
      title: 'Wildlife & Birdwatching in Amboseli | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Discover Amboseli wildlife experiences, elephant sightings, and birdwatching in Amboseli from AMBOSELI MANJARO inside Amboseli National Park.',
    },
    '/dining': {
      title: 'Viewing Deck & Dining | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Enjoy camp dining and golden evenings at the Viewing Deck overlooking Amboseli National Park with Mount Kilimanjaro views from Amboseli.',
    },
    '/gallery': {
      title: 'Photo & Video Gallery | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Browse photographs and videos of AMBOSELI MANJARO — Game Lodge & Camping Site, wildlife, suites, and Mount Kilimanjaro views in Amboseli.',
    },
    '/location': {
      title: 'Location & Directions | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        "Find AMBOSELI MANJARO inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate, with road and airstrip access details in southern Kenya.",
    },
    '/contact': {
      title: 'Contact & Enquiries | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Contact AMBOSELI MANJARO — Game Lodge & Camping Site for Amboseli accommodation bookings, camping enquiries, and safari planning.',
    },
    '/reviews': {
      title: 'Guest Reviews | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Read verified guest experiences shared by visitors to AMBOSELI MANJARO — Game Lodge & Camping Site inside Amboseli National Park.',
    },
    '/community': {
      title: 'Our Community | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Discover community stories, people, and conservation stewardship connected to Amboseli National Park at AMBOSELI MANJARO.',
    },
    '/careers': {
      title: 'Careers & Vacancies | AMBOSELI MANJARO — GAME LODGE & CAMPING SITE',
      description:
        'Explore current hospitality and safari camp job opportunities with AMBOSELI MANJARO in Amboseli National Park, Kenya.',
    },
  },
};

export const DEFAULT_GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'default-sanctuary-veranda',
    title: 'Twilight Camp Veranda',
    caption: 'Warm evening lantern ambiance at the camp.',
    category: 'Accommodation',
    mediaType: 'image',
    url: CAMP_ASSETS.luxuryTent,
    aspectRatio: 'landscape',
    floatingFeatured: true,
    published: true,
    sortOrder: 1,
  },
  {
    id: 'default-elephants-kilimanjaro',
    title: 'Dawn Crossing Beneath Kilimanjaro',
    caption: 'Illustrative Amboseli wildlife landscape in first morning light.',
    category: 'Wildlife',
    mediaType: 'image',
    url: CAMP_ASSETS.heroElephants,
    aspectRatio: 'landscape',
    floatingFeatured: true,
    published: true,
    sortOrder: 2,
  },
  {
    id: 'default-lioness-savannah',
    title: 'Savannah Calm at Golden Hour',
    caption: 'Illustrative African safari wildlife at dusk in sunlit Amboseli grass.',
    category: 'Wildlife',
    mediaType: 'image',
    url: CAMP_ASSETS.lionessDusk,
    aspectRatio: 'portrait',
    floatingFeatured: true,
    published: true,
    sortOrder: 3,
  },
  {
    id: 'default-acacia-sunrise',
    title: 'Acacia Silhouette & Snow Crown',
    caption: 'Illustrative Amboseli landscape beneath Mount Kilimanjaro.',
    category: 'Landscapes',
    mediaType: 'image',
    url: CAMP_ASSETS.acaciaKilimanjaro,
    aspectRatio: 'portrait',
    floatingFeatured: true,
    published: true,
    sortOrder: 4,
  },
  {
    id: 'default-acacia-bush-dining',
    title: 'Lantern Bush Dining',
    caption: 'Open-air evening dining ambiance.',
    category: 'Dining',
    mediaType: 'image',
    url: CAMP_ASSETS.bushDining,
    aspectRatio: 'landscape',
    floatingFeatured: true,
    published: true,
    sortOrder: 5,
  },
];

export const EXPERIENCE_CATEGORIES = [
  'Wildlife Viewing',
  'Safari Experiences',
  'Bird Watching',
  'Nature Photography',
  'Amboseli Exploration',
  'Cultural Experiences',
] as const;
