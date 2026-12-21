import { useEffect, useState } from 'react';
import { initPwa } from '@/game/pwa';
import Camp from '@/game/Camp';
import Run from '@/game/Run';
import type { RunRoute } from '@/game/difficulty';
import { loadProfile, saveProfile, type Profile } from '@/game/model';

export default function Index() {
  const [profile, setProfile] = useState(loadProfile);
  const [run, setRun] = useState<null | { training: boolean; resume: boolean; horizon?: number; route?: RunRoute; key: number }>(null);
  useEffect(() => { if (import.meta.env.PROD) initPwa(); }, []);
  const [failed, setFailed] = useState<Profile | null>(null);
  const [copy, setCopy] = useState(false);
  useEffect(() => {
    const report = (event:Event) => {
      const value = (event as CustomEvent<Profile | null>).detail;
      setFailed(value); if (!value) setCopy(false);
    };
    window.addEventListener('profile-write', report);
    return () => window.removeEventListener('profile-write', report);
  }, []);
  return (
    <div className="game-viewport fixed inset-0 flex justify-center bg-[#0b0a0c]">
      <div className="relative w-full max-w-[430px] overflow-hidden" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: run ? 'env(safe-area-inset-bottom)' : 0 }}>
        {run
          ? <Run key={run.key} profile={profile} training={run.training} trainingHorizon={run.horizon} trainingRoute={run.route} onTrain={(horizon, route) => setRun({ route, training: true, resume: false, horizon, key: run.key + 1 })} resume={run.resume ? profile.run : null} onExit={(p) => { setProfile({ ...p }); setRun(null); }} />
          : <Camp profile={profile} onStart={(training, resume = false, horizon) => setRun({ training, resume, horizon, key: Date.now() })} />}
      </div>
      {failed && <section role="alert" className="fixed inset-x-2 bottom-2 z-[9999] mx-auto max-w-sm rounded-lg border border-amber-500 bg-[#211c19] p-3 text-sm text-white">
        Прогресс не записан. Освободи место или скопируй профиль до выхода.
        <div className="mt-2 flex gap-2"><button className="btn-primary" onClick={()=>saveProfile(failed)}>Повторить</button>
        <button className="btn-sec" onClick={()=>setCopy(true)}>Экспорт</button></div>
        {copy && <textarea aria-label="Копия профиля" readOnly onFocus={e=>e.target.select()} className="mt-2 w-full text-black" value={JSON.stringify(failed)}/>}
      </section>}
    </div>
  );
}
