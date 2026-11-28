import {
  AboutContent,
  ContactContent,
  DiningContent,
  GalleryItem,
  HeroContent,
  LocationContent,
  SeoContent,
  WelcomeContent,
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

export const DEFAULT_HERO: HeroContent = {
  headline: 'Discover Luxury in the Heart of Amboseli',
  subheadline:
    'Experience exceptional safari hospitality, beautiful accommodation and the remarkable landscapes of Amboseli, Kenya, at Amboseli Manjaro Safari Camp.',
  tagline: 'Where Luxury Meets the Wild.',
  videoUrl: '',
  fallbackImageUrl: CAMP_ASSETS.luxuryTent,
  secondaryImageUrl: CAMP_ASSETS.heroElephants,
  imageUrls: [],
  desktopFocalX: 50,
  desktopFocalY: 50,
  mobileFocalX: 50,
  mobileFocalY: 50,
  heroPhotoLabel: '',
  primaryCtaLabel: 'Book Your Stay',
  secondaryCtaLabel: 'Explore Our Camp',
  tertiaryCtaLabel: 'Discover Safari Experiences',
};

export const DEFAULT_WELCOME: WelcomeContent = {
  kicker: 'Amboseli, Kenya',
  title: 'A Private Safari Sanctuary Where Luxury Meets the Wild',
  body: 'Amboseli Manjaro Safari Camp is an intimate luxury safari camp in Amboseli, Kenya. Framed by acacia horizons and unhurried Kenyan hospitality, our camp welcomes discerning travellers seeking serene accommodation, genuine warmth, and effortless access to remarkable landscapes.',
  highlightQuote:
    'Thoughtful safari hospitality crafted to honour the quiet beauty of Amboseli.',
  imageUrl: CAMP_ASSETS.luxuryTent,
  imageUrls: [],
};

export const DEFAULT_ABOUT: AboutContent = {
  storyTitle: 'Amboseli Manjaro Safari Camp',
  storyBody:
    'Set on quiet savannah plains in Amboseli, Kenya, Amboseli Manjaro Safari Camp offers refined safari hospitality, tranquil tented accommodation, and personal care beneath open African skies.',
  storyConfigured: false,
  philosophyTitle: 'Hospitality Philosophy',
  philosophyBody:
    'Where Luxury Meets the Wild is expressed through quiet attentiveness, generous privacy, warm Kenyan welcome, and deep respect for the surrounding landscape.',
  wildlifeSectionTitle: 'Nature & Wildlife Encounter',
  wildlifeSectionBody:
    'Positioned within the greater Amboseli region, guests enjoy convenient access to classic safari drives, sweeping views toward Mount Kilimanjaro, and golden equatorial twilight.',
  regionTitle: 'The Amboseli Region',
  regionBody:
    'In southern Kenya near the foothills of Kilimanjaro, Amboseli is celebrated for open savannah plains, iconic elephant herds, and unforgettable morning light.',
  whyVisitTitle: 'Why Guests Choose Amboseli Manjaro Safari Camp',
  whyVisitPoints: [
    'Refined safari accommodation set amid quiet Amboseli savannah landscapes',
    'Attentive, personal hospitality from first enquiry through your departure',
    'Authentic open-air dining and serene spaces crafted for relaxation',
    'Convenient access to iconic Amboseli safari drives and Mount Kilimanjaro views',
  ],
  heroImageUrl: CAMP_ASSETS.acaciaKilimanjaro,
  editorialImageUrl: CAMP_ASSETS.luxuryTent,
  imageUrls: [],
};

export const DEFAULT_DINING: DiningContent = {
  headline: 'Dining Under Open Kenyan Skies',
  intro:
    'Seasonal regional flavours, warm Kenyan hospitality, and relaxed open-air dining crafted at Amboseli Manjaro Safari Camp.',
  environmentTitle: 'The Dining Environment',
  environmentDescription:
    'From lantern-lit evening tables to tranquil morning breakfasts overlooking the Amboseli plains, dining spaces are arranged for comfort, warmth, and quiet atmosphere.',
  mealInformationTitle: 'Available Meal Information',
  mealInformation:
    'Daily menus, fresh local produce, and individual dietary preferences are coordinated directly with our hospitality team prior to arrival.',
  arrangementsTitle: 'Private & Bush Arrangements',
  arrangementsNote:
    'Private dining setups, sundowners, and tailored hospitality requests can be arranged directly through our reservations team.',
  heroImageUrl: CAMP_ASSETS.bushDining,
  secondaryImageUrl: CAMP_ASSETS.luxuryTent,
  imageUrls: [],
};

export const DEFAULT_LOCATION: LocationContent = {
  regionName: 'Amboseli, Kajiado County, Kenya',
  regionDescription:
    'Situated within the greater Amboseli ecosystem in southern Kenya, framed by sweeping savannah plains and views toward Mount Kilimanjaro.',
  verifiedAddress: '',
  latitude: -2.6527,
  longitude: 37.2606,
  coordinatesVerified: false,
  directionsText:
    'Detailed access directions and transfer coordination from local airstrips or Nairobi are shared directly upon stay enquiry.',
  nearbyAttractions: [
    'Amboseli National Park savannah and wetland circuits',
    'Observation Hill panoramic viewpoint',
    'Mount Kilimanjaro northern slopes vistas',
    'Seasonal Amboseli wildlife and birding habitats',
  ],
  travelInfo:
    'Guests reach Amboseli via short scheduled flights from Nairobi Wilson Airport to Amboseli airstrip or via scenic road transfer from Nairobi.',
  conservancyImageUrls: [],
  viewpointsImageUrls: [],
  facilitiesImageUrls: [],
};

export const DEFAULT_CONTACT: ContactContent = {
  officialPhone: '',
  whatsappNumber: '',
  officialEmail: 'manjarowildlife@gmail.com',
  reservationHours: 'Monday – Sunday · 07:00 – 20:00 EAT',
  responseNote:
    'Send your preferred dates or message Amboseli Manjaro Safari Camp directly to check availability and plan your stay.',
};

export const DEFAULT_SEO: SeoContent = {
  siteTitle: 'Amboseli Manjaro Safari Camp – Where Luxury Meets the Wild.',
  metaDescription:
    'Amboseli Manjaro Safari Camp offers refined safari accommodation and warm Kenyan hospitality in Amboseli, Kenya. Where Luxury Meets the Wild.',
  ogTitle: 'Amboseli Manjaro Safari Camp – Where Luxury Meets the Wild.',
  ogDescription:
    'Discover luxury in the heart of Amboseli with authentic camp hospitality, serene accommodation, and unforgettable Kenyan safari experiences.',
  keywords:
    'Amboseli Manjaro Safari Camp, luxury safari camp Amboseli, Amboseli accommodation Kenya, Where Luxury Meets the Wild',
  canonicalUrl: '',
  sitePublished: true,
  maintenanceMessage:
    'Amboseli Manjaro Safari Camp is currently updating our website. Please contact our reservations team directly.',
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
