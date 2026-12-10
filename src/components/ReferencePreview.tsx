import { useState } from 'react';
import { X } from 'lucide-react';

interface ReferencePreviewProps {
  visible: boolean;
  onClose: () => void;
}

const REFERENCE_IMAGE_URL = `${import.meta.env.BASE_URL}assets/aistudio/Weixin_Image_20261117010020_8_1093_12842485.png`;

export function ReferencePreview({ visible, onClose }: ReferencePreviewProps) {
  const [imgError, setImgError] = useState(false);

  if (!visible) return null;

  return (
    <aside
      aria-label="参考图对比窗口"
      className="pointer-events-auto fixed right-4 top-4 z-30 w-64 overflow-hidden rounded-xl border border-[#f4b68c]/28 bg-[#180a12]/95 shadow-2xl sm:w-80"
    >
      <div className="flex items-center justify-between border-b border-[#f4b68c]/15 px-3 py-2">
        <span className="text-xs font-medium text-[#f5dfd2]">原始参考图</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭参考图预览"
          className="inline-flex h-6 w-6 items-center justify-center rounded text-[#d8b4a4] transition-colors hover:bg-[#2f1624] hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ff9f43]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="aspect-video w-full bg-[#240e18]">
        {!imgError ? (
          <img
            src={REFERENCE_IMAGE_URL}
            alt="炽焰灵林3D场景原始参考图"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs text-[#d6b3a5]">
            参考图暂不可用
          </div>
        )}
      </div>
    </aside>
  );
}
