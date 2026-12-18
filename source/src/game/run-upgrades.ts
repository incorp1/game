export const INSPIRE_SECONDS = 3;
export const RUN_UPGRADES = [
  { id: 'attackMajor', name: 'Усиление атаки', desc: '+15% к атаке.', rarity: 'rare', role: 'attack', icon: 0 },
  { id: 'attackMinor', name: 'Малое усиление атаки', desc: '+7% к атаке.', rarity: 'common', role: 'attack', icon: 0 },
  { id: 'criticalMaster', name: 'Мастер критов', desc: '+10 п. п. к шансу крита и +0,30 к множителю критического урона.', rarity: 'rare', role: 'attack', icon: 6 },
  { id: 'criticalMinor', name: 'Малый мастер критов', desc: '+5 п. п. к шансу крита и +0,15 к множителю критического урона.', rarity: 'common', role: 'attack', icon: 6 },
  { id: 'speedMajor', name: 'Усиление скорострельности', desc: '+10% к скорости атаки.', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'speedMinor', name: 'Малое усиление скорострельности', desc: '+5% к скорости атаки.', rarity: 'common', role: 'attack', icon: 4 },
  { id: 'inspire', name: 'Вдохновение', desc: `После победы над врагом скорость атаки +25% на ${INSPIRE_SECONDS} с. Повторные победы не продлевают эффект.`, rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'dodgeMaster', name: 'Мастер уклонения', desc: '+8 п. п. к уклонению до общего предела.', rarity: 'rare', role: 'defense', icon: 7 },
  { id: 'hermesShoes', name: 'Сандалии Гермеса', desc: '+10% к скорости бега и +4 п. п. к уклонению. Предел скорости бега +25%.', rarity: 'rare', role: 'utility', icon: 3 },
  { id: 'criticalAura', name: 'Аура крита', desc: 'Каждые 8 с: +25 п. п. к шансу крита на 2 с.', rarity: 'rare', role: 'attack', icon: 6 },
  { id: 'speedAura', name: 'Аура скорости', desc: 'Каждые 8 с: +35% к скорости атаки на 2 с.', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'dodgeHalo', name: 'Ореол уклонения', desc: 'Каждые 8 с: +18 п. п. к уклонению на 2 с до общего предела.', rarity: 'rare', role: 'defense', icon: 2 },
  { id: 'runRage', name: 'Ярость', desc: 'До +40% к атаке: бонус растёт пропорционально потерянному здоровью.', rarity: 'rare', role: 'attack', icon: 0 },
  { id: 'runFury', name: 'Неистовство', desc: 'До +35% к скорости атаки: бонус растёт пропорционально потерянному здоровью.', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'agility', name: 'Проворство', desc: 'До +15 п. п. к уклонению пропорционально потерянному здоровью, до общего предела.', rarity: 'rare', role: 'defense', icon: 3 },
  { id: 'satisfaction', name: 'Удовлетворение', desc: 'При выборе восстанавливает 30% максимального здоровья.', rarity: 'common', role: 'defense', icon: 12 },
  { id: 'throughWall', name: 'Сквозь стены', desc: 'Можно идти через преграды, но не выходить с арены. Стрельба изнутри преград недоступна.', rarity: 'epic', role: 'utility', icon: 9 },
  { id: 'slowProjectile', name: 'Медленные снаряды', desc: 'Летящие вражеские снаряды на 25% медленнее.', rarity: 'rare', role: 'defense', icon: 2 },
  { id: 'priceOfPower', name: 'Цена силы', desc: '+25% к атаке, −20% к максимальному здоровью при выборе.', rarity: 'epic', role: 'attack', icon: 15 },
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
