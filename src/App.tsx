import { StoreProvider } from './state/store';
import { TopBar } from './components/TopBar';
import { AlertsPanel, BotsPanel, InventoryPanel, ModuleGrid } from './components/StationPanels';
import { ActionBoard } from './components/ActionBoard';
import { PlanQueue } from './components/PlanQueue';
import { ResourceChart } from './components/ResourceChart';
import { NovaPanel } from './components/NovaPanel';
import { ReadinessTree } from './components/ReadinessTree';
import { CrewPanel } from './components/CrewPanel';
import { MissionLog } from './components/MissionLog';
import { FinaleOverlay, preloadReturnScene } from './components/FinaleOverlay';
import { useEffect } from 'react';
import { SnowGround } from './components/Snowmen';
import { Briefing, DemoCaption, Footer, ScenarioBanner, Snowfall, SoundDirector, Toasts, TwinkleStars } from './components/Chrome';

export default function App() {
  // Final sahnesi demo anında hazır olsun: sayfa açıldıktan 2 sn sonra arka planda indir.
  useEffect(() => {
    const t = window.setTimeout(preloadReturnScene, 2000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <StoreProvider>
      <div className="starfield" aria-hidden="true" />
      <div className="aurora" aria-hidden="true">
        <div className="aurora-band b1" />
        <div className="aurora-band b2" />
        <div className="aurora-band b3" />
      </div>
      <TwinkleStars />
      <Snowfall />
      <a href="#queue-title" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-ice focus:px-3 focus:py-1 focus:text-space-950">
        Plan kuyruğuna atla
      </a>
      <TopBar />
      <Briefing />
      <ScenarioBanner />
      <main className="relative z-10 mx-auto grid max-w-[1680px] grid-cols-[minmax(0,1fr)] gap-3 px-3 pt-3 [&>div]:min-w-0 lg:grid-cols-[minmax(280px,0.9fr)_minmax(420px,1.45fr)_minmax(300px,1fr)]">
        <div className="space-y-3">
          <AlertsPanel />
          <ModuleGrid />
          <BotsPanel />
          <InventoryPanel />
          <MissionLog />
        </div>
        <div className="space-y-3">
          <PlanQueue />
          <ResourceChart />
          <ActionBoard />
        </div>
        <div className="space-y-3">
          <ReadinessTree />
          <NovaPanel />
          <CrewPanel />
        </div>
      </main>
      <SnowGround />
      <Footer />
      <Toasts />
      <DemoCaption />
      <SoundDirector />
      <FinaleOverlay />
    </StoreProvider>
  );
}
