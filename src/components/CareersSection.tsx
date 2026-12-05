import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { JobVacancy } from '../types/cms';
import { FloatingReveal, FloatingWords, LUXURY_EASE, SCROLL_VIEWPORT } from './FloatingText';

interface CareersSectionProps {
  mode?: 'compact' | 'full';
}

export function isVacancyAcceptingApplications(vacancy: JobVacancy, todayIso: string): boolean {
  if (!vacancy.published || vacancy.status !== 'open') return false;
  if (vacancy.applicationDeadline && vacancy.applicationDeadline < todayIso) return false;
  return true;
}

export const CareersSection: React.FC<CareersSectionProps> = ({
  mode = 'compact',
}) => {
  const {
    contact,
    jobVacancies,
    jobVacanciesLoaded,
    jobVacanciesError,
    retryJobVacancies,
    submitJobApplication,
  } = useCampData();
  const prefersReducedMotion = useReducedMotion();
  const todayIso = new Date().toISOString().slice(0, 10);

  const openVacancies = useMemo(
    () => jobVacancies.filter((v) => isVacancyAcceptingApplications(v, todayIso)),
    [jobVacancies, todayIso]
  );

  const closedVacancies = useMemo(
    () =>
      jobVacancies.filter(
        (v) => v.published && !isVacancyAcceptingApplications(v, todayIso)
      ),
    [jobVacancies, todayIso]
  );

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [applyingVacancy, setApplyingVacancy] = useState<JobVacancy | null>(null);

  // Application form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [coverMessage, setCoverMessage] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receivedConfirmation, setReceivedConfirmation] = useState(false);

  const openApplicationFor = (vacancy: JobVacancy) => {
    if (!isVacancyAcceptingApplications(vacancy, todayIso)) return;
    setApplyingVacancy(vacancy);
    setErrorMsg(null);
    setReceivedConfirmation(false);
  };

  const handleApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingVacancy) return;
    setErrorMsg(null);
    setSubmitting(true);

    try {
      await submitJobApplication({
        vacancyId: applyingVacancy.id,
        fullName,
        email,
        telephone,
        coverMessage,
        resumeUrl,
      });
      setReceivedConfirmation(true);
      setFullName('');
      setEmail('');
      setTelephone('');
      setCoverMessage('');
      setResumeUrl('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit your application right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const vacanciesToDisplay =
    mode === 'compact' ? openVacancies.slice(0, 3) : openVacancies;

  return (
    <section
      id="careers"
      className="py-24 md:py-32 bg-[#F6F3EC] border-t border-[#1D201D]/10"
    >
      <div className="max-w-[1440px] mx-auto px-6 md:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <FloatingReveal immediate={mode === 'full'} delay={0}>
              <p className="text-xs font-medium tracking-[0.24em] uppercase text-[#6C523B] mb-3">
                AMBOSELI MANJARO · WORK WITH US
              </p>
            </FloatingReveal>
            {mode === 'full' ? (
              <FloatingWords
                as="h1"
                immediate
                delay={0.07}
                text="CAREERS AT AMBOSELI MANJARO"
                className="font-serif font-normal text-4xl md:text-6xl text-[#1B3328] leading-[1.06] tracking-[0.02em] text-balance mb-4"
              />
            ) : (
              <FloatingWords
                as="h2"
                delay={0.07}
                text="CAREERS AT AMBOSELI MANJARO"
                className="font-serif font-normal text-3xl md:text-5xl text-[#1B3328] leading-[1.08] tracking-[0.02em] text-balance mb-4"
              />
            )}
            {mode === 'full' && <div className="w-12 h-px bg-[#C5A267]/65 mb-4" aria-hidden="true" />}
            <FloatingReveal immediate={mode === 'full'} delay={0.16}>
              <p className="text-base md:text-lg text-[#1D201D]/80 leading-[1.65]">
                Explore opportunities to work with our team in Amboseli.
                {contact.officialEmail && (
                  <>
                    {' '}
                    Recruitment enquiries:{' '}
                    <a
                      href={`mailto:${contact.officialEmail}`}
                      className="text-[#1B3328] underline underline-offset-4 hover:text-[#6C523B]"
                    >
                      {contact.officialEmail}
                    </a>
                    .
                  </>
                )}
              </p>
            </FloatingReveal>
          </div>

          {mode === 'compact' && (
            <FloatingReveal delay={0.14}>
              <Link
                to="/careers"
                className="inline-flex items-center gap-2.5 text-xs tracking-[0.18em] uppercase text-[#1B3328] font-medium hover:text-[#6C523B] transition-colors whitespace-nowrap shrink-0 group"
              >
                <span>Careers Page</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </FloatingReveal>
          )}
        </div>

        {/* Loading / Error / Empty / Published Open Vacancies */}
        {!jobVacanciesLoaded ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-white border border-[#1D201D]/12 p-10 md:p-14 text-center max-w-2xl mx-auto shadow-[0_12px_32px_-20px_rgba(17,33,26,0.16)]"
          >
            <Loader2
              className="w-7 h-7 text-[#6C523B] mx-auto mb-4 animate-spin"
              aria-hidden="true"
            />
            <h3 className="font-serif text-2xl md:text-3xl tracking-[0.04em] uppercase text-[#1B3328] mb-3">
              LOADING CURRENT VACANCIES
            </h3>
            <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed">
              Retrieving open roles at Amboseli Manjaro...
            </p>
          </div>
        ) : jobVacanciesError ? (
          <div
            role="alert"
            className="rounded-2xl bg-white border border-red-200 p-10 md:p-14 text-center max-w-2xl mx-auto space-y-4 shadow-[0_12px_32px_-20px_rgba(17,33,26,0.16)]"
          >
            <AlertCircle className="w-7 h-7 text-red-700 mx-auto" aria-hidden="true" />
            <h3 className="font-serif text-2xl md:text-3xl tracking-[0.04em] uppercase text-[#1B3328]">
              UNABLE TO LOAD VACANCIES
            </h3>
            <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed">
              {jobVacanciesError}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={retryJobVacancies}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Try Again</span>
              </button>
              <Link
                to="/contact"
                className="px-6 py-3 rounded-lg border border-[#1D201D]/25 text-xs tracking-[0.16em] uppercase text-[#1B3328] hover:border-[#1B3328] transition-colors"
              >
                Contact Our Team
              </Link>
            </div>
          </div>
        ) : openVacancies.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#1D201D]/12 p-10 md:p-14 text-center max-w-2xl mx-auto shadow-[0_12px_32px_-20px_rgba(17,33,26,0.16)]">
            <Briefcase className="w-7 h-7 text-[#6C523B] mx-auto mb-4" aria-hidden="true" />
            <h3 className="font-serif text-2xl md:text-3xl tracking-[0.04em] uppercase text-[#1B3328] mb-3">
              NO CURRENT VACANCIES
            </h3>
            <p className="text-sm md:text-base text-[#1D201D]/75 leading-relaxed">
              Please check again for future opportunities
              {contact.officialEmail ? (
                <>
                  , or email{' '}
                  <a
                    href={`mailto:${contact.officialEmail}`}
                    className="text-[#1B3328] font-medium underline underline-offset-4 hover:text-[#6C523B]"
                  >
                    {contact.officialEmail}
                  </a>
                </>
              ) : (
                ''
              )}
              .
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {vacanciesToDisplay.map((vacancy, idx) => {
              const expanded = expandedId === vacancy.id || mode === 'full';
              return (
                <motion.article
                  key={vacancy.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.62,
                    delay: Math.min(idx * 0.06, 0.2),
                    ease: LUXURY_EASE,
                  }}
                  className="rounded-2xl bg-white border border-[#1D201D]/12 p-7 md:p-9 shadow-[0_10px_28px_-18px_rgba(17,33,26,0.18)]"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-2.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.14em] text-[#6C523B]">
                        <span>{vacancy.department}</span>
                        <span aria-hidden="true">·</span>
                        <span>{vacancy.employmentType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#1B3328] font-semibold">Open</span>
                      </div>

                      <h3 className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                        {vacancy.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-5 text-xs text-[#1D201D]/70 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
                          <span>{vacancy.location}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#6C523B]" aria-hidden="true" />
                          <span>
                            Application Deadline:{' '}
                            {vacancy.applicationDeadline || 'Open until filled'}
                          </span>
                        </span>
                      </div>

                      {vacancy.shortIntro && (
                        <p className="text-sm md:text-base text-[#1D201D]/80 leading-relaxed pt-1">
                          {vacancy.shortIntro}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {mode === 'compact' && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId((prev) => (prev === vacancy.id ? null : vacancy.id))
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-3 rounded-lg border border-[#1D201D]/20 text-xs uppercase tracking-[0.14em] text-[#1D201D]/80 hover:border-[#1B3328] cursor-pointer"
                        >
                          <span>{expanded ? 'Hide Details' : 'Role Details'}</span>
                          {expanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openApplicationFor(vacancy)}
                        className="px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors cursor-pointer"
                      >
                        APPLY FOR THIS JOB
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-7 pt-7 border-t border-[#1D201D]/10 grid grid-cols-1 lg:grid-cols-12 gap-8">
                      <div className="lg:col-span-6 space-y-3">
                        <h4 className="text-xs uppercase tracking-[0.16em] text-[#6C523B] font-semibold">
                          Job Description
                        </h4>
                        <p className="text-sm text-[#1D201D]/80 leading-[1.72] whitespace-pre-line">
                          {vacancy.description}
                        </p>
                      </div>

                      {vacancy.responsibilities.length > 0 && (
                        <div className="lg:col-span-3 space-y-3">
                          <h4 className="text-xs uppercase tracking-[0.16em] text-[#6C523B] font-semibold">
                            Responsibilities
                          </h4>
                          <ul className="space-y-2 text-sm text-[#1D201D]/80 list-disc pl-4">
                            {vacancy.responsibilities.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {vacancy.requirements.length > 0 && (
                        <div className="lg:col-span-3 space-y-3">
                          <h4 className="text-xs uppercase tracking-[0.16em] text-[#6C523B] font-semibold">
                            Qualifications &amp; Requirements
                          </h4>
                          <ul className="space-y-2 text-sm text-[#1D201D]/80 list-disc pl-4">
                            {vacancy.requirements.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </motion.article>
              );
            })}
          </div>
        )}

        {/* Closed / Past Deadline Published Roles (Application Explicitly Blocked) */}
        {mode === 'full' && closedVacancies.length > 0 && (
          <div className="mt-14 pt-10 border-t border-[#1D201D]/12 space-y-4">
            <h3 className="text-xs uppercase tracking-[0.18em] text-[#6C523B]">
              Recently Closed Positions
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {closedVacancies.map((vacancy) => (
                <div
                  key={vacancy.id}
                  className="rounded-xl bg-[#FAF8F3] border border-[#1D201D]/10 p-6 flex items-center justify-between gap-4 opacity-80"
                >
                  <div>
                    <p className="font-serif text-xl text-[#1B3328]">{vacancy.title}</p>
                    <p className="text-xs text-[#1D201D]/65 mt-1">
                      {vacancy.department} · {vacancy.location}
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg border border-[#1D201D]/20 text-[11px] uppercase tracking-wider text-[#6C523B] shrink-0">
                    Closed
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Job Application Modal */}
      {applyingVacancy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="job-application-title"
          className="fixed inset-0 z-50 bg-[#11211A]/80 backdrop-blur-xs flex items-center justify-center p-4 md:p-6"
        >
          <div className="rounded-2xl bg-[#FAF8F3] text-[#1D201D] w-full max-w-2xl max-h-[92vh] overflow-y-auto border border-[#C5A267]/30 shadow-2xl p-6 md:p-10">
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#1D201D]/10 mb-6">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#6C523B] mb-1">
                  CAREERS AT AMBOSELI MANJARO
                </p>
                <h3 id="job-application-title" className="font-serif text-2xl md:text-3xl text-[#1B3328]">
                  Apply: {applyingVacancy.title}
                </h3>
                <p className="text-xs text-[#1D201D]/65 mt-1">
                  {applyingVacancy.department} · {applyingVacancy.location} ·{' '}
                  {applyingVacancy.employmentType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingVacancy(null)}
                aria-label="Close application form"
                className="p-2 rounded-lg text-[#1D201D]/65 hover:text-[#1B3328] hover:bg-[#1D201D]/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {receivedConfirmation ? (
              <div className="py-8 text-center space-y-4">
                <h4 className="font-serif text-2xl text-[#1B3328] tracking-[0.04em] uppercase">
                  YOUR APPLICATION HAS BEEN RECEIVED.
                </h4>
                <p className="text-base text-[#1D201D]/80 max-w-md mx-auto">
                  Thank you for your interest in joining Amboseli Manjaro.
                  {contact.officialEmail && (
                    <span className="block text-xs text-[#6C523B] mt-3">
                      Recruitment enquiries:{' '}
                      <a
                        href={`mailto:${contact.officialEmail}`}
                        className="text-[#1B3328] underline underline-offset-4"
                      >
                        {contact.officialEmail}
                      </a>
                    </span>
                  )}
                </p>
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => setApplyingVacancy(null)}
                    className="px-7 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs uppercase tracking-[0.16em] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplicationSubmit} className="space-y-5">
                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900"
                  >
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label className="block text-xs uppercase tracking-[0.14em] text-[#6C523B] mb-1.5">
                    Position Applied For
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={applyingVacancy.title}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#EFEAE0] border border-[#1D201D]/15 text-sm text-[#1B3328] font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="app-full-name"
                      className="block text-xs uppercase tracking-[0.14em] text-[#6C523B] mb-1.5"
                    >
                      Full Name *
                    </label>
                    <input
                      id="app-full-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="app-telephone"
                      className="block text-xs uppercase tracking-[0.14em] text-[#6C523B] mb-1.5"
                    >
                      Telephone *
                    </label>
                    <input
                      id="app-telephone"
                      type="tel"
                      required
                      minLength={5}
                      maxLength={40}
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      placeholder="+254..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="app-email"
                    className="block text-xs uppercase tracking-[0.14em] text-[#6C523B] mb-1.5"
                  >
                    Email Address *
                  </label>
                  <input
                    id="app-email"
                    type="email"
                    required
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="app-resume-url"
                    className="block text-xs uppercase tracking-[0.14em] text-[#6C523B] mb-1.5"
                  >
                    CV / Resume Link (HTTPS PDF or Document URL) *
                  </label>
                  <input
                    id="app-resume-url"
                    type="url"
                    required
                    maxLength={2048}
                    value={resumeUrl}
                    onChange={(e) => setResumeUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                  />
                  <p className="text-[11px] text-[#1D201D]/65 mt-1.5 leading-relaxed">
                    {applyingVacancy.privateCvInstructions ||
                      'Paste a private view-only HTTPS link to your PDF/DOC CV (such as Google Drive, Dropbox, or OneDrive) so only authorized Amboseli Manjaro hiring administrators can review it.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="app-cover-message"
                    className="block text-xs uppercase tracking-[0.14em] text-[#6C523B] mb-1.5"
                  >
                    Short Message
                  </label>
                  <textarea
                    id="app-cover-message"
                    rows={4}
                    maxLength={2500}
                    value={coverMessage}
                    onChange={(e) => setCoverMessage(e.target.value)}
                    placeholder="Briefly share your relevant experience, availability, and interest in working at Amboseli Manjaro..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#1D201D]/15 text-sm focus:outline-none focus:border-[#1B3328]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <p className="text-[11px] text-[#1D201D]/60">
                    Your details are reviewed confidentially by camp management only
                    {contact.officialEmail ? (
                      <>
                        {' '}
                        (
                        <a
                          href={`mailto:${contact.officialEmail}`}
                          className="underline text-[#1B3328]"
                        >
                          {contact.officialEmail}
                        </a>
                        )
                      </>
                    ) : (
                      ''
                    )}
                    .
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-7 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
