import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { ReferencePreview } from './components/ReferencePreview';
import { ForestSceneController } from './scene/ForestSceneController';
import { AtmospherePresetId, CameraPresetId } from './scene/sceneConfig';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ForestSceneController | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeCamera, setActiveCamera] = useState<CameraPresetId | null>('reference');
  const [activeAtmosphere, setActiveAtmosphere] = useState<AtmospherePresetId>('dusk');
  const [orbEnergy, setOrbEnergy] = useState(1.0);
  const [isPaused, setIsPaused] = useState(false);
  const [showReference, setShowReference] = useState(false);

  // Store latest callback refs so WebGL scene mounts once cleanly and never tears down on UI state changes
  const callbacksRef = useRef({
    onReady: () => setIsReady(true),
    onUserOrbit: () => setActiveCamera(null),
    onContextLost: (lost: boolean) => setContextLost(lost),
  });

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const controller = new ForestSceneController(mountEl, {
      onReady: () => callbacksRef.current.onReady(),
      onUserOrbit: () => callbacksRef.current.onUserOrbit(),
      onContextLost: (lost) => callbacksRef.current.onContextLost(lost),
    });
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const handleSelectCamera = useCallback((id: CameraPresetId) => {
    setActiveCamera(id);
    controllerRef.current?.setCameraPreset(id);
  }, []);

  const handleSelectAtmosphere = useCallback((id: AtmospherePresetId) => {
    setActiveAtmosphere(id);
    controllerRef.current?.setAtmosphere(id);
  }, []);

  const handleChangeOrbEnergy = useCallback((val: number) => {
    setOrbEnergy(val);
    controllerRef.current?.setOrbEnergy(val);
  }, []);

  const handleTogglePaused = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      controllerRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const handleResetView = useCallback(() => {
    setActiveCamera('reference');
    controllerRef.current?.resetCamera();
  }, []);

  // Keyboard shortcuts: H = toggle HUD, R = reset view, Space = pause/resume
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetView();
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePaused();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetView, handleTogglePaused]);

  return (
    <main
      className="relative h-full w-full overflow-hidden bg-[#180a12] select-none"
      data-testid="scene-viewport"
      data-ready={isReady ? 'true' : 'false'}
      data-preset={activeCamera ?? 'custom'}
      data-atmosphere={activeAtmosphere}
    >
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="炽焰灵林交互式3D画布，可拖拽旋转与滚轮缩放"
      />

      {/* Minimal Top-Left Editorial Title Lockup (zero pills, zero pulsing dots) */}
      <header className="pointer-events-none fixed left-5 top-4 z-10 max-w-xs sm:left-6 sm:top-5">
        <h1 className="font-display text-xl font-bold tracking-wide text-[#fff3e8] drop-shadow-[0_2px_10px_rgba(18,6,12,0.85)] sm:text-2xl">
          炽焰灵林
        </h1>
        <p className="mt-0.5 text-xs tracking-wide text-[#f0cbb8]/90 drop-shadow-[0_1px_6px_rgba(18,6,12,0.9)]">
          悬浮熔金光球 · 林鹿剪影 · 拖拽环视
        </p>
      </header>

      {/* Dismissible Reference Image Comparison Card */}
      <ReferencePreview
        visible={showReference}
        onClose={() => setShowReference(false)}
      />

      {/* Graceful WebGL Context Loss Banner */}
      {contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#180a12]/90 px-6 text-center"
        >
          <div className="max-w-sm rounded-xl border border-[#f4b68c]/25 bg-[#240e18] p-5">
            <h2 className="font-display text-lg font-semibold text-[#fff3e8]">
              图形渲染上下文已暂停
            </h2>
            <p className="mt-2 text-sm text-[#e0bfb0]">
              正在尝试恢复3D森林场景，您也可以刷新页面重新加载。
            </p>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        activeCamera={activeCamera}
        onSelectCamera={handleSelectCamera}
        activeAtmosphere={activeAtmosphere}
        onSelectAtmosphere={handleSelectAtmosphere}
        orbEnergy={orbEnergy}
        onChangeOrbEnergy={handleChangeOrbEnergy}
        isPaused={isPaused}
        onTogglePaused={handleTogglePaused}
        showReference={showReference}
        onToggleReference={() => setShowReference((prev) => !prev)}
        onResetView={handleResetView}
      />
    </main>
  );
}
