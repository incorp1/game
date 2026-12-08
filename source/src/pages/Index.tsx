import { useState } from 'react';
import Camp from '@/game/Camp';
import Run from '@/game/Run';
import { loadProfile } from '@/game/model';

export default function Index() {
  const [profile, setProfile] = useState(loadProfile);
  const [run, setRun] = useState<null | { training: boolean; key: number }>(null);
  return (
    <div className="fixed inset-0 flex justify-center bg-[#0b0a0c]">
      <div className="relative h-full w-full max-w-[430px] overflow-hidden" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {run
          ? <Run key={run.key} profile={profile} training={run.training} onExit={(p) => { setProfile({ ...p }); setRun(null); }} />
          : <Camp profile={profile} onStart={(training) => setRun({ training, key: Date.now() })} />}
      </div>
    </div>
  );
}
