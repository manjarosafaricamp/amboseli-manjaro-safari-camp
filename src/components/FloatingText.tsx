import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useOptionalTranslation } from '../contexts/TranslationContext';

export const LUXURY_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const SCROLL_VIEWPORT = { once: true, amount: 'some' as const };

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div' | 'li';

interface FloatingWordsProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p';
  className?: string;
  /** Delay before the first word starts floating upward (seconds) */
  delay?: number;
  /** Per-word progressive stagger (seconds). Subtle default: 0.045s */
  stagger?: number;
  /** Vertical rise distance in px */
  yOffset?: number;
  /** Set true for above-the-fold Hero & Page Header H1s so they animate immediately on mount */
  immediate?: boolean;
  /** Preserve exact brand wording from automatic translation */
  noTranslate?: boolean;
}

/**
 * Progressive word-by-word floating heading animation.
 * - Splits into smoothly staggered words in English so headlines feel editorial & alive.
 * - Falls back to whole-phrase upward float during active multilingual DOM translation so
 *   11-language sentence word order and grammar stay 100% intact.
 * - Respects prefers-reduced-motion cleanly.
 */
export const FloatingWords: React.FC<FloatingWordsProps> = ({
  text,
  as = 'h2',
  className = '',
  delay = 0.06,
  stagger = 0.045,
  yOffset = 20,
  immediate = false,
  noTranslate = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const translation = useOptionalTranslation();
  const cleanText = (text || '').trim();
  const isEnglishOrUntranslated = !translation || translation.language === 'en';
  const words = cleanText ? cleanText.split(/\s+/) : [];
  const canSplitWords = !prefersReducedMotion && isEnglishOrUntranslated && words.length > 1;

  const MotionTag = motion[as];

  if (prefersReducedMotion) {
    const StaticTag = as;
    return (
      <StaticTag
        translate={noTranslate ? 'no' : undefined}
        className={`${noTranslate ? 'notranslate ' : ''}${className}`.trim()}
      >
        {cleanText}
      </StaticTag>
    );
  }

  if (!canSplitWords) {
    return (
      <MotionTag
        translate={noTranslate ? 'no' : undefined}
        initial={{ opacity: 0, y: yOffset }}
        animate={immediate ? { opacity: 1, y: 0 } : undefined}
        whileInView={immediate ? undefined : { opacity: 1, y: 0 }}
        viewport={immediate ? undefined : SCROLL_VIEWPORT}
        transition={{ duration: 0.72, delay, ease: LUXURY_EASE }}
        className={`${noTranslate ? 'notranslate ' : ''}${className}`.trim()}
      >
        {cleanText}
      </MotionTag>
    );
  }

  return (
    <MotionTag
      aria-label={cleanText}
      translate={noTranslate ? 'no' : undefined}
      initial="hidden"
      animate={immediate ? 'visible' : undefined}
      whileInView={immediate ? undefined : 'visible'}
      viewport={immediate ? undefined : SCROLL_VIEWPORT}
      className={`${noTranslate ? 'notranslate ' : ''}${className}`.trim()}
    >
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <motion.span
            aria-hidden="true"
            variants={{
              hidden: { opacity: 0, y: yOffset },
              visible: {
                opacity: 1,
                y: 0,
                transition: {
                  duration: 0.66,
                  delay: delay + Math.min(idx, 10) * stagger,
                  ease: LUXURY_EASE,
                },
              },
            }}
            className="inline-block will-change-transform"
          >
            {word}
          </motion.span>
          {idx < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </MotionTag>
  );
};

interface FloatingRevealProps {
  children: React.ReactNode;
  as?: HeadingTag;
  className?: string;
  delay?: number;
  yOffset?: number;
  duration?: number;
  immediate?: boolean;
  noTranslate?: boolean;
}

/**
 * Smooth upward float + fade entrance for kickers, subtitles, descriptions,
 * paragraphs, and CTA blocks. Triggers once on viewport scroll (or on mount when immediate=true).
 */
export const FloatingReveal: React.FC<FloatingRevealProps> = ({
  children,
  as = 'div',
  className = '',
  delay = 0,
  yOffset = 20,
  duration = 0.68,
  immediate = false,
  noTranslate = false,
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    const StaticTag = as;
    return (
      <StaticTag
        translate={noTranslate ? 'no' : undefined}
        className={`${noTranslate ? 'notranslate ' : ''}${className}`.trim()}
      >
        {children}
      </StaticTag>
    );
  }

  const MotionTag = motion[as];

  return (
    <MotionTag
      translate={noTranslate ? 'no' : undefined}
      initial={{ opacity: 0, y: yOffset }}
      animate={immediate ? { opacity: 1, y: 0 } : undefined}
      whileInView={immediate ? undefined : { opacity: 1, y: 0 }}
      viewport={immediate ? undefined : SCROLL_VIEWPORT}
      transition={{ duration, delay, ease: LUXURY_EASE }}
      className={`${noTranslate ? 'notranslate ' : ''}${className}`.trim()}
    >
      {children}
    </MotionTag>
  );
};
