import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Crop as CropIcon, Star, Trash2 } from 'lucide-react';
import {
  removePhotoAt,
  reorderPhotoList,
  replacePhotoAt,
  setPrimaryPhoto,
} from '../lib/imageUpload';
import { CampMediaFolder, UploadedMediaMetadata } from '../types/cms';
import { PhotoEditorModal } from './PhotoEditorModal';
import { SafeImage } from './SafeImage';

interface MultiPhotoListEditorProps {
  title: string;
  imageUrls: string[];
  folder: CampMediaFolder;
  canEdit?: boolean;
  coverLabel?: string;
  emptyMessage?: string;
  onChange: (nextUrls: string[]) => void;
}

export const MultiPhotoListEditor: React.FC<MultiPhotoListEditorProps> = ({
  title,
  imageUrls,
  folder,
  canEdit = true,
  coverLabel = 'Cover',
  emptyMessage = 'No photographs added to this gallery yet.',
  onChange,
}) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const editingUrl =
    editingIndex !== null && imageUrls[editingIndex] ? imageUrls[editingIndex] : null;

  const handleCropComplete = (meta: UploadedMediaMetadata) => {
    if (editingIndex === null) return;
    onChange(replacePhotoAt(imageUrls, editingIndex, meta.url));
    setEditingIndex(null);
  };

  if (imageUrls.length === 0) {
    return (
      <div className="p-4 border border-dashed border-[#1D201D]/15 bg-[#F6F3EC]/50 text-xs text-[#6C523B] text-center">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-[#6C523B]">
        <span>
          {title} ({imageUrls.length})
        </span>
        <span>Index #1 serves as primary cover photograph</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {imageUrls.map((photoUrl, idx) => (
          <div
            key={`${photoUrl}-${idx}`}
            className={`border p-1.5 space-y-1.5 ${
              idx === 0
                ? 'border-[#1B3328] bg-[#EFEAE0]/70'
                : 'border-[#1D201D]/15 bg-[#F6F3EC]'
            }`}
          >
            <div className="aspect-[4/3] bg-[#E8E1D3] overflow-hidden relative">
              <SafeImage
                src={photoUrl}
                alt={`${title} #${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {idx === 0 && (
                <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#1B3328] text-[#C5A267] text-[9px] uppercase tracking-wider font-medium">
                  {coverLabel}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-1 text-[10px] text-[#6C523B]">
              <span className="font-mono tabular-nums">
                {idx === 0 ? coverLabel : `#${idx + 1}`}
              </span>

              {canEdit && (
                <div className="flex items-center gap-0.5">
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange(setPrimaryPhoto(imageUrls, idx))}
                      title="Set as cover photograph"
                      className="p-1 text-[#6C523B] hover:text-[#1B3328] hover:bg-white cursor-pointer"
                    >
                      <Star className="w-3 h-3" />
                    </button>
                  )}
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange(reorderPhotoList(imageUrls, idx, -1))}
                      title="Move earlier"
                      className="p-1 hover:bg-white cursor-pointer"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                  )}
                  {idx < imageUrls.length - 1 && (
                    <button
                      type="button"
                      onClick={() => onChange(reorderPhotoList(imageUrls, idx, 1))}
                      title="Move later"
                      className="p-1 hover:bg-white cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingIndex(idx)}
                    title="Enhance / Crop & replace this photograph"
                    className="p-1 text-[#1B3328] hover:bg-white cursor-pointer"
                  >
                    <CropIcon className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(removePhotoAt(imageUrls, idx))}
                    title="Remove photograph"
                    className="p-1 text-red-700 hover:bg-white cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {editingUrl && (
        <PhotoEditorModal
          isOpen
          sourceUrl={editingUrl}
          originalFileName={editingUrl.split('/').pop()?.split('?')[0] || 'camp_photo.jpg'}
          folder={folder}
          mode="edit-existing"
          onCancel={() => setEditingIndex(null)}
          onCroppedReady={handleCropComplete}
        />
      )}
    </div>
  );
};
