import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SubtitleBanner } from './components/SubtitleBanner';
import { useReducedMotion } from './hooks/useReducedMotion';
import { useProfileStore } from './stores/useProfileStore';
import { applyDomAccessibilityPreferences, useSettingsStore } from './stores/useSettingsStore';

const CaseArchivePage = lazy(() =>
  import('./app/CaseArchivePage').then((module) => ({ default: module.CaseArchivePage })),
);
const CreditsPage = lazy(() =>
  import('./app/CreditsPage').then((module) => ({ default: module.CreditsPage })),
);
const LandingPage = lazy(() =>
  import('./app/LandingPage').then((module) => ({ default: module.LandingPage })),
);
const MainMenuPage = lazy(() =>
  import('./app/MainMenuPage').then((module) => ({ default: module.MainMenuPage })),
);
const PlaySessionPage = lazy(() =>
  import('./app/PlaySessionPage').then((module) => ({ default: module.PlaySessionPage })),
);
const ProfilePage = lazy(() =>
  import('./app/ProfilePage').then((module) => ({ default: module.ProfilePage })),
);
const SandboxCreatorPage = lazy(() =>
  import('./app/SandboxCreatorPage').then((module) => ({ default: module.SandboxCreatorPage })),
);
const SettingsPage = lazy(() =>
  import('./app/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);

const HelpPage = lazy(() =>
  import('./app/HelpPage').then((module) => ({ default: module.HelpPage })),
);

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        staleTime: 15_000,
      },
    },
  });
}

/**
 * Router-agnostic application shell so Vitest suites can mount `AppShell` inside
 * a `MemoryRouter` while `App` wraps it with `BrowserRouter` for production.
 */
export function AppShell() {
  const themePreset = useSettingsStore((s) => s.themePreset);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const reducedMotionSetting = useSettingsStore((s) => s.reducedMotion);
  const textScale = useSettingsStore((s) => s.textScale);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);
  const hydrateProfile = useProfileStore((s) => s.hydrateProfile);
  const { motionConfigMode } = useReducedMotion();

  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    void hydrateSettings();
    void hydrateProfile();
  }, [hydrateSettings, hydrateProfile]);

  useEffect(() => {
    applyDomAccessibilityPreferences({
      themePreset,
      highContrast,
      reducedMotion: reducedMotionSetting,
      textScale,
    });
  }, [themePreset, highContrast, reducedMotionSetting, textScale]);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion={motionConfigMode}>
          <a className="skip-link" href="#main-content">
            Skip to main content
          </a>
          <Suspense
            fallback={
              <main id="main-content" className="min-h-screen flex items-center justify-center">
                <p role="status" className="font-mono-code text-[var(--accent-highlight)]">
                  Opening Bureau files…
                </p>
              </main>
            }
          >
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/menu" element={<MainMenuPage />} />
              <Route path="/cases" element={<CaseArchivePage />} />
              <Route path="/play" element={<PlaySessionPage />} />
              <Route path="/sandbox" element={<SandboxCreatorPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/credits" element={<CreditsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          <SubtitleBanner />
        </MotionConfig>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
