// Character classes, passive modifiers, unlock logic, and localStorage persistence.

const SAVE_KEY = 'cinderline_save_v1';

export const CLASS_DEFS = {
  doctor: {
    id: 'doctor',
    name: 'The Plague Doctor',
    shortName: 'Plague Doctor',
    badge: '✚',
    unlockedByDefault: true,
    unlockText: 'Unlocked by Default',
    gearList: ['Surgical Bone-Saw', '3× Laudanum Tonics', 'Plague Mask'],
    passiveName: 'Field Surgeon',
    passiveDesc:
      'Healing tonics restore +50% HP, apply faster, splash 50% healing to nearby crew, and revive/heal AI crewmates at half cost.',
    startingHotbar: [
      { defId: 'bone_saw' },
      { defId: 'laudanum_tonic', count: 3 },
    ],
    startingSack: [],
    startingAmmo: { pistol: 0, rifle: 0, shell: 0 },
    hasHeadlamp: false,
    hasPocketWatch: false,
    hasWantedLedger: false,
    maxHp: 100,
    healMult: 1.5,
    healSpeedMult: 1.4,
    crewCostMult: 0.5,
    fuelYieldMult: 1.0,
    staggerMult: 1.0,
    trainSpeedMult: 1.0,
    fuelBurnMult: 1.0,
    weldDurabilityMult: 1.0,
    bountyCashMult: 1.0,
    headshotBonusMult: 1.0,
    fireImmune: false,
    burnDamageMult: 1.0,
    bleedImmune: false,
    coalHeals: false,
    isUnlocked: () => true,
    progressText: () => 'Available for Deployment',
  },

  miner: {
    id: 'miner',
    name: 'The Deep-Shaft Miner',
    shortName: 'Deep-Shaft Miner',
    badge: '⛏',
    unlockedByDefault: true,
    unlockText: 'Unlocked by Default',
    gearList: ['Heavy Iron Pickaxe', 'Brass Headlamp [L]', '2× Sticks of Dynamite'],
    passiveName: 'Coal Prospector',
    passiveDesc:
      'Coal & ore pickups yield +35% more boiler fuel, melee swings deal +50% stagger, and Pickaxe shatters ore veins rapidly.',
    startingHotbar: [
      { defId: 'iron_pickaxe' },
      { defId: 'dynamite', count: 2 },
    ],
    startingSack: [],
    startingAmmo: { pistol: 0, rifle: 0, shell: 0 },
    hasHeadlamp: true,
    hasPocketWatch: false,
    hasWantedLedger: false,
    maxHp: 105,
    healMult: 1.0,
    healSpeedMult: 1.0,
    crewCostMult: 1.0,
    fuelYieldMult: 1.35,
    staggerMult: 1.5,
    trainSpeedMult: 1.0,
    fuelBurnMult: 1.0,
    weldDurabilityMult: 1.0,
    bountyCashMult: 1.0,
    headshotBonusMult: 1.0,
    fireImmune: false,
    burnDamageMult: 1.0,
    bleedImmune: false,
    coalHeals: false,
    isUnlocked: () => true,
    progressText: () => 'Available for Deployment',
  },

  conductor: {
    id: 'conductor',
    name: 'The Ironclad Conductor',
    shortName: 'Ironclad Conductor',
    badge: '⚙',
    unlockedByDefault: false,
    unlockText: 'Unlock: Reach 20,000m in a single run',
    gearList: ['Ironclad Spanner Wrench', 'Brass Pocket Watch', '2× High-Grade Coal Briquettes'],
    passiveName: 'Master Engineer',
    passiveDesc:
      'Train top speed +15%, boiler fuel consumption -20%, and all welded fortifications gain 2× durability.',
    startingHotbar: [
      { defId: 'heavy_wrench' },
    ],
    startingSack: [
      { defId: 'coal_briquette' },
      { defId: 'coal_briquette' },
    ],
    startingAmmo: { pistol: 0, rifle: 0, shell: 0 },
    hasHeadlamp: false,
    hasPocketWatch: true,
    hasWantedLedger: false,
    maxHp: 100,
    healMult: 1.0,
    healSpeedMult: 1.0,
    crewCostMult: 1.0,
    fuelYieldMult: 1.0,
    staggerMult: 1.0,
    trainSpeedMult: 1.15,
    fuelBurnMult: 0.8,
    weldDurabilityMult: 2.0,
    bountyCashMult: 1.0,
    headshotBonusMult: 1.0,
    fireImmune: false,
    burnDamageMult: 1.0,
    bleedImmune: false,
    coalHeals: false,
    isUnlocked: (save) => save.debugUnlockAll || save.bestDistance >= 20000,
    progressText: (save) =>
      save.debugUnlockAll || save.bestDistance >= 20000
        ? 'Unlocked'
        : `Best Distance: ${Math.floor(save.bestDistance).toLocaleString()}m / 20,000m`,
  },

  bounty_hunter: {
    id: 'bounty_hunter',
    name: 'The Bounty Hunter',
    shortName: 'Bounty Hunter',
    badge: '⌖',
    unlockedByDefault: false,
    unlockText: 'Unlock: Smelt $1,500 in enemy bounties',
    gearList: ['Clockwork Six-Shooter', '24 Pistol Rounds', 'Wanted Ledger (HUD Bounties)'],
    passiveName: 'Blood Money',
    passiveDesc:
      'Enemy corpses & bounty heads sell for +30% extra cash at Trading Posts; +15% headshot damage.',
    startingHotbar: [
      { defId: 'revolver', mag: 6 },
    ],
    startingSack: [],
    startingAmmo: { pistol: 24, rifle: 0, shell: 0 },
    hasHeadlamp: false,
    hasPocketWatch: false,
    hasWantedLedger: true,
    maxHp: 100,
    healMult: 1.0,
    healSpeedMult: 1.0,
    crewCostMult: 1.0,
    fuelYieldMult: 1.0,
    staggerMult: 1.0,
    trainSpeedMult: 1.0,
    fuelBurnMult: 1.0,
    weldDurabilityMult: 1.0,
    bountyCashMult: 1.3,
    headshotBonusMult: 1.15,
    fireImmune: false,
    burnDamageMult: 1.0,
    bleedImmune: false,
    coalHeals: false,
    isUnlocked: (save) => save.debugUnlockAll || save.totalBountiesSold >= 1500,
    progressText: (save) =>
      save.debugUnlockAll || save.totalBountiesSold >= 1500
        ? 'Unlocked'
        : `Bounties Sold: $${Math.floor(save.totalBountiesSold).toLocaleString()} / $1,500`,
  },

  alchemist: {
    id: 'alchemist',
    name: 'The Alchemist / Arsonist',
    shortName: 'Alchemist',
    badge: '🜂',
    unlockedByDefault: false,
    unlockText: 'Unlock: Survive a Blood Eclipse Night',
    gearList: ['Pressurized Oil Lantern', '3× Alchemical Firebombs', 'Insulated Coat'],
    passiveName: 'Pyromaniac',
    passiveDesc:
      'Immune to fire damage; burning enemies take 2× burn damage and drop extra Cinder Ash-Fuel on death.',
    startingHotbar: [
      { defId: 'firebomb', count: 3 },
      { defId: 'bone_saw' },
    ],
    startingSack: [
      { defId: 'oil_lantern' },
    ],
    startingAmmo: { pistol: 0, rifle: 0, shell: 0 },
    hasHeadlamp: false,
    hasPocketWatch: false,
    hasWantedLedger: false,
    maxHp: 100,
    healMult: 1.0,
    healSpeedMult: 1.0,
    crewCostMult: 1.0,
    fuelYieldMult: 1.0,
    staggerMult: 1.0,
    trainSpeedMult: 1.0,
    fuelBurnMult: 1.0,
    weldDurabilityMult: 1.0,
    bountyCashMult: 1.0,
    headshotBonusMult: 1.0,
    fireImmune: true,
    burnDamageMult: 2.0,
    bleedImmune: false,
    coalHeals: false,
    isUnlocked: (save) => save.debugUnlockAll || save.survivedBloodMoon,
    progressText: (save) =>
      save.debugUnlockAll || save.survivedBloodMoon
        ? 'Unlocked'
        : 'Survive 1 Blood Eclipse Night until dawn',
  },

  automaton: {
    id: 'automaton',
    name: 'The Clockwork Automaton',
    shortName: 'Automaton',
    badge: '⛭',
    unlockedByDefault: false,
    unlockText: 'Unlock: Complete a full 80,000m Run',
    gearList: ['Steam-Powered Gauntlets', 'Integrated Boiler Core', 'Coal & Wrench Self-Repair'],
    passiveName: 'Steam-Forged Chassis',
    passiveDesc:
      '150 Max HP (+50%) and immune to poison/bleed. Cannot drink tonics — heals +35 HP by consuming Coal or using a Heavy Wrench.',
    startingHotbar: [
      { defId: 'steam_gauntlets' },
      { defId: 'heavy_wrench' },
    ],
    startingSack: [
      { defId: 'coal_chunk' },
    ],
    startingAmmo: { pistol: 0, rifle: 0, shell: 0 },
    hasHeadlamp: true,
    hasPocketWatch: false,
    hasWantedLedger: false,
    maxHp: 150,
    healMult: 1.0,
    healSpeedMult: 1.0,
    crewCostMult: 1.0,
    fuelYieldMult: 1.0,
    staggerMult: 1.2,
    trainSpeedMult: 1.0,
    fuelBurnMult: 1.0,
    weldDurabilityMult: 1.0,
    bountyCashMult: 1.0,
    headshotBonusMult: 1.0,
    fireImmune: false,
    burnDamageMult: 1.0,
    bleedImmune: true,
    coalHeals: true,
    isUnlocked: (save) => save.debugUnlockAll || save.completedRuns >= 1,
    progressText: (save) =>
      save.debugUnlockAll || save.completedRuns >= 1
        ? 'Unlocked'
        : `80km Runs Completed: ${save.completedRuns} / 1`,
  },
};

export const CLASS_ORDER = [
  'doctor',
  'miner',
  'conductor',
  'bounty_hunter',
  'alchemist',
  'automaton',
];

export function defaultSaveData() {
  return {
    selectedClass: 'doctor',
    bestDistance: 0,
    totalBountiesSold: 0,
    survivedBloodMoon: false,
    completedRuns: 0,
    totalRuns: 0,
    totalKills: 0,
    totalCashEarned: 0,
    debugUnlockAll: false,
  };
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSaveData();
    const parsed = JSON.parse(raw);
    const merged = { ...defaultSaveData(), ...parsed };
    if (!CLASS_DEFS[merged.selectedClass]) merged.selectedClass = 'doctor';
    return merged;
  } catch {
    return defaultSaveData();
  }
}

export function persistSaveData(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUnlockedSet(save) {
  const set = new Set();
  for (const id of CLASS_ORDER) {
    if (CLASS_DEFS[id].isUnlocked(save)) set.add(id);
  }
  return set;
}

export function checkNewUnlocks(save, previouslyUnlockedSet) {
  const newlyUnlocked = [];
  for (const id of CLASS_ORDER) {
    const cls = CLASS_DEFS[id];
    if (!previouslyUnlockedSet.has(id) && cls.isUnlocked(save)) {
      previouslyUnlockedSet.add(id);
      newlyUnlocked.push(cls);
    }
  }
  return newlyUnlocked;
}
