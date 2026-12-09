import { useEffect, useState } from 'react';
import { initPwa } from '@/game/pwa';
import Camp from '@/game/Camp';
import Run from '@/game/Run';
import { loadProfile, type Biome } from '@/game/model';

export default function Index() {
  const [profile, setProfile] = useState(loadProfile);
  const [hunt, setHunt] = useState<Biome>();
  const [run, setRun] = useState<null | { training: boolean; resume: boolean; horizon?: number; key: number }>(null);
  useEffect(() => { if (import.meta.env.PROD) initPwa(); }, []);
  return (
    <div className="fixed inset-0 flex justify-center bg-[#0b0a0c]">
      <div className="relative h-full w-full max-w-[430px] overflow-hidden" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {run
          ? <Run key={run.key} profile={profile} training={run.training} trainingHorizon={run.horizon} onTrain={(horizon) => setRun({ training: true, resume: false, horizon, key: run.key + 1 })} resume={run.resume ? profile.run : null} onExit={(p) => { setHunt(undefined); setProfile({ ...p }); setRun(null); }} onHunt={(p, biome) => { setHunt(biome); setProfile({ ...p }); setRun(null); }} />
          : <Camp profile={profile} hunt={hunt} onStart={(training, resume = false, horizon) => setRun({ training, resume, horizon, key: Date.now() })} />}
      </div>
    </div>
  );
}
