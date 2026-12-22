export const INSPIRE_SECONDS = 3;
export const RUN_UPGRADES = [
  { id: 'attackMajor', name: 'Усиление атаки', desc: 'Атака +15%', rarity: 'rare', role: 'attack', icon: 0 },
  { id: 'attackMinor', name: 'Острый наконечник', desc: 'Атака +7%', rarity: 'common', role: 'attack', icon: 0 },
  { id: 'criticalMaster', name: 'Мастер критов', desc: 'Шанс крита +10 п. п. · Множитель +0,30', rarity: 'rare', role: 'attack', icon: 6 },
  { id: 'criticalMinor', name: 'Точный удар', desc: 'Шанс крита +5 п. п. · Множитель +0,15', rarity: 'common', role: 'attack', icon: 6 },
  { id: 'speedMajor', name: 'Быстрый залп', desc: 'Темп стрельбы +10%', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'speedMinor', name: 'Темп', desc: 'Темп стрельбы +5%', rarity: 'common', role: 'attack', icon: 4 },
  { id: 'inspire', name: 'Вдохновение', desc: 'Убийство: темп +25% на 3 с. Не продлевается.', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'dodgeMaster', name: 'Мастер уклонения', desc: 'Уворот +8 п. п. · После уворота залп +45%', rarity: 'rare', role: 'defense', icon: 7 },
  { id: 'hermesShoes', name: 'Сандалии Гермеса', desc: 'Бег +10% (лимит +25%) · Уворот +4 п. п.', rarity: 'rare', role: 'utility', icon: 3 },
  { id: 'criticalAura', name: 'Аура крита', desc: 'Шанс крита +25 п. п. на 2 с каждые 8 с', rarity: 'rare', role: 'attack', icon: 6 },
  { id: 'speedAura', name: 'Аура скорости', desc: 'Темп +35% на 2 с каждые 8 с', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'dodgeHalo', name: 'Ореол уклонения', desc: 'Уворот +18 п. п. на 2 с каждые 8 с', rarity: 'common', role: 'defense', icon: 2 },
  { id: 'runRage', name: 'Ярость', desc: 'Меньше HP → выше атака (до +40%)', rarity: 'epic', role: 'attack', icon: 0 },
  { id: 'runFury', name: 'Неистовство', desc: 'Меньше HP → выше темп (до +35%)', rarity: 'epic', role: 'attack', icon: 4 },
  { id: 'agility', name: 'Проворство', desc: 'Потеря HP → до +15 п. п. уворота и +12% к залпу', rarity: 'rare', role: 'defense', icon: 3 },
  { id: 'satisfaction', name: 'Глоток жизни', desc: 'Лечение 30% HP · При HP ≥75% залп +6%', rarity: 'common', role: 'defense', icon: 12 },
  { id: 'throughWall', name: 'Сквозь стены', desc: 'Проход сквозь укрытия. Внутри не стреляешь.', rarity: 'rare', role: 'utility', icon: 9 },
  { id: 'slowProjectile', name: 'Медленные снаряды', desc: 'Снаряды врагов −25% скорости · Залп из покоя (1 с) +12%', rarity: 'epic', role: 'defense', icon: 2 },
  { id: 'priceOfPower', name: 'Цена силы', desc: 'Атака +25% · Макс. HP −20%', rarity: 'rare', role: 'attack', icon: 15 },
] as const;

export const auraTimeLeft = (clock: number) => clock >= 8 ? Math.max(0, 2 - clock % 8) : 0;
export const TIMED_PERKS = ['speedAura', 'criticalAura', 'dodgeHalo', 'inspire'] as const;

export function runUpgradeBonuses(perks: ReadonlySet<string>, health: number, clock: number, inspireUntil = 0) {
  const bonus = (id: string, value: number) => perks.has(id) ? value : 0;
  const missing = 1 - Math.max(0, Math.min(1, health));
  const aura = auraTimeLeft(clock) > 0;
  return {
    attack: bonus('attackMajor', .15) + bonus('attackMinor', .07) + bonus('runRage', .4 * missing) + bonus('priceOfPower', .25),
    rate: bonus('speedMajor', .10) + bonus('speedMinor', .05) + bonus('runFury', .35 * missing) +
      (aura ? bonus('speedAura', .35) : 0) + (clock < inspireUntil ? bonus('inspire', .25) : 0),
    crit: bonus('criticalMaster', .10) + bonus('criticalMinor', .05) + (aura ? bonus('criticalAura', .25) : 0),
    critAura: aura && perks.has('criticalAura'),
    critPower: bonus('criticalMaster', .30) + bonus('criticalMinor', .15),
    dodge: bonus('dodgeMaster', .08) + bonus('hermesShoes', .04) + bonus('agility', .15 * missing) + (aura ? bonus('dodgeHalo', .18) : 0),
    move: bonus('hermesShoes', .10),
  };
}
