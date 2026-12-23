'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Image as ImageIcon, LoaderCircle, RotateCcw, Sliders, Sparkles, Trash2, Upload } from 'lucide-react';
import { readArtwork, removeArtworkBackground, type Artwork } from './artwork';
import { defaultThickness, hangingHoleRadius } from './acrylic-cut';
import { createIcecreamCut, icecreamHoleRadius } from './icecream-cut';
import { productLabels, sceneOptions, type AcrylicFinish, type HardwareType, type ProductType, type SceneBackground, type SceneView, type StandBase } from './keychain-scene';

const KeychainViewer = dynamic(() => import('./KeychainViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-80 items-center justify-center" role="status">
      <div className="rounded-3xl border-2 border-theme-border bg-theme-surface px-6 py-4 font-bold text-theme-muted shadow-[3px_3px_0_0_var(--theme-shadow-base)]">
        Подготавливаем 3D-превью…
      </div>
    </div>
  ),
});

const acrylicOptions: { id: AcrylicFinish; label: string }[] = [
  { id: 'clear', label: 'Прозрачный' },
  { id: 'holo', label: 'Голография' },
  { id: 'glitter', label: 'Блёстки' },
  { id: 'epoxy', label: 'Эпоксидка' },
];

export default function MockupGenerator() {
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [thickness, setThickness] = useState(defaultThickness);
  const [finish, setFinish] = useState<AcrylicFinish>('clear');
  const [shadow, setShadow] = useState(true);
  const [product, setProduct] = useState<ProductType>('keychain');
  const [base, setBase] = useState<StandBase>('circle');
  const [hardware, setHardware] = useState<HardwareType>('u');
  const [size, setSize] = useState(1);
  const [view, setView] = useState<SceneView>('front');
  const [background, setBackground] = useState<SceneBackground>('reef');
  const [cameraResetVersion, setCameraResetVersion] = useState(0);
  const sceneConfig = useMemo(() => ({ product, base, hardware, view, background, size }), [background, base, hardware, product, size, view]);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadVersion = useRef(0);
  const [isRemovingBackground, setIsRemovingBackground] = useState(false);
  const setPreviewCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    previewCanvasRef.current = canvas;
  }, []);

  const downloadPreview = () => {
    const canvas = previewCanvasRef.current;
    if (!canvas) {
      toast.error('3D-превью ещё не готово к скачиванию.');
      return;
    }

    try {
      const link = document.createElement('a');
      link.download = 'reef-demo-preview.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      toast.error('Не удалось подготовить PNG. Попробуйте восстановить 3D-превью.');
    }
  };

  const downloadLayerExample = () => {
    if (!artwork) return;

    const width = 480;
    const height = 420;
    const icecream = product === 'icecream' ? createIcecreamCut(artwork) : null;
    const cutScale = icecream ? 200 / (icecream.top - icecream.bottom) : 0;
    const cutCenterY = icecream ? (icecream.top + icecream.bottom) / 2 : 0;
    const scale = icecream ? icecream.print.scale * cutScale : Math.min(200 / artwork.texture.width, 200 / artwork.texture.height);
    const imageWidth = artwork.texture.width * scale;
    const imageHeight = artwork.texture.height * scale;
    const x = icecream ? width / 2 - artwork.center.x * scale : (width - imageWidth) / 2;
    const y = icecream
      ? height / 2 + (cutCenterY - icecream.print.y) * cutScale - artwork.center.y * scale
      : (height - imageHeight) / 2;
    const svgX = (worldX: number) => icecream
      ? width / 2 + worldX * cutScale
      : x + (artwork.center.x + worldX / artwork.unitsPerPixel) * scale;
    const svgY = (worldY: number) => icecream
      ? height / 2 + (cutCenterY - worldY) * cutScale
      : y + (artwork.center.y - worldY / artwork.unitsPerPixel) * scale;
    const outline = product === 'icecream' ? icecream!.bodyShape.getPoints(24) : artwork.cuts[product].outline;
    const points = outline.map((point) => `${svgX(point.x).toFixed(1)},${svgY(point.y).toFixed(1)}`).join(' ');
    const stickPoints = icecream
      ? icecream.stick.getPoints(16).map((point) => `${svgX(point.x).toFixed(1)},${svgY(point.y).toFixed(1)}`).join(' ')
      : '';
    const loopPoints = icecream
      ? icecream.loop.getPoints(16).map((point) => `${svgX(point.x).toFixed(1)},${svgY(point.y).toFixed(1)}`).join(' ')
      : '';
    const { hole } = artwork.cuts.keychain;
    let holeCut = '';
    if (icecream || product === 'keychain') {
      const holeX = icecream ? 0 : hole.x;
      const holeY = icecream ? icecream.holeY : hole.y;
      const radius = icecream ? icecreamHoleRadius * cutScale : hangingHoleRadius / artwork.unitsPerPixel * scale;
      holeCut = `<circle cx="${svgX(holeX).toFixed(1)}" cy="${svgY(holeY).toFixed(1)}" r="${radius.toFixed(1)}" fill="none" stroke="#e11d48" stroke-width="1.5"/>`;
    }
    const image = artwork.texture.toDataURL('image/png');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#f8fafc"/>
      <text x="24" y="34" font-family="sans-serif" font-size="18" font-weight="700" fill="#0f172a">Пример слоёв · ${productLabels[product]}</text>
      <g id="print-artwork" aria-label="Пример печати">
        <image href="${image}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${imageWidth.toFixed(1)}" height="${imageHeight.toFixed(1)}" preserveAspectRatio="none"/>
      </g>
      <g id="cut-contour" aria-label="Приблизительный контур реза">
        <polygon points="${points}" fill="none" stroke="#e11d48" stroke-width="2" stroke-dasharray="7 5"/>
        ${stickPoints ? `<polygon points="${stickPoints}" fill="none" stroke="#e11d48" stroke-width="2" stroke-dasharray="7 5"/>` : ''}
        ${loopPoints ? `<polygon points="${loopPoints}" fill="none" stroke="#e11d48" stroke-width="2" stroke-dasharray="7 5"/>` : ''}
        ${holeCut}
      </g>
      <text x="24" y="300" font-family="sans-serif" font-size="12" fill="#334155">Слои: печать (изображение) · контур реза (пунктир)</text>
      <rect x="16" y="326" width="448" height="70" rx="10" fill="#fef3c7" stroke="#0f172a" stroke-width="2"/>
      <text x="30" y="352" font-family="sans-serif" font-size="13" font-weight="700" fill="#0f172a">ДЕМОНСТРАЦИЯ · приблизительный пример, не шаблон для производства</text>
      <text x="30" y="376" font-family="sans-serif" font-size="12" fill="#334155">Печатная раскладка и контур не имеют физического масштаба.</text>
    </svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const link = document.createElement('a');
    link.download = 'reef-demo-layers.svg';
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const resetSettings = () => {
    setThickness(defaultThickness);
    setFinish('clear');
    setShadow(true);
    setProduct('keychain');
    setBase('circle');
    setHardware('u');
    setSize(1);
    setView('front');
    setBackground('reef');
    setCameraResetVersion((version) => version + 1);
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const version = ++uploadVersion.current;

    try {
      const nextArtwork = await readArtwork(file);
      if (version === uploadVersion.current) setArtwork(nextArtwork);
    } catch (error) {
      if (version !== uploadVersion.current) return;
      toast.error(error instanceof Error ? error.message : 'Не удалось обработать рисунок.');
    }
  };

  const removeArtwork = () => {
    uploadVersion.current += 1;
    setArtwork(null);
  };

  const handleRemoveBackground = () => {
    if (!artwork || artwork.backgroundRemoved) return;
    setIsRemovingBackground(true);
    try {
      setArtwork(removeArtworkBackground(artwork));
      toast.success('Фон удалён на устройстве.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось удалить фон.');
    } finally {
      setIsRemovingBackground(false);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-9">
      <section className="anime-border anime-shadow space-y-5 rounded-[32px] bg-theme-surface p-6 md:p-7" aria-labelledby="mockup-settings-heading">
        <h2 id="mockup-settings-heading" className="mb-6 flex items-center gap-3 text-2xl font-black text-theme-text">
          <span className="rounded-xl border-2 border-theme-border bg-theme-bg p-2 text-theme-highlight">
            <Sliders size={21} aria-hidden="true" />
          </span>
          Настройки
        </h2>

        <div>
          <label htmlFor="mockup-product" className="mb-2 block text-sm font-black text-theme-text">Изделие</label>
          <select id="mockup-product" value={product} onChange={(event) => setProduct(event.target.value as ProductType)} className="anime-border min-h-12 w-full rounded-xl bg-theme-bg px-3 font-bold text-theme-text">
            {Object.entries(productLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        {product === 'stand' && <div>
          <label htmlFor="mockup-base" className="mb-2 block text-sm font-black text-theme-text">Форма основания с прорезью</label>
          <select id="mockup-base" value={base} onChange={(event) => setBase(event.target.value as StandBase)} className="anime-border min-h-12 w-full rounded-xl bg-theme-bg px-3 font-bold text-theme-text">
            {sceneOptions.baseKeys.map((id) => <option key={id} value={id}>{sceneOptions.standBaseLabels[id]}</option>)}
          </select>
        </div>}
        {product !== 'stand' && <div>
          <label htmlFor="mockup-hardware" className="mb-2 block text-sm font-black text-theme-text">Фурнитура</label>
          <select id="mockup-hardware" value={hardware} onChange={(event) => setHardware(event.target.value as HardwareType)} className="anime-border min-h-12 w-full rounded-xl bg-theme-bg px-3 font-bold text-theme-text">
            {sceneOptions.hardwareKeys.map((id) => <option key={id} value={id}>{sceneOptions.hardwareLabels[id]}</option>)}
          </select>
        </div>}

        <div>
          <div className="mb-3 flex items-center justify-between text-sm font-bold">
            <label htmlFor="mockup-size" className="text-theme-muted">Размер в превью</label>
            <span className="rounded-lg border-2 border-theme-border bg-theme-bg px-2.5 py-1 text-theme-text">{Math.round(size * 100)}%</span>
          </div>
          <input id="mockup-size" type="range" min="0.65" max="1.4" step="0.05" value={size} onChange={(event) => setSize(Number(event.target.value))} className="anime-border mt-2 h-3 w-full cursor-pointer appearance-none rounded-full bg-theme-bg accent-theme-accent" />
          <p className="mt-1 text-xs font-semibold text-theme-muted">Условный масштаб модели, не физический размер.</p>
        </div>

        <div>
          <input ref={inputRef} className="sr-only" type="file" tabIndex={-1} accept="image/png,.png" onChange={handleUpload} aria-label="Выбрать файл PNG с иллюстрацией" />
          {artwork ? (
            <>
              <div className="flex items-center gap-3 rounded-2xl border-2 border-theme-border bg-theme-bg p-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 border-theme-border bg-theme-surface p-1">
                  <Image src={artwork.thumbnail} alt="Миниатюра загруженной иллюстрации" width={160} height={160} unoptimized className="h-full w-full object-contain" />
                </div>
                <span className="min-w-0 flex-1 break-words text-sm font-bold text-theme-text">{artwork.name}</span>
                <button type="button" onClick={removeArtwork} className="rounded-xl border-2 border-rose-500/20 p-2 text-rose-500 transition-colors hover:bg-rose-500/10" aria-label="Удалить загруженный рисунок">
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
               <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                 <button type="button" onClick={() => inputRef.current?.click()} className="anime-button min-h-11 rounded-xl px-4 text-sm font-bold">
                   <Upload size={16} aria-hidden="true" /> Заменить PNG
                 </button>
                 <button
                   type="button"
                   onClick={handleRemoveBackground}
                   disabled={isRemovingBackground || artwork.backgroundRemoved}
                   className="flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-theme-border bg-theme-bg px-3 text-sm font-bold text-theme-text transition-colors hover:border-theme-highlight hover:text-theme-highlight disabled:cursor-not-allowed disabled:opacity-60"
                 >
                   {isRemovingBackground ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
                   {artwork.backgroundRemoved ? 'Фон обработан' : 'Убрать фон локально'}
                 </button>
               </div>
               <p className="mt-2 text-xs font-semibold leading-relaxed text-theme-muted">Обработка выполняется в браузере и не отправляет рисунок на сервер.</p>
             </>
          ) : (
            <button type="button" onClick={() => inputRef.current?.click()} className="group flex w-full flex-col items-center rounded-[24px] border-2 border-dashed border-theme-border bg-theme-bg px-5 py-6 text-center transition-colors hover:border-theme-highlight hover:bg-theme-highlight/5">
              <span className="anime-border mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-theme-surface text-theme-highlight transition-transform group-hover:rotate-3 group-hover:scale-105">
                <Upload size={21} aria-hidden="true" />
              </span>
              <span className="font-black text-theme-text">Загрузить рисунок</span>
               <span className="mt-1 text-xs font-semibold text-theme-muted">PNG, до 20 МБ · фон можно удалить локально</span>
            </button>
          )}
        </div>

        <fieldset disabled={!artwork} className="space-y-6 disabled:opacity-50">
          <legend className="mb-3 text-xs font-black uppercase tracking-[0.15em] text-theme-muted">Поверхность акрила</legend>
          {product !== 'icecream' && <div className="grid grid-cols-2 gap-2.5">
            {acrylicOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={finish === option.id}
                onClick={() => setFinish(option.id)}
                className={`rounded-xl border-2 px-3 py-3 text-sm font-bold transition-all ${finish === option.id
                  ? 'border-theme-highlight bg-theme-highlight/10 text-theme-text shadow-[0_3px_0_0_var(--theme-shadow-base)]'
                  : 'border-theme-border bg-theme-bg text-theme-muted hover:border-theme-highlight/50'}`}
              >
                {option.label}
              </button>
            ))}
          </div>}

          {product !== 'icecream' && <div>
            <div className="mb-3 flex items-center justify-between text-sm font-bold">
              <label htmlFor="acrylic-thickness" className="text-theme-muted">Толщина акрила</label>
              <span className="rounded-lg border-2 border-theme-border bg-theme-bg px-2.5 py-1 text-theme-text">≈ {thickness} мм</span>
            </div>
            <input id="acrylic-thickness" type="range" min="2" max="5" step="1" value={thickness} onChange={(event) => setThickness(Number(event.target.value))} className="anime-border mt-2 h-3 w-full cursor-pointer appearance-none rounded-full bg-theme-bg accent-theme-accent" />
            {product === 'stand' && <p className="mt-1 text-xs font-semibold text-theme-muted">Толщина подставки — около 2 мм.</p>}
          </div>}

          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 border-theme-border bg-theme-bg px-3 py-2 text-sm font-bold text-theme-text">
            <input type="checkbox" checked={shadow} onChange={(event) => setShadow(event.target.checked)} className="h-5 w-5 accent-theme-accent" />
            Тень на подложке
          </label>
        </fieldset>
        <div className="space-y-3 border-t-2 border-theme-border pt-4">
          <div>
            <label htmlFor="mockup-view" className="mb-2 block text-sm font-black text-theme-text">Ракурс</label>
            <select id="mockup-view" value={view} onChange={(event) => setView(event.target.value as SceneView)} className="anime-border min-h-12 w-full rounded-xl bg-theme-bg px-3 font-bold text-theme-text">
              <option value="front">Спереди</option><option value="side">Сбоку</option><option value="back">Сзади</option>
            </select>
          </div>
          <div>
            <label htmlFor="mockup-background" className="mb-2 block text-sm font-black text-theme-text">Фон сцены</label>
            <select id="mockup-background" value={background} onChange={(event) => setBackground(event.target.value as SceneBackground)} className="anime-border min-h-12 w-full rounded-xl bg-theme-bg px-3 font-bold text-theme-text">
              <option value="reef">Тема Reef</option><option value="light">Светлый</option><option value="dark">Тёмный</option>
            </select>
          </div>
          <button type="button" onClick={resetSettings} className="anime-button flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold">
            <RotateCcw size={16} aria-hidden="true" /> Сбросить настройки
          </button>
        </div>
      </section>

      <section aria-label={`3D-превью: ${productLabels[product]}`} className="min-w-0">
        <div className="anime-border anime-shadow relative isolate h-[420px] overflow-hidden rounded-[32px] bg-[radial-gradient(ellipse_at_50%_40%,var(--theme-surface)_0%,var(--theme-bg)_78%)] sm:h-[510px] lg:h-[620px]">
          {artwork ? (
            <KeychainViewer artwork={artwork} thickness={thickness} finish={finish} shadow={shadow} options={sceneConfig} cameraResetVersion={cameraResetVersion} onViewReset={() => setView('front')} onCanvasReady={setPreviewCanvas} />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="anime-border anime-shadow mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-theme-surface text-theme-muted">
                <ImageIcon size={38} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <h2 className="mb-2 text-xl font-black text-theme-text sm:text-2xl">Здесь будет {productLabels[product].toLowerCase()}</h2>
              <p className="max-w-sm text-sm font-medium leading-relaxed text-theme-muted">Загрузите PNG — и покрутите акриловую модель со своим рисунком.</p>
            </div>
          )}
        </div>
        <p className="mt-4 rounded-2xl border-2 border-theme-border bg-theme-surface px-4 py-3 text-sm font-medium leading-relaxed text-theme-muted">
          <span className="font-black text-theme-text">Предварительный просмотр.</span>{' '}
          Изделие показано приблизительно: форма, размеры, отступ рисунка 2 мм и внешний вид могут отличаться от готового изделия.
        </p>
        <div className="mt-4 rounded-2xl border-2 border-theme-border bg-theme-surface p-4">
          <p className="mb-3 text-sm font-bold leading-relaxed text-theme-muted">Скачанные материалы — приблизительная демонстрация для предварительного просмотра, не для производства.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={downloadPreview} disabled={!artwork} className="anime-button min-h-11 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50">Скачать PNG превью</button>
            <button type="button" onClick={downloadLayerExample} disabled={!artwork} className="anime-button min-h-11 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50">Скачать пример слоёв (SVG)</button>
          </div>
        </div>
      </section>
    </div>
  );
}
