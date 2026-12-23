'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { Artwork } from './artwork';
import { mountKeychainScene, type AcrylicFinish, type SceneOptions } from './keychain-scene';

type KeychainViewerProps = {
  artwork: Artwork;
  thickness: number;
  finish: AcrylicFinish;
  shadow: boolean;
  options: SceneOptions;
  cameraResetVersion: number;
  onViewReset: () => void;
  onCanvasReady: (canvas: HTMLCanvasElement | null) => void;
};

export default function KeychainViewer({ artwork, thickness, finish, shadow, options, cameraResetVersion, onViewReset, onCanvasReady }: KeychainViewerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<NonNullable<ReturnType<typeof mountKeychainScene>>>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unsupported' | 'lost'>('loading');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let active = true;

    try {
      const instance = mountKeychainScene(host, artwork, {
        product: options.product,
        base: options.base,
        hardware: options.hardware,
      }, (available) => {
        queueMicrotask(() => {
          if (active) setStatus(available ? 'ready' : 'lost');
        });
      });
      sceneRef.current = instance;
      onCanvasReady(host.querySelector('canvas'));
    } catch {
      sceneRef.current = null;
    }

    if (!sceneRef.current) {
      queueMicrotask(() => {
        if (active) setStatus('unsupported');
      });
    }

    return () => {
      active = false;
      onCanvasReady(null);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [artwork, onCanvasReady, options.base, options.hardware, options.product]);

  useEffect(() => {
    sceneRef.current?.setAppearance(thickness, finish, options.size);
    sceneRef.current?.setShadow(shadow);
    if (cameraResetVersion > 0) sceneRef.current?.controls.reset();
  }, [artwork, cameraResetVersion, finish, options.base, options.hardware, options.product, options.size, shadow, status, thickness]);

  useEffect(() => {
    sceneRef.current?.setView(options.view);
  }, [artwork, options.base, options.hardware, options.product, options.view, status]);

  useEffect(() => {
    sceneRef.current?.setBackground(options.background);
  }, [artwork, options.background, options.base, options.hardware, options.product, status]);

  const zoomIn = () => sceneRef.current?.controls.dollyIn(0.8);
  const zoomOut = () => sceneRef.current?.controls.dollyOut(0.8);
  const reset = () => {
    sceneRef.current?.controls.reset();
    onViewReset();
  };

  const rotateWithKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    const controls = sceneRef.current?.controls;
    if (!controls) return;

    const step = Math.PI / 12;
    switch (event.key) {
      case 'ArrowLeft': controls.rotateLeft(step); break;
      case 'ArrowRight': controls.rotateLeft(-step); break;
      case 'ArrowUp': controls.rotateUp(step); break;
      case 'ArrowDown': controls.rotateUp(-step); break;
      default: return;
    }
    event.preventDefault();
  };

  return (
    <>
      <div ref={hostRef} className="absolute inset-0 cursor-grab focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-theme-highlight active:cursor-grabbing" role="group" aria-label="Ракурс 3D-модели. Используйте клавиши со стрелками для поворота." tabIndex={status === 'ready' ? 0 : -1} onKeyDown={rotateWithKeyboard} />

      {status === 'unsupported' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-theme-surface/95 px-8 text-center" role="status">
          <Image src={artwork.thumbnail} alt="Ваш рисунок для брелока" width={960} height={960} unoptimized className="max-h-[65%] max-w-[70%] object-contain" />
          <p className="max-w-sm text-sm font-medium leading-relaxed text-theme-muted">3D-просмотр недоступен в этом браузере. Ваш рисунок по-прежнему остаётся на устройстве.</p>
        </div>
      )}

      {status === 'lost' && (
        <div className="absolute inset-0 flex items-end justify-center px-5 pb-20" role="status">
          <p className="max-w-sm rounded-2xl border-2 border-theme-border bg-theme-surface/95 px-4 py-3 text-center text-sm font-medium text-theme-text">3D-сцена восстанавливается. Подождите немного.</p>
        </div>
      )}

      {status === 'ready' && (
        <>
          <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-2xl border border-theme-border/60 bg-theme-surface/90 p-1.5 shadow-sm backdrop-blur-sm sm:right-4 sm:top-4">
            <button type="button" onClick={zoomOut} className="flex h-10 w-10 items-center justify-center rounded-xl text-theme-text transition-colors hover:bg-theme-bg" aria-label="Отдалить 3D-модель" title="Отдалить">
              <Minus size={19} aria-hidden="true" />
            </button>
            <button type="button" onClick={zoomIn} className="flex h-10 w-10 items-center justify-center rounded-xl text-theme-text transition-colors hover:bg-theme-bg" aria-label="Приблизить 3D-модель" title="Приблизить">
              <Plus size={19} aria-hidden="true" />
            </button>
            <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-theme-border/60" />
            <button type="button" onClick={reset} className="flex h-10 w-10 items-center justify-center rounded-xl text-theme-text transition-colors hover:bg-theme-bg" aria-label="Вернуть исходный ракурс и масштаб" title="Исходный ракурс">
              <RotateCcw size={17} aria-hidden="true" />
            </button>
          </div>
          <p className="pointer-events-none absolute bottom-4 left-4 right-4 z-10 mx-auto w-fit rounded-full border border-theme-border/50 bg-theme-surface/85 px-3 py-1.5 text-center text-xs font-bold text-theme-muted backdrop-blur-sm sm:bottom-5 sm:left-5 sm:right-auto">
            {options.product === 'keychain'
              ? 'Потяните брелок, чтобы раскачать · Потяните фон, чтобы повернуть'
              : 'Потяните, чтобы повернуть · Колесо или жест — масштаб'}
          </p>
        </>
      )}

      {status === 'loading' && (
        <p className="absolute bottom-4 left-4 rounded-full border border-theme-border/50 bg-theme-surface/90 px-3 py-1.5 text-xs font-bold text-theme-muted" role="status">Подготавливаем 3D-превью…</p>
      )}
    </>
  );
}
