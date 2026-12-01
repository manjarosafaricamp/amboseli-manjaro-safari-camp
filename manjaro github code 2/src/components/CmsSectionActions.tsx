import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Eye, RotateCcw, Save } from 'lucide-react';
import { useCampData } from '../contexts/CampDataContext';
import { SiteContentSectionKey } from '../types/cms';

interface CmsSectionActionsProps {
  sectionKeys: SiteContentSectionKey[];
  previewPath?: string;
  saving: boolean;
  disabled?: boolean;
  publishLabel?: string;
  onSaveDraft: () => Promise<boolean | void>;
  onPublishLive: () => Promise<boolean | void>;
  onAfterDiscard?: () => void;
}

export const CmsSectionActions: React.FC<CmsSectionActionsProps> = ({
  sectionKeys,
  previewPath = '/',
  saving,
  disabled = false,
  publishLabel = 'Publish Live',
  onSaveDraft,
  onPublishLive,
  onAfterDiscard,
}) => {
  const { draftSections, discardSiteDraft, setPreviewMode } = useCampData();
  const navigate = useNavigate();

  const hasPendingDraft = sectionKeys.some((key) => Boolean(draftSections[key]));

  const handlePreview = async () => {
    const saved = await onSaveDraft();
    if (saved === false) return;
    setPreviewMode(true);
    navigate(previewPath);
  };

  const handleDiscard = async () => {
    for (const key of sectionKeys) {
      if (draftSections[key]) {
        await discardSiteDraft(key);
      }
    }
    onAfterDiscard?.();
  };

  return (
    <div className="pt-5 border-t border-[#1D201D]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 text-xs">
        <span
          className={`px-2.5 py-1 border tracking-[0.1em] uppercase font-medium ${
            hasPendingDraft
              ? 'bg-[#C5A267]/15 border-[#C5A267] text-[#6C523B]'
              : 'bg-[#1B3328]/5 border-[#1B3328]/20 text-[#1B3328]'
          }`}
        >
          {hasPendingDraft ? 'Saved Draft Pending Publish' : 'Published Live'}
        </span>
        {hasPendingDraft && (
          <button
            type="button"
            disabled={saving || disabled}
            onClick={() => void handleDiscard()}
            className="inline-flex items-center gap-1 text-xs text-[#6C523B] hover:text-red-700 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Discard Draft</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={saving || disabled}
          onClick={() => void onSaveDraft()}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 border border-[#1B3328]/35 text-[#1B3328] text-xs tracking-[0.14em] uppercase hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Draft</span>
        </button>

        <button
          type="button"
          disabled={saving || disabled}
          onClick={() => void handlePreview()}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 border border-[#6C523B]/40 text-[#6C523B] text-xs tracking-[0.14em] uppercase hover:bg-[#EFEAE0] disabled:opacity-50 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Preview Changes</span>
        </button>

        <button
          type="button"
          disabled={saving || disabled}
          onClick={() => void onPublishLive()}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 bg-[#1B3328] text-[#F6F3EC] text-xs tracking-[0.16em] uppercase hover:bg-[#11211A] disabled:opacity-50 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : publishLabel}</span>
        </button>
      </div>
    </div>
  );
};
