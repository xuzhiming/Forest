import {
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ATMOSPHERE_PRESETS,
  AtmospherePresetId,
  CAMERA_PRESETS,
  CameraPresetId,
} from '../scene/sceneConfig';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeCamera: CameraPresetId | null;
  onSelectCamera: (id: CameraPresetId) => void;
  activeAtmosphere: AtmospherePresetId;
  onSelectAtmosphere: (id: AtmospherePresetId) => void;
  orbEnergy: number;
  onChangeOrbEnergy: (val: number) => void;
  isPaused: boolean;
  onTogglePaused: () => void;
  showReference: boolean;
  onToggleReference: () => void;
  onResetView: () => void;
}

export function ControlDock({
  collapsed,
  onToggleCollapse,
  activeCamera,
  onSelectCamera,
  activeAtmosphere,
  onSelectAtmosphere,
  orbEnergy,
  onChangeOrbEnergy,
  isPaused,
  onTogglePaused,
  showReference,
  onToggleReference,
  onResetView,
}: ControlDockProps) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-4 sm:pb-5"
      aria-label="场景控制栏"
    >
      {/* Attached collapse/expand handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? '展开控制栏' : '收起控制栏'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#f4b68c]/25 bg-[#1a0b13]/90 px-3.5 py-1.5 text-xs font-medium text-[#f6dfd1] transition-colors hover:bg-[#2a121f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff9f43] whitespace-nowrap shrink-0 cursor-pointer"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5 text-[#ffab4a]" aria-hidden="true" />
            <span>展开控制</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5 text-[#ffab4a]" aria-hidden="true" />
            <span>收起控制</span>
          </>
        )}
      </button>

      {/* Unified sleek bottom dock (zero backdrop-filter over WebGL for software-GL speed) */}
      <div
        className={`pointer-events-auto w-full max-w-[960px] rounded-xl border border-[#f4b68c]/22 bg-[#160910]/88 px-3 py-2 shadow-2xl transition-transform duration-300 ease-out ${
          collapsed ? 'translate-y-[130%] pointer-events-none' : 'translate-y-0'
        }`}
        aria-hidden={collapsed}
      >
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 lg:flex-nowrap lg:justify-between">
          {/* Camera Viewpoint Presets */}
          <div className="flex flex-wrap items-center justify-center gap-1 lg:flex-nowrap" role="group" aria-label="视角预设">
            <span className="mr-0.5 hidden text-[11px] text-[#d6b3a5] xl:inline whitespace-nowrap shrink-0">
              视角
            </span>
            {CAMERA_PRESETS.map((preset) => {
              const isActive = activeCamera === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectCamera(preset.id)}
                  aria-pressed={isActive}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ff9f43] ${
                    isActive
                      ? 'bg-[#e6682c] text-[#14070d]'
                      : 'bg-[#2a131f]/80 text-[#f3ded3] hover:bg-[#3b1b2b]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="hidden h-4 w-px bg-[#f4b68c]/18 lg:block shrink-0" aria-hidden="true" />

          {/* Atmosphere Presets */}
          <div className="flex items-center gap-1" role="group" aria-label="光影氛围">
            <span className="mr-0.5 hidden text-[11px] text-[#d6b3a5] xl:inline whitespace-nowrap shrink-0">
              氛围
            </span>
            {ATMOSPHERE_PRESETS.map((atmo) => {
              const isActive = activeAtmosphere === atmo.id;
              return (
                <button
                  key={atmo.id}
                  type="button"
                  onClick={() => onSelectAtmosphere(atmo.id)}
                  aria-pressed={isActive}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ff9f43] ${
                    isActive
                      ? 'bg-[#f5a742] text-[#1a0a10]'
                      : 'bg-[#2a131f]/80 text-[#f3ded3] hover:bg-[#3b1b2b]'
                  }`}
                >
                  {atmo.label}
                </button>
              );
            })}
          </div>

          <div className="hidden h-4 w-px bg-[#f4b68c]/18 lg:block shrink-0" aria-hidden="true" />

          {/* Orb Intensity Slider + Utility Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <label className="hidden items-center gap-1.5 text-[11px] text-[#e8cfc2] md:flex whitespace-nowrap shrink-0">
              <span>光辉</span>
              <input
                type="range"
                min={0.3}
                max={1.5}
                step={0.05}
                value={orbEnergy}
                onChange={(e) => onChangeOrbEnergy(parseFloat(e.target.value))}
                aria-label="光球辉度"
                className="ember-slider w-16"
              />
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onTogglePaused}
                aria-label={isPaused ? '继续动态效果' : '暂停动态效果'}
                title={isPaused ? '继续动态效果 (Space)' : '暂停动态效果 (Space)'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#2a131f]/85 text-[#f6dfd1] transition-colors hover:bg-[#3b1b2b] focus-visible:outline-2 focus-visible:outline-[#ff9f43] cursor-pointer"
              >
                {isPaused ? (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onToggleReference}
                aria-pressed={showReference}
                aria-label={showReference ? '关闭参考图对比' : '打开参考图对比'}
                title="对照原参考图"
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ff9f43] ${
                  showReference
                    ? 'bg-[#e6682c] text-[#14070d]'
                    : 'bg-[#2a131f]/85 text-[#f6dfd1] hover:bg-[#3b1b2b]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>参考图</span>
              </button>

              <button
                type="button"
                onClick={onResetView}
                aria-label="重置到参考构图"
                title="重置到参考构图 (R)"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#2a131f]/85 text-[#f6dfd1] transition-colors hover:bg-[#3b1b2b] focus-visible:outline-2 focus-visible:outline-[#ff9f43] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
