import React, { useMemo, useState } from 'react';
import {
  Archive,
  Briefcase,
  Check,
  ExternalLink,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useCampData } from '../../contexts/CampDataContext';
import {
  ApplicationStatus,
  JobApplication,
  JobVacancy,
  VacancyStatus,
} from '../../types/cms';

type SubTab = 'vacancies' | 'applications';

const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  received: 'Received',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  unsuccessful: 'Unsuccessful',
};

export const AdminCareersTab: React.FC = () => {
  const {
    jobVacancies,
    jobApplications,
    saveJobVacancy,
    deleteJobVacancy,
    updateJobApplicationStatus,
    deleteJobApplication,
    isOwner,
  } = useCampData();

  const [subTab, setSubTab] = useState<SubTab>('vacancies');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Vacancy Editor State
  const [editingVacancyId, setEditingVacancyId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [location, setLocation] = useState(
    "Amboseli National Park (Approximately 7 minutes' drive from Amboseli National Park Gate)"
  );
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [shortIntro, setShortIntro] = useState('');
  const [description, setDescription] = useState('');
  const [responsibilitiesText, setResponsibilitiesText] = useState('');
  const [requirementsText, setRequirementsText] = useState('');
  const [applicationDeadline, setApplicationDeadline] = useState('');
  const [privateCvInstructions, setPrivateCvInstructions] = useState('');
  const [sortOrder, setSortOrder] = useState<number>(jobVacancies.length + 1);
  const [savingVacancy, setSavingVacancy] = useState(false);
  const [confirmDeleteVacancyId, setConfirmDeleteVacancyId] = useState<string | null>(null);

  // Applications Management State
  const [appSearch, setAppSearch] = useState('');
  const [appVacancyFilter, setAppVacancyFilter] = useState('all');
  const [appStatusFilter, setAppStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [appStatusDraft, setAppStatusDraft] = useState<ApplicationStatus>('received');
  const [appNotesDraft, setAppNotesDraft] = useState('');
  const [savingApp, setSavingApp] = useState(false);
  const [confirmDeleteAppId, setConfirmDeleteAppId] = useState<string | null>(null);

  const sortedVacancies = useMemo(
    () => [...jobVacancies].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [jobVacancies]
  );

  const appCountByVacancy = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const app of jobApplications) {
      counts[app.vacancyId] = (counts[app.vacancyId] || 0) + 1;
    }
    return counts;
  }, [jobApplications]);

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return jobApplications.filter((app) => {
      if (appVacancyFilter !== 'all' && app.vacancyId !== appVacancyFilter) return false;
      if (appStatusFilter !== 'all' && app.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        app.fullName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.positionTitle.toLowerCase().includes(q) ||
        app.id.toLowerCase().includes(q)
      );
    });
  }, [jobApplications, appSearch, appVacancyFilter, appStatusFilter]);

  const selectedApp: JobApplication | undefined = useMemo(
    () =>
      filteredApplications.find((a) => a.id === selectedAppId) ||
      filteredApplications[0] ||
      undefined,
    [filteredApplications, selectedAppId]
  );

  React.useEffect(() => {
    if (selectedApp) {
      if (selectedApp.id !== selectedAppId) {
        setSelectedAppId(selectedApp.id);
      }
      setAppStatusDraft(selectedApp.status);
      setAppNotesDraft(selectedApp.adminNotes || '');
      setConfirmDeleteAppId(null);
    }
  }, [selectedApp, selectedAppId]);

  const resetVacancyForm = () => {
    setEditingVacancyId(null);
    setTitle('');
    setDepartment('');
    setLocation(
      "Amboseli National Park (Approximately 7 minutes' drive from Amboseli National Park Gate)"
    );
    setEmploymentType('Full-time');
    setShortIntro('');
    setDescription('');
    setResponsibilitiesText('');
    setRequirementsText('');
    setApplicationDeadline('');
    setPrivateCvInstructions('');
    setSortOrder(sortedVacancies.length + 1);
    setError(null);
  };

  const loadVacancyForEdit = (v: JobVacancy) => {
    setEditingVacancyId(v.id);
    setTitle(v.title);
    setDepartment(v.department);
    setLocation(v.location);
    setEmploymentType(v.employmentType);
    setShortIntro(v.shortIntro || '');
    setDescription(v.description || '');
    setResponsibilitiesText((v.responsibilities || []).join('\n'));
    setRequirementsText((v.requirements || []).join('\n'));
    setApplicationDeadline(v.applicationDeadline || '');
    setPrivateCvInstructions(v.privateCvInstructions || '');
    setSortOrder(v.sortOrder ?? 1);
    setError(null);
    setNotice(null);
  };

  const parseLineList = (raw: string): string[] =>
    raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  const handleSaveVacancy = async (targetStatus: VacancyStatus) => {
    setError(null);
    setNotice(null);

    if (title.trim().length < 2) {
      setError('Please enter a job title (at least 2 characters).');
      return;
    }
    if (department.trim().length < 2) {
      setError('Please enter the department (e.g., Housekeeping, Kitchen, Guiding).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please enter the full role description (at least 10 characters).');
      return;
    }

    setSavingVacancy(true);
    try {
      const savedId = await saveJobVacancy(
        {
          title: title.trim(),
          department: department.trim(),
          location: location.trim() || 'Amboseli National Park',
          employmentType: employmentType.trim() || 'Full-time',
          shortIntro: shortIntro.trim(),
          description: description.trim(),
          responsibilities: parseLineList(responsibilitiesText),
          requirements: parseLineList(requirementsText),
          applicationDeadline: applicationDeadline.trim(),
          privateCvInstructions: privateCvInstructions.trim(),
          status: targetStatus,
          sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 1,
        },
        editingVacancyId || undefined
      );
      setNotice(
        targetStatus === 'open'
          ? `Published "${title.trim()}" as Open on the Careers page.`
          : `Saved "${title.trim()}" with status "${targetStatus}".`
      );
      if (!editingVacancyId) {
        setEditingVacancyId(savedId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save job vacancy.');
    } finally {
      setSavingVacancy(false);
    }
  };

  const handleQuickVacancyStatus = async (v: JobVacancy, nextStatus: VacancyStatus) => {
    setError(null);
    setNotice(null);
    setSavingVacancy(true);
    try {
      await saveJobVacancy(
        {
          title: v.title,
          department: v.department,
          location: v.location,
          employmentType: v.employmentType,
          shortIntro: v.shortIntro,
          description: v.description,
          responsibilities: v.responsibilities || [],
          requirements: v.requirements || [],
          applicationDeadline: v.applicationDeadline,
          privateCvInstructions: v.privateCvInstructions || '',
          status: nextStatus,
          sortOrder: v.sortOrder ?? 1,
        },
        v.id
      );
      setNotice(`"${v.title}" status updated to "${nextStatus}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update vacancy status.');
    } finally {
      setSavingVacancy(false);
    }
  };

  const handleConfirmDeleteVacancy = async (v: JobVacancy) => {
    setError(null);
    setNotice(null);
    setSavingVacancy(true);
    try {
      await deleteJobVacancy(v.id);
      if (editingVacancyId === v.id) resetVacancyForm();
      setConfirmDeleteVacancyId(null);
      setNotice(`Deleted job vacancy "${v.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete job vacancy.');
    } finally {
      setSavingVacancy(false);
    }
  };

  const handleSaveApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setError(null);
    setNotice(null);
    setSavingApp(true);
    try {
      await updateJobApplicationStatus(selectedApp.id, appStatusDraft, appNotesDraft);
      setNotice(`Updated application for "${selectedApp.fullName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update application.');
    } finally {
      setSavingApp(false);
    }
  };

  const handleConfirmDeleteApp = async (id: string) => {
    setError(null);
    setNotice(null);
    setSavingApp(true);
    try {
      await deleteJobApplication(id);
      setConfirmDeleteAppId(null);
      setSelectedAppId(null);
      setNotice('Job application record deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete application.');
    } finally {
      setSavingApp(false);
    }
  };

  const receivedCount = jobApplications.filter((a) => a.status === 'received').length;
  const shortlistedCount = jobApplications.filter((a) => a.status === 'shortlisted').length;
  const openCount = jobVacancies.filter((v) => v.status === 'open').length;

  return (
    <div className="space-y-6">
      {/* Header & Sub-tab Switcher */}
      <div className="bg-white border border-[#1D201D]/12 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.2em] uppercase text-[#6C523B]">
            Careers &amp; Recruitment
          </p>
          <h2 className="font-serif text-2xl md:text-3xl text-[#1B3328] mt-1">
            Vacancies &amp; Confidential Job Applications
          </h2>
          <p className="text-xs text-[#1D201D]/70 mt-1 tabular-nums">
            {openCount} Open Vacancy(ies) · {jobApplications.length} Total Applications (
            {receivedCount} New, {shortlistedCount} Shortlisted)
          </p>
        </div>

        <div className="flex gap-1 bg-[#EFEAE0] p-1">
          <button
            type="button"
            onClick={() => setSubTab('vacancies')}
            className={`px-4 py-2 text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'vacancies'
                ? 'bg-[#1B3328] text-[#F6F3EC]'
                : 'text-[#1D201D]/75 hover:text-[#1B3328]'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Job Vacancies ({sortedVacancies.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('applications')}
            className={`px-4 py-2 text-xs uppercase tracking-wider cursor-pointer inline-flex items-center gap-1.5 ${
              subTab === 'applications'
                ? 'bg-[#1B3328] text-[#F6F3EC]'
                : 'text-[#1D201D]/75 hover:text-[#1B3328]'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Applications ({jobApplications.length})</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 text-xs font-medium text-red-900">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="p-3.5 bg-[#1B3328]/10 border border-[#1B3328]/25 text-xs font-medium text-[#1B3328]">
          {notice}
        </div>
      )}

      {subTab === 'vacancies' ? (
        <div className="space-y-8">
          {/* Vacancy List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-serif text-2xl text-[#1B3328]">
                Published &amp; Draft Vacancies
              </h3>
              {editingVacancyId && (
                <button
                  type="button"
                  onClick={resetVacancyForm}
                  className="text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:underline cursor-pointer"
                >
                  + Create New Vacancy Instead
                </button>
              )}
            </div>

            {sortedVacancies.length === 0 ? (
              <div className="bg-white border border-[#1D201D]/12 p-10 text-center">
                <p className="font-serif text-xl text-[#1B3328] mb-1">No job vacancies listed</p>
                <p className="text-xs text-[#1D201D]/65">
                  The public Careers section displays &ldquo;NO CURRENT VACANCIES&rdquo; until you
                  open a position below.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {sortedVacancies.map((v) => {
                  const appsCount = appCountByVacancy[v.id] || 0;
                  return (
                    <div
                      key={v.id}
                      className="bg-white border border-[#1D201D]/12 p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-[#6C523B]">
                              {v.department} · {v.employmentType}
                            </p>
                            <h4 className="font-serif text-xl text-[#1B3328] mt-0.5">{v.title}</h4>
                          </div>
                          <span
                            className={`text-[10px] uppercase tracking-wider px-2 py-0.5 shrink-0 ${
                              v.status === 'open'
                                ? 'bg-[#1B3328]/10 text-[#1B3328]'
                                : 'bg-[#1D201D]/10 text-[#1D201D]/70'
                            }`}
                          >
                            {v.status}
                          </span>
                        </div>

                        <p className="text-xs text-[#1D201D]/70 mt-2 line-clamp-2">
                          {v.shortIntro || v.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] text-[#6C523B] tabular-nums">
                          <span>Location: {v.location}</span>
                          {v.applicationDeadline && <span>Deadline: {v.applicationDeadline}</span>}
                          <button
                            type="button"
                            onClick={() => {
                              setAppVacancyFilter(v.id);
                              setSubTab('applications');
                            }}
                            className="text-[#1B3328] font-semibold underline cursor-pointer"
                          >
                            {appsCount} Application{appsCount === 1 ? '' : 's'}
                          </button>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#1D201D]/10 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          {v.status !== 'open' && (
                            <button
                              type="button"
                              disabled={savingVacancy}
                              onClick={() => void handleQuickVacancyStatus(v, 'open')}
                              className="inline-flex items-center gap-1 text-xs text-[#1B3328] font-medium hover:underline cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Open / Publish</span>
                            </button>
                          )}
                          {v.status === 'open' && (
                            <button
                              type="button"
                              disabled={savingVacancy}
                              onClick={() => void handleQuickVacancyStatus(v, 'closed')}
                              className="inline-flex items-center gap-1 text-xs text-amber-800 hover:underline cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Close Role</span>
                            </button>
                          )}
                          {v.status !== 'archived' && (
                            <button
                              type="button"
                              disabled={savingVacancy}
                              onClick={() => void handleQuickVacancyStatus(v, 'archived')}
                              className="inline-flex items-center gap-1 text-xs text-[#6C523B] hover:text-[#1B3328] cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>Archive</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => loadVacancyForEdit(v)}
                            className="text-xs text-[#1B3328] font-semibold hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>

                        {confirmDeleteVacancyId === v.id ? (
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              disabled={savingVacancy}
                              onClick={() => void handleConfirmDeleteVacancy(v)}
                              className="text-red-700 font-semibold hover:underline cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteVacancyId(null)}
                              className="text-[#6C523B] hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={savingVacancy}
                            onClick={() => setConfirmDeleteVacancyId(v.id)}
                            aria-label={`Delete ${v.title}`}
                            className="text-red-700 hover:text-red-900 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Vacancy Form */}
          <div className="bg-white border border-[#1D201D]/12 p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1D201D]/10">
              <h3 className="font-serif text-2xl text-[#1B3328] flex items-center gap-2">
                <Plus className="w-5 h-5" />
                <span>{editingVacancyId ? `Edit Vacancy: ${title}` : 'Create Job Vacancy'}</span>
              </h3>
              {editingVacancyId && (
                <button
                  type="button"
                  onClick={resetVacancyForm}
                  className="text-xs tracking-[0.14em] uppercase text-[#6C523B] hover:underline cursor-pointer"
                >
                  Start New Vacancy
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Job Title *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Camp Safari Guide"
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Department *
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Guiding & Conservation"
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Employment Type *
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  placeholder="Full-time / Seasonal / Contract"
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Location *
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Application Deadline (Optional)
                </label>
                <input
                  type="date"
                  value={applicationDeadline}
                  onChange={(e) => setApplicationDeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Display Order
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Short Overview Line
              </label>
              <input
                type="text"
                maxLength={500}
                value={shortIntro}
                onChange={(e) => setShortIntro(e.target.value)}
                placeholder="Brief one-sentence overview shown on the homepage & vacancy summary"
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Full Role Description *
              </label>
              <textarea
                rows={4}
                maxLength={5000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Full description of the position at Amboseli Manjaro..."
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Key Responsibilities (one per line)
                </label>
                <textarea
                  rows={4}
                  value={responsibilitiesText}
                  onChange={(e) => setResponsibilitiesText(e.target.value)}
                  placeholder="Lead early morning and afternoon game drives&#10;Share local wildlife knowledge with guests"
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                  Qualifications &amp; Requirements (one per line)
                </label>
                <textarea
                  rows={4}
                  value={requirementsText}
                  onChange={(e) => setRequirementsText(e.target.value)}
                  placeholder="KPSGA Bronze or Silver certification&#10;Valid Kenyan PSV/driver's license"
                  className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                Optional CV Link Instructions Shown to Applicants
              </label>
              <input
                type="text"
                maxLength={500}
                value={privateCvInstructions}
                onChange={(e) => setPrivateCvInstructions(e.target.value)}
                placeholder="e.g., Share a Google Drive or Dropbox HTTPS link to your PDF CV with viewing access enabled."
                className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-[#1D201D]/10">
              <button
                type="button"
                disabled={savingVacancy}
                onClick={() => void handleSaveVacancy('draft')}
                className="px-5 py-2.5 border border-[#1B3328] text-[#1B3328] text-xs tracking-[0.14em] uppercase hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={savingVacancy}
                onClick={() => void handleSaveVacancy('closed')}
                className="px-5 py-2.5 border border-[#1D201D]/25 text-xs tracking-[0.14em] uppercase hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
              >
                Save as Closed
              </button>
              <button
                type="button"
                disabled={savingVacancy}
                onClick={() => void handleSaveVacancy('open')}
                className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
              >
                {savingVacancy ? 'Saving...' : 'Publish & Open Role'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Job Applications Inbox */
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="relative md:col-span-5">
              <Search className="w-4 h-4 text-[#1D201D]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search applicant name, email, or role..."
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#1D201D]/15 text-sm"
              />
            </div>

            <select
              value={appVacancyFilter}
              onChange={(e) => setAppVacancyFilter(e.target.value)}
              aria-label="Filter applications by position"
              className="md:col-span-4 px-3.5 py-2.5 bg-white border border-[#1D201D]/15 text-sm"
            >
              <option value="all">All Positions ({jobApplications.length})</option>
              {sortedVacancies.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} ({appCountByVacancy[v.id] || 0})
                </option>
              ))}
            </select>

            <select
              value={appStatusFilter}
              onChange={(e) =>
                setAppStatusFilter(e.target.value as 'all' | ApplicationStatus)
              }
              aria-label="Filter applications by status"
              className="md:col-span-3 px-3.5 py-2.5 bg-white border border-[#1D201D]/15 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="received">Received</option>
              <option value="under_review">Under Review</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="unsuccessful">Unsuccessful</option>
            </select>
          </div>

          {filteredApplications.length === 0 ? (
            <div className="bg-white border border-[#1D201D]/12 p-12 text-center">
              <p className="font-serif text-2xl text-[#1B3328] mb-2">No applications found</p>
              <p className="text-sm text-[#1D201D]/65">
                Applications submitted through the public Careers portal appear here securely for
                authorized management staff only.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 bg-white border border-[#1D201D]/12 divide-y divide-[#1D201D]/10 max-h-[680px] overflow-y-auto">
                {filteredApplications.map((app) => {
                  const active = selectedApp?.id === app.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => setSelectedAppId(app.id)}
                      className={`w-full text-left p-4 transition-colors cursor-pointer ${
                        active ? 'bg-[#EFEAE0]' : 'hover:bg-[#F6F3EC]/70'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2 mb-1">
                        <span className="font-medium text-sm text-[#1B3328] truncate">
                          {app.fullName}
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#6C523B] shrink-0">
                          {APPLICATION_STATUS_LABELS[app.status]}
                        </span>
                      </div>
                      <p className="text-xs text-[#6C523B]">{app.positionTitle}</p>
                      <p className="text-xs text-[#1D201D]/60 mt-1 truncate">{app.email}</p>
                    </button>
                  );
                })}
              </div>

              {selectedApp && (
                <form
                  onSubmit={handleSaveApplication}
                  className="lg:col-span-7 bg-white border border-[#1D201D]/12 p-6 space-y-5"
                >
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1D201D]/10">
                    <div>
                      <p className="font-mono text-xs text-[#6C523B] mb-1">
                        {selectedApp.positionTitle} · {selectedApp.id}
                      </p>
                      <h3 className="font-serif text-2xl text-[#1B3328]">
                        {selectedApp.fullName}
                      </h3>
                    </div>

                    {isOwner && (
                      <div>
                        {confirmDeleteAppId === selectedApp.id ? (
                          <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 text-[11px]">
                            <button
                              type="button"
                              disabled={savingApp}
                              onClick={() => void handleConfirmDeleteApp(selectedApp.id)}
                              className="text-red-700 font-semibold hover:underline cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAppId(null)}
                              className="text-[#6C523B] hover:underline cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAppId(selectedApp.id)}
                            aria-label="Delete application"
                            className="p-2 text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="flex items-center gap-2 text-[#1D201D]/80">
                      <Mail className="w-4 h-4 text-[#6C523B] shrink-0" />
                      <a href={`mailto:${selectedApp.email}`} className="underline truncate">
                        {selectedApp.email}
                      </a>
                    </div>
                    <div className="flex items-center gap-2 text-[#1D201D]/80">
                      <Phone className="w-4 h-4 text-[#6C523B] shrink-0" />
                      <span>{selectedApp.telephone}</span>
                    </div>
                  </div>

                  <div className="bg-[#F6F3EC] border border-[#1D201D]/10 p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wider text-[#6C523B]">
                      CV / Resume Link
                    </p>
                    <a
                      href={selectedApp.resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-mono text-[#1B3328] underline break-all"
                    >
                      <span>{selectedApp.resumeUrl}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>

                  {selectedApp.coverMessage && (
                    <div>
                      <p className="text-xs uppercase tracking-wider text-[#6C523B] mb-1.5">
                        Applicant Cover Message / Experience Summary
                      </p>
                      <p className="text-sm text-[#1D201D]/85 bg-[#F6F3EC] p-4 leading-relaxed whitespace-pre-line">
                        {selectedApp.coverMessage}
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                      Application Status
                    </label>
                    <select
                      value={appStatusDraft}
                      onChange={(e) => setAppStatusDraft(e.target.value as ApplicationStatus)}
                      className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    >
                      <option value="received">Received</option>
                      <option value="under_review">Under Review</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="unsuccessful">Unsuccessful</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs uppercase tracking-wider text-[#6C523B] mb-2">
                      Private Recruitment Notes
                    </label>
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={appNotesDraft}
                      onChange={(e) => setAppNotesDraft(e.target.value)}
                      placeholder="Interview availability, background check notes, or feedback..."
                      className="w-full px-3.5 py-2.5 bg-[#F6F3EC] border border-[#1D201D]/15 text-sm"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingApp}
                      className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
                    >
                      {savingApp ? 'Saving...' : 'Update Application'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
