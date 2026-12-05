import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import {
  SUPPORTED_SITE_LANGUAGES,
  SiteLanguageOption,
  TranslationUnavailableError,
  getSiteLanguageMeta,
  isProtectedNonTranslatableText,
  loadSavedSiteLanguage,
  persistSiteLanguage,
  requestTranslationBatch,
} from '../lib/i18n';

export type TranslationStatusState = 'idle' | 'translating' | 'active' | 'unavailable';

interface TranslationContextValue {
  language: string;
  languageMeta: SiteLanguageOption;
  supportedLanguages: readonly SiteLanguageOption[];
  status: TranslationStatusState;
  unavailableMessage: string | null;
  dismissedNotice: boolean;
  isRtlActive: boolean;
  setLanguage: (code: string) => void;
  resetToEnglish: () => void;
  dismissUnavailableNotice: () => void;
}

export const TranslationContext = createContext<TranslationContextValue | undefined>(undefined);

const SKIP_ELEMENT_SELECTOR = [
  'script',
  'style',
  'noscript',
  'svg',
  'code',
  'pre',
  'kbd',
  'samp',
  'input',
  'textarea',
  '.notranslate',
  '[translate="no"]',
].join(',');

function shouldSkipTextNode(node: Text): boolean {
  const parent = node.parentElement;
  if (!parent) return true;
  if (parent.closest(SKIP_ELEMENT_SELECTOR)) return true;
  const raw = node.nodeValue || '';
  if (!raw.trim()) return true;
  return false;
}

export const TranslationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  const [language, setLanguageState] = useState<string>(() => loadSavedSiteLanguage());
  const [status, setStatus] = useState<TranslationStatusState>('idle');
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);
  const [dismissedNotice, setDismissedNotice] = useState(false);

  const originalByNodeRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const lastWrittenByNodeRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const trackedNodesRef = useRef<Set<Text>>(new Set());
  const activeRunIdRef = useRef(0);
  const isApplyingDomMutationsRef = useRef(false);
  const inFlightPassRef = useRef(false);
  const queuedRescanRef = useRef(false);
  const statusRef = useRef<TranslationStatusState>('idle');
  statusRef.current = status;

  const languageMeta = useMemo(() => getSiteLanguageMeta(language), [language]);

  const restoreTrackedNodesToEnglish = useCallback(() => {
    isApplyingDomMutationsRef.current = true;
    try {
      for (const node of trackedNodesRef.current) {
        const original = originalByNodeRef.current.get(node);
        const lastWritten = lastWrittenByNodeRef.current.get(node);
        if (original !== undefined && node.nodeValue === lastWritten) {
          node.nodeValue = original;
        }
        lastWrittenByNodeRef.current.delete(node);
      }
      if (typeof document !== 'undefined') {
        document.documentElement.lang = 'en';
        document.documentElement.dir = 'ltr';
      }
    } finally {
      isApplyingDomMutationsRef.current = false;
    }
  }, []);

  const setLanguage = useCallback(
    (rawCode: string) => {
      const next = getSiteLanguageMeta(rawCode).code;
      persistSiteLanguage(next);
      setDismissedNotice(false);
      setUnavailableMessage(null);
      queuedRescanRef.current = false;
      if (next === 'en') {
        activeRunIdRef.current += 1;
        inFlightPassRef.current = false;
        restoreTrackedNodesToEnglish();
        setStatus('idle');
      }
      setLanguageState(next);
    },
    [restoreTrackedNodesToEnglish]
  );

  const resetToEnglish = useCallback(() => {
    setLanguage('en');
  }, [setLanguage]);

  const dismissUnavailableNotice = useCallback(() => {
    setDismissedNotice(true);
  }, []);

  const applyPageTranslation = useCallback(
    async (targetLang: string, runId: number) => {
      if (typeof document === 'undefined') return;
      if (isAdminRoute || targetLang === 'en') {
        restoreTrackedNodesToEnglish();
        setStatus('idle');
        return;
      }

      if (inFlightPassRef.current) {
        queuedRescanRef.current = true;
        return;
      }

      const roots = Array.from(
        document.querySelectorAll<HTMLElement>('[data-public-translatable="true"]')
      );
      if (roots.length === 0) {
        document.documentElement.lang = 'en';
        document.documentElement.dir = 'ltr';
        return;
      }

      const nodesToTranslate: Text[] = [];
      const coreTextsToTranslate: string[] = [];
      const nodeLeadingSpace: string[] = [];
      const nodeTrailingSpace: string[] = [];

      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let current = walker.nextNode();
        while (current) {
          const textNode = current as Text;
          current = walker.nextNode();
          if (shouldSkipTextNode(textNode)) continue;

          const currentValue = textNode.nodeValue || '';
          const lastWritten = lastWrittenByNodeRef.current.get(textNode);
          let original = originalByNodeRef.current.get(textNode);

          if (original === undefined || (lastWritten !== undefined && currentValue !== lastWritten)) {
            original = currentValue;
            originalByNodeRef.current.set(textNode, original);
            lastWrittenByNodeRef.current.delete(textNode);
          } else if (lastWritten !== undefined && currentValue === lastWritten && statusRef.current === 'active') {
            // Node already displays the active translated text
            continue;
          }

          trackedNodesRef.current.add(textNode);
          const trimmed = original.trim();
          if (isProtectedNonTranslatableText(trimmed)) {
            continue;
          }

          const leadMatch = original.match(/^\s*/);
          const trailMatch = original.match(/\s*$/);
          nodesToTranslate.push(textNode);
          coreTextsToTranslate.push(trimmed);
          nodeLeadingSpace.push(leadMatch ? leadMatch[0] : '');
          nodeTrailingSpace.push(trailMatch ? trailMatch[0] : '');
        }
      }

      if (nodesToTranslate.length === 0) {
        if (activeRunIdRef.current === runId) {
          const meta = getSiteLanguageMeta(targetLang);
          document.documentElement.lang = meta.code;
          document.documentElement.dir = meta.dir;
          setStatus('active');
        }
        return;
      }

      inFlightPassRef.current = true;
      if (statusRef.current !== 'active') {
        setStatus('translating');
      }

      try {
        const translatedCores = await requestTranslationBatch(coreTextsToTranslate, targetLang);
        if (activeRunIdRef.current !== runId) return;

        isApplyingDomMutationsRef.current = true;
        try {
          for (let i = 0; i < nodesToTranslate.length; i += 1) {
            const node = nodesToTranslate[i];
            if (!node.isConnected) continue;
            const translatedCore = translatedCores[i];
            if (typeof translatedCore !== 'string' || !translatedCore) continue;
            const formatted = `${nodeLeadingSpace[i]}${translatedCore}${nodeTrailingSpace[i]}`;
            node.nodeValue = formatted;
            lastWrittenByNodeRef.current.set(node, formatted);
          }
          const meta = getSiteLanguageMeta(targetLang);
          document.documentElement.lang = meta.code;
          document.documentElement.dir = meta.dir;
        } finally {
          isApplyingDomMutationsRef.current = false;
        }

        setUnavailableMessage(null);
        setStatus('active');
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        restoreTrackedNodesToEnglish();
        const meta = getSiteLanguageMeta(targetLang);
        const detail =
          err instanceof TranslationUnavailableError && err.code === 'TRANSLATION_UNCONFIGURED'
            ? `Instant ${meta.label} translation is temporarily unavailable right now. Displaying verified English copy.`
            : `Unable to load ${meta.label} translation right now. Displaying verified English copy.`;
        setUnavailableMessage(detail);
        setStatus('unavailable');
      } finally {
        inFlightPassRef.current = false;
        if (queuedRescanRef.current && activeRunIdRef.current === runId) {
          queuedRescanRef.current = false;
          window.setTimeout(() => {
            if (activeRunIdRef.current === runId) {
              void applyPageTranslation(targetLang, runId);
            }
          }, 120);
        }
      }
    },
    [isAdminRoute, restoreTrackedNodesToEnglish]
  );

  useEffect(() => {
    const runId = ++activeRunIdRef.current;
    queuedRescanRef.current = false;
    inFlightPassRef.current = false;

    if (isAdminRoute || language === 'en') {
      restoreTrackedNodesToEnglish();
      setStatus('idle');
      return;
    }

    const initialTimer = window.setTimeout(() => {
      void applyPageTranslation(language, runId);
    }, 100);

    if (typeof MutationObserver === 'undefined') {
      return () => window.clearTimeout(initialTimer);
    }

    let debounceTimer: number | null = null;
    const observer = new MutationObserver((mutations) => {
      if (isApplyingDomMutationsRef.current) return;
      if (activeRunIdRef.current !== runId) return;
      const hasTranslatableChange = mutations.some((m) => {
        const el =
          m.target.nodeType === Node.ELEMENT_NODE
            ? (m.target as Element)
            : m.target.parentElement;
        return Boolean(el && !el.closest(SKIP_ELEMENT_SELECTOR));
      });
      if (!hasTranslatableChange) return;

      if (inFlightPassRef.current) {
        queuedRescanRef.current = true;
        return;
      }

      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (activeRunIdRef.current === runId) {
          void applyPageTranslation(language, runId);
        }
      }, 280);
    });

    const roots = Array.from(
      document.querySelectorAll<HTMLElement>('[data-public-translatable="true"]')
    );
    for (const root of roots) {
      observer.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    return () => {
      window.clearTimeout(initialTimer);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      observer.disconnect();
    };
  }, [language, pathname, isAdminRoute, applyPageTranslation, restoreTrackedNodesToEnglish]);

  const value = useMemo<TranslationContextValue>(
    () => ({
      language,
      languageMeta,
      supportedLanguages: SUPPORTED_SITE_LANGUAGES,
      status,
      unavailableMessage,
      dismissedNotice,
      isRtlActive: !isAdminRoute && languageMeta.dir === 'rtl' && status === 'active',
      setLanguage,
      resetToEnglish,
      dismissUnavailableNotice,
    }),
    [
      language,
      languageMeta,
      status,
      unavailableMessage,
      dismissedNotice,
      isAdminRoute,
      setLanguage,
      resetToEnglish,
      dismissUnavailableNotice,
    ]
  );

  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>;
};

export function useTranslation(): TranslationContextValue {
  const ctx = useContext(TranslationContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within a TranslationProvider');
  }
  return ctx;
}

export function useOptionalTranslation(): TranslationContextValue | null {
  return useContext(TranslationContext) ?? null;
}
