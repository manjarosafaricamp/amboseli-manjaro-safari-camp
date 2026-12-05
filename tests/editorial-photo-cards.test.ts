import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { EditorialPhotoCard } from '../src/components/EditorialPhotoCard';
import { PhotoDetailModal } from '../src/components/PhotoDetailModal';
import { FloatingGallerySection } from '../src/components/FloatingGallerySection';
import { LightboxModal } from '../src/components/LightboxModal';
import { PremiumPhotoGallery } from '../src/components/PremiumPhotoGallery';
import { FloatingReveal, FloatingWords } from '../src/components/FloatingText';
import { TranslationContext } from '../src/contexts/TranslationContext';
import { SUPPORTED_SITE_LANGUAGES, getSiteLanguageMeta } from '../src/lib/i18n';
import { DEFAULT_GALLERY_ITEMS } from '../src/lib/defaults';

// 1. EditorialPhotoCard renders title, kicker, protected price, line-clamp-2 description, and READ MORE inside the photo button
const cardHtml = renderToStaticMarkup(
  React.createElement(
    MemoryRouter,
    null,
    React.createElement(EditorialPhotoCard, {
      imageUrl: 'https://example.com/safari-suite.jpg',
      imageAlt: 'Savannah Tented Suite',
      kicker: 'Up to 2 Adults',
      priceLabel: 'USD 240 / night',
      title: 'Savannah Tented Suite',
      description: 'Elevated canvas suite overlooking Mount Kilimanjaro and acacia plains.',
      onReadMore: () => {},
      floatingVariant: 'gentle',
    })
  )
);

assert.ok(cardHtml.includes('rounded-2xl'), 'Card should have rounded-2xl corners');
assert.ok(cardHtml.includes('Savannah Tented Suite'), 'Card should display title inside image');
assert.ok(cardHtml.includes('line-clamp-2'), 'Description should be capped cleanly to 2 lines');
assert.ok(cardHtml.includes('Read More'), 'Card should include clear Read More button');
assert.ok(
  cardHtml.includes('translate="no"') && cardHtml.includes('USD 240 / night'),
  'Price label should stay marked notranslate inside card'
);
assert.ok(cardHtml.includes('animate-float-gentle'), 'Floating variant CSS class should apply');
assert.ok(cardHtml.includes('from-[#0B1712]/95'), 'Dark gradient overlay scrim should be present');

// 2. PhotoDetailModal renders empty when closed and renders full content when open
const closedModalHtml = renderToStaticMarkup(
  React.createElement(
    MemoryRouter,
    null,
    React.createElement(PhotoDetailModal, {
      item: null,
      onClose: () => {},
    })
  )
);
assert.equal(closedModalHtml, '', 'Closed PhotoDetailModal should render nothing');

const fullDescription =
  'Full suite description with panoramic views of Mount Kilimanjaro, private viewing veranda, en-suite stone shower, and morning game drive access.';
const openModalHtml = renderToStaticMarkup(
  React.createElement(
    MemoryRouter,
    null,
    React.createElement(PhotoDetailModal, {
      item: {
        id: 'suite-1',
        title: 'Kilimanjaro View Lodge Suite',
        subtitle: 'Elevated savannah sanctuary',
        category: 'Accommodation Suite',
        meta: '2 Adults · 1 Child',
        priceLabel: 'USD 310 / night',
        imageUrl: 'https://example.com/suite-main.jpg',
        imageUrls: ['https://example.com/suite-main.jpg', 'https://example.com/suite-veranda.jpg'],
        description: fullDescription,
        highlights: [{ label: 'Amenities', items: ['Private Veranda', 'En-suite Shower'] }],
        primaryAction: { label: 'Reserve Suite', to: '/reserve?suite=suite-1' },
      },
      onClose: () => {},
    })
  )
);

assert.ok(openModalHtml.includes('role="dialog"'), 'Modal should have dialog role');
assert.ok(openModalHtml.includes('aria-modal="true"'), 'Modal should mark aria-modal');
assert.ok(openModalHtml.includes('aria-label="Close detail view"'), 'Modal should include close button');
assert.ok(openModalHtml.includes('min-w-[44px] min-h-[44px]'), 'Close button should have >= 44px touch target');
assert.ok(openModalHtml.includes(fullDescription), 'Modal should show full untruncated description');
assert.ok(openModalHtml.includes('Private Veranda'), 'Modal should render highlight items');
assert.ok(openModalHtml.includes('/reserve?suite=suite-1'), 'Modal should render primary action link');

// 3. FloatingGallerySection renders featured items with Read More inside photos
const floatingHtml = renderToStaticMarkup(
  React.createElement(
    MemoryRouter,
    null,
    React.createElement(FloatingGallerySection, {
      items: DEFAULT_GALLERY_ITEMS,
      showQuickLinksFooter: true,
    })
  )
);
assert.ok(
  floatingHtml.includes('Twilight Camp Veranda'),
  'FloatingGallerySection should render default featured items'
);
assert.ok(floatingHtml.includes('Read More'), 'FloatingGallerySection frames should include Read More');
assert.ok(floatingHtml.includes('/gallery'), 'FloatingGallerySection footer links to gallery');
assert.ok(floatingHtml.includes('/community'), 'FloatingGallerySection footer links to community');
assert.ok(floatingHtml.includes('/careers'), 'FloatingGallerySection footer links to careers');

// 4. PremiumPhotoGallery supports optional overlaid text & Read More
const galleryHtml = renderToStaticMarkup(
  React.createElement(
    MemoryRouter,
    null,
    React.createElement(PremiumPhotoGallery, {
      images: ['https://example.com/deck-1.jpg', 'https://example.com/deck-2.jpg'],
      title: 'Viewing Deck',
      overlayKicker: '01 · Viewing Deck',
      overlayTitle: 'Evenings at the Viewing Deck',
      overlayDescription: 'Watch sunset over Amboseli plains beneath Kilimanjaro.',
      onReadMore: () => {},
    })
  )
);
assert.ok(galleryHtml.includes('Evenings at the Viewing Deck'));
assert.ok(galleryHtml.includes('Read More'));
assert.ok(galleryHtml.includes('rounded-2xl'));

// 5. LightboxModal renders dialog cleanly when activeIndex is valid
const lightboxHtml = renderToStaticMarkup(
  React.createElement(
    MemoryRouter,
    null,
    React.createElement(LightboxModal, {
      items: DEFAULT_GALLERY_ITEMS,
      activeIndex: 0,
      onClose: () => {},
      onChangeIndex: () => {},
    })
  )
);
assert.ok(lightboxHtml.includes('Twilight Camp Veranda'));
assert.ok(lightboxHtml.includes('aria-label="Close lightbox"'));

// 6. FloatingWords splits into staggered word spans in English and renders safely outside TranslationProvider
const wordsHtml = renderToStaticMarkup(
  React.createElement(FloatingWords, {
    as: 'h2',
    text: 'Why Stay at Amboseli Manjaro',
    className: 'font-serif text-4xl',
  })
);
assert.ok(
  wordsHtml.includes('aria-label="Why Stay at Amboseli Manjaro"'),
  'FloatingWords should provide aria-label for accessible heading text'
);
assert.ok(
  wordsHtml.includes('aria-hidden="true"') && wordsHtml.includes('Amboseli'),
  'FloatingWords should render staggered word spans in English'
);
assert.ok(!wordsHtml.includes('notranslate'), 'Translatable headings should not be marked notranslate');

// 7. FloatingWords marks brand headings notranslate only when requested
const brandWordsHtml = renderToStaticMarkup(
  React.createElement(FloatingWords, {
    as: 'h1',
    immediate: true,
    noTranslate: true,
    text: 'AMBOSELI MANJARO',
  })
);
assert.ok(brandWordsHtml.includes('translate="no"'), 'Brand hero H1 should preserve notranslate attribute');

// 8. FloatingWords switches to whole-phrase mode when active site language is non-English
const frenchWordsHtml = renderToStaticMarkup(
  React.createElement(
    TranslationContext.Provider,
    {
      value: {
        language: 'fr',
        languageMeta: getSiteLanguageMeta('fr'),
        supportedLanguages: SUPPORTED_SITE_LANGUAGES,
        status: 'active',
        unavailableMessage: null,
        dismissedNotice: false,
        isRtlActive: false,
        setLanguage: () => {},
        resetToEnglish: () => {},
        dismissUnavailableNotice: () => {},
      },
    },
    React.createElement(FloatingWords, {
      as: 'h2',
      text: 'Rates & Packages',
    })
  )
);
assert.ok(
  frenchWordsHtml.includes('>Rates &amp; Packages</h2>'),
  'FloatingWords should keep continuous text node during non-English translation so sentence grammar translates coherently'
);

// 9. FloatingReveal renders children cleanly with expected semantic wrapper
const revealHtml = renderToStaticMarkup(
  React.createElement(FloatingReveal, {
    as: 'p',
    immediate: true,
    className: 'text-base',
    children: "Inside Amboseli National Park, approximately 7 minutes' drive from Amboseli National Park Gate.",
  })
);
assert.ok(
  revealHtml.startsWith('<p ') &&
    revealHtml.includes('class="text-base"') &&
    revealHtml.includes(
      'Inside Amboseli National Park, approximately 7 minutes&#x27; drive from Amboseli National Park Gate.</p>'
    ),
  'FloatingReveal should preserve semantic tag, className, and text content'
);

console.log('✓ All EditorialPhotoCard, FloatingText, PhotoDetailModal, FloatingGallerySection, PremiumPhotoGallery & LightboxModal verification assertions passed');
