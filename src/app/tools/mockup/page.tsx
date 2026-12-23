import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight, MonitorPlay } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import MockupGenerator from '@/components/mockup/MockupGenerator';
import { BreadcrumbJsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = {
  title: '3D-превью акрилового брелока',
  description: 'Загрузите PNG и локально подготовьте рисунок для приблизительного 3D-превью брелока, стенда или мороженки.',
  alternates: { canonical: '/tools/mockup' },
};

export default function MockupPage() {
  return (
    <div className="flex min-h-screen flex-col font-sans">
      <BreadcrumbJsonLd items={[
        { name: 'Главная', item: '/' },
        { name: 'Инструменты', item: '/tools' },
        { name: '3D-превью', item: '/tools/mockup' },
      ]} />
      <Header />

      <main className="flex-1 bg-theme-bg py-12 manga-dots md:py-16">
        <div className="container relative z-10 mx-auto max-w-7xl px-4">
          <nav className="mb-8 flex items-center gap-2 text-sm font-medium text-theme-muted" aria-label="Навигация по сайту">
            <Link href="/" className="transition-colors hover:text-theme-highlight">Главная</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <Link href="/tools" className="transition-colors hover:text-theme-highlight">Инструменты</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <span className="text-theme-text" aria-current="page">3D-превью</span>
          </nav>

          <header className="mb-10">
            <div className="anime-border mb-5 inline-flex -rotate-1 items-center gap-2 rounded-full bg-theme-surface px-5 py-2.5 text-sm font-bold tracking-wide text-theme-highlight shadow-[2px_2px_0_0_var(--theme-shadow-base)]">
              <MonitorPlay size={16} aria-hidden="true" />
              Мастерская мерча
            </div>
            <h1 className="mb-3 text-4xl font-display font-black text-theme-text md:text-5xl">3D-превью акрилового брелока</h1>
            <p className="max-w-2xl text-lg font-medium leading-relaxed text-theme-muted">
              Загрузите PNG, при необходимости удалите фон прямо в браузере и покрутите приблизительную модель.
            </p>
          </header>

          <MockupGenerator />
        </div>
      </main>

      <Footer />
    </div>
  );
}
