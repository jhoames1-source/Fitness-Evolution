import React, { useState } from 'react';
import { useApp, NavTab } from './AppContext';
import { TodayDashboard } from '../features/dashboard/TodayDashboard';
import { PlanScreen } from '../features/plan/PlanScreen';
import { TrainingScreen } from '../features/training/TrainingScreen';
import { ExercisesScreen } from '../features/training/ExercisesScreen';
import { NutritionScreen } from '../features/nutrition/NutritionScreen';
import { ProgressScreen } from '../features/progress/ProgressScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { TacticalTimerScreen } from '../features/timer/TacticalTimerScreen';
import { MayaAssistantModal } from '../features/maya/MayaAssistantModal';

const NAV_ITEMS: { tab: NavTab; label: string; shortLabel: string; icon: string; desc: string }[] = [
  { tab: 'today', label: 'Inicio', shortLabel: 'Inicio', icon: '🏠', desc: 'Anillo calórico y resumen hoy' },
  { tab: 'nutrition', label: 'Nutrición', shortLabel: 'Nutrición', icon: '🥗', desc: 'Comidas, voz IA, compras y ayuno' },
  { tab: 'training', label: 'Entreno', shortLabel: 'Entreno', icon: '🏋️', desc: 'Rutina gym y calistenia 21D' },
  { tab: 'progress', label: 'Progreso', shortLabel: 'Progreso', icon: '📈', desc: 'Peso, medidas y adherencia' },
  { tab: 'plan', label: 'Plan Maestro', shortLabel: 'Plan', icon: '📋', desc: 'Macros base e importador OCR' },
  { tab: 'exercises', label: 'Ejercicios', shortLabel: 'Técnica', icon: '📚', desc: 'Guía biomecánica y suplementos' },
  { tab: 'timer', label: 'Timers HIIT', shortLabel: 'Timers', icon: '⏱️', desc: 'Tabata, descansos y cronómetro' },
  { tab: 'profile', label: 'Perfil', shortLabel: 'Perfil', icon: '👤', desc: 'Biometría y multiusuario' },
];

const PRIMARY_MOBILE_TABS: NavTab[] = ['today', 'nutrition', 'training', 'progress'];

export const AppLayout: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    isMayaOpen,
    setIsMayaOpen,
    profile,
    theme,
    toggleTheme,
    isLoading,
  } = useApp();
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const currentNavMeta = NAV_ITEMS.find((i) => i.tab === activeTab) ?? NAV_ITEMS[0]!;
  const isSecondaryMobileActive = !PRIMARY_MOBILE_TABS.includes(activeTab);

  const handleSelectNav = (tab: NavTab) => {
    setActiveTab(tab);
    setIsMobileDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-slate-950 flex items-center justify-center text-emerald-400 font-bold text-sm px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-9 h-9 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <span>Iniciando Fitness Evolution...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-slate-950 text-slate-100">
      {/* 1A. NAVIGATION RAIL COMPACTO PARA TABLET (768px - 1023px) */}
      <aside className="hidden md:flex lg:hidden flex-col items-center w-20 sticky top-0 h-dvh border-r border-slate-800 bg-slate-900/95 py-4 px-2 flex-shrink-0 justify-between">
        <div className="flex flex-col items-center gap-4 w-full">
          <button
            onClick={() => handleSelectNav('today')}
            className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center font-black text-slate-950 text-base shadow-lg shadow-emerald-500/20"
            title="Fitness Evolution"
          >
            FE
          </button>

          <nav className="w-full space-y-1 overflow-y-auto no-scrollbar max-h-[calc(100dvh-170px)]">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.tab;
              return (
                <button
                  key={item.tab}
                  onClick={() => handleSelectNav(item.tab)}
                  className={`w-full flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-md'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-white'
                  }`}
                  title={item.label}
                >
                  <span className="text-lg leading-none">{item.icon}</span>
                  <span className="text-[10px] mt-1 truncate max-w-full">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2 pt-3 border-t border-slate-800 w-full">
          <button
            onClick={() => setIsMayaOpen(true)}
            className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 flex items-center justify-center text-lg hover:bg-emerald-500/25 transition-colors"
            title="Abrir Coach Maya IA"
          >
            🤖
          </button>
          <button
            onClick={toggleTheme}
            className="w-10 h-10 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors"
            title="Alternar tema claro/oscuro"
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
      </aside>

      {/* 1B. SIDEBAR EXPANDIDO PARA ESCRITORIO (1024px+) */}
      <aside className="hidden lg:flex flex-col w-64 sticky top-0 h-dvh border-r border-slate-800 bg-slate-900/95 p-5 flex-shrink-0">
        <div className="flex items-center gap-3 mb-7 px-2">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center font-black text-slate-950 text-xl shadow-lg shadow-emerald-500/20">
            FE
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-sm tracking-wider text-white truncate">
              FITNESS EVOLUTION
            </h1>
            <span className="text-[10px] text-emerald-400 font-semibold uppercase tracking-widest block">
              Web • Móvil • Tablet
            </span>
          </div>
        </div>

        <nav className="space-y-1.5 flex-1 overflow-y-auto no-scrollbar pr-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.tab;
            return (
              <button
                key={item.tab}
                onClick={() => handleSelectNav(item.tab)}
                className={`w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-lg shadow-emerald-500/15'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="text-base">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Botón directo de descarga del APK Android en escritorio */}
        <a
          href="https://github.com/jhoames1-source/Fitness-Evolution/releases/latest/download/Fitness-Evolution.apk"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 w-full py-2.5 px-3 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/30 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
          title="Descargar archivo instalable Fitness-Evolution.apk para celular Android"
        >
          <span>📲</span>
          <span>Descargar APK Celular</span>
        </a>

        {/* Tarjeta de usuario activo en sidebar */}
        <div className="pt-4 mt-3 border-t border-slate-800 flex items-center justify-between gap-2">
          <button
            onClick={() => handleSelectNav('profile')}
            className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-extrabold text-emerald-400 flex-shrink-0">
              {profile?.firstName?.[0] ?? 'A'}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white leading-tight truncate">
                {profile?.firstName ?? 'Atleta'}
              </div>
              <div className="text-[10px] text-slate-400">{profile?.initialWeightKg ?? 75} kg</div>
            </div>
          </button>
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors flex-shrink-0"
            title="Alternar tema claro/oscuro"
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
      </aside>

      {/* 2. CONTENEDOR PRINCIPAL FLUIDO */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Cabecera Superior Móvil Sticky (< 768px) */}
        <header className="sticky top-0 z-30 flex md:hidden items-center justify-between px-4 pb-3 pt-safe bg-slate-950/90 backdrop-blur-md border-b border-slate-800/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => handleSelectNav('today')}
              className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center font-black text-slate-950 text-xs shadow flex-shrink-0"
            >
              FE
            </button>
            <div className="min-w-0">
              <span className="text-[9px] uppercase tracking-widest text-emerald-400 font-bold block leading-none">
                FITNESS EVOLUTION
              </span>
              <span className="font-extrabold text-sm text-white truncate block mt-0.5">
                {currentNavMeta.icon} {currentNavMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={() => setIsMayaOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono font-extrabold text-[11px] flex items-center gap-1.5 active:scale-95 transition-transform"
              title="Abrir Coach Maya IA"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>MAYA</span>
            </button>
            <button
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 flex items-center justify-center text-sm active:scale-95"
              title="Cambiar tema"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            <button
              onClick={() => handleSelectNav('profile')}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center text-xs font-extrabold active:scale-95 ${
                activeTab === 'profile'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-slate-900 border-slate-800 text-emerald-400'
              }`}
              title="Perfil"
            >
              {profile?.firstName?.[0] ?? '👤'}
            </button>
          </div>
        </header>

        {/* Área de Contenido Responsiva */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8 pb-mobile-nav">
          {activeTab === 'today' && <TodayDashboard />}
          {activeTab === 'plan' && <PlanScreen />}
          {activeTab === 'training' && <TrainingScreen />}
          {activeTab === 'exercises' && <ExercisesScreen />}
          {activeTab === 'timer' && <TacticalTimerScreen />}
          {activeTab === 'nutrition' && <NutritionScreen />}
          {activeTab === 'progress' && <ProgressScreen />}
          {activeTab === 'profile' && <ProfileScreen />}
        </main>
      </div>

      {/* 3. BOTÓN FLOTANTE HUD MAYA (Solo Escritorio Grande lg+, en móvil/tablet vive en header/rail sin tapar controles) */}
      <button
        onClick={() => setIsMayaOpen(true)}
        className="hidden lg:flex fixed bottom-7 right-7 z-40 items-center gap-2.5 px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-mono font-bold text-xs rounded-2xl shadow-2xl shadow-emerald-950/80 border border-emerald-400/50 transition-all hover:scale-105 active:scale-95"
        title="Abrir Asistente Táctico Maya"
      >
        <span className="relative flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400"></span>
        </span>
        <span className="tracking-wider">MAYA AI</span>
      </button>

      {/* Modal interactivo de Maya */}
      <MayaAssistantModal isOpen={isMayaOpen} onClose={() => setIsMayaOpen(false)} />

      {/* 4. GAVETA INFERIOR TÁCTIL "MÁS SECCIONES" EN MÓVIL (Bottom-Sheet) */}
      {isMobileDrawerOpen && (
        <div
          className="fe-modal-backdrop md:hidden"
          onClick={() => setIsMobileDrawerOpen(false)}
        >
          <div
            className="fe-modal-panel bg-slate-900 border-t border-slate-800 p-5 space-y-4 shadow-2xl animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-white">Menú Completo de Módulos</h3>
                <p className="text-[11px] text-slate-400">
                  Navegación rápida optimizada para uso con una mano
                </p>
              </div>
              <button
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const isActive = activeTab === item.tab;
                return (
                  <button
                    key={item.tab}
                    onClick={() => handleSelectNav(item.tab)}
                    className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 ${
                      isActive
                        ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-md'
                        : 'bg-slate-800/60 border-slate-800 text-slate-300 active:bg-slate-800'
                    }`}
                  >
                    <span className="text-xl leading-none mt-0.5">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setIsMobileDrawerOpen(false);
                  setIsMayaOpen(true);
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg"
              >
                <span>🤖</span>
                <span>Consultar a Maya IA</span>
              </button>

              <a
                href="https://github.com/jhoames1-source/Fitness-Evolution/releases/latest/download/Fitness-Evolution.apk"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 rounded-2xl bg-slate-800 border border-emerald-500/40 text-emerald-300 font-extrabold text-xs flex items-center justify-center gap-2 shadow"
              >
                <span>📲</span>
                <span>Descargar APK Android</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 5. DOCK DE NAVEGACIÓN INFERIOR MÓVIL ERGONÓMICO (5 Botones amplios >= 48px + Safe Area) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-slate-900/95 backdrop-blur-lg border-t border-slate-800 px-2 pt-1.5 pb-safe">
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {PRIMARY_MOBILE_TABS.map((tabId) => {
            const item = NAV_ITEMS.find((n) => n.tab === tabId)!;
            const isActive = activeTab === item.tab && !isMobileDrawerOpen;
            return (
              <button
                key={item.tab}
                onClick={() => handleSelectNav(item.tab)}
                className={`min-h-[50px] flex flex-col items-center justify-center rounded-xl transition-all ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-400 font-extrabold'
                    : 'text-slate-400 active:bg-slate-800/70'
                }`}
              >
                <span className="text-lg leading-none">{item.icon}</span>
                <span className="text-[10px] mt-1 tracking-tight">{item.shortLabel}</span>
              </button>
            );
          })}

          {/* 5to Botón: Más Módulos (muestra el módulo secundario activo si aplica) */}
          <button
            onClick={() => setIsMobileDrawerOpen((prev) => !prev)}
            className={`min-h-[50px] flex flex-col items-center justify-center rounded-xl transition-all ${
              isMobileDrawerOpen || isSecondaryMobileActive
                ? 'bg-emerald-500/15 text-emerald-400 font-extrabold'
                : 'text-slate-400 active:bg-slate-800/70'
            }`}
          >
            <span className="text-lg leading-none">
              {isSecondaryMobileActive ? currentNavMeta.icon : '☰'}
            </span>
            <span className="text-[10px] mt-1 tracking-tight truncate max-w-[60px]">
              {isSecondaryMobileActive ? currentNavMeta.shortLabel : 'Más'}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
};
