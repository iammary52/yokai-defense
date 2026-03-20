/* =============================================
   config.js - 게임 설정 & 데이터 정의
   ============================================= */
'use strict';

const CONFIG = {
  CANVAS_W: 0,      // 런타임에 설정됨
  CANVAS_H: 0,
  CELL_SIZE: 60,
  FPS: 60,

  STARTING_LIVES: 20,
  STARTING_GOLD: 200,
  TOTAL_WAVES: 20,

  WAVE_GOLD_BONUS: 250,  // 웨이브 완료 시 마력 보너스
  KILL_GOLD: { small: 8, normal: 15, large: 25, boss: 80, tengu: 12 },

  // 크리티컬 히트 확률 (기본 10%)
  CRIT_CHANCE: 0.10,
  CRIT_MULTIPLIER: 2.0,

  // 파워업 드롭 확률
  POWERUP_DROP_CHANCE: 0.08, // 8%
  POWERUP_TYPES: ['gold', 'heal', 'damage_boost'],
  POWERUP_VALUES: {
    gold: 50,        // 추가 골드
    heal: 2,         // 체력 회복
    damage_boost: 5, // 5초간 데미지 2배
  },

  // 격자 맵 정의 (1=길, 0=배치 가능, 2=시작, 3=끝)
  MAP_GRID: [
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
    [2,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,1,1,1,1,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,1,1,1,1,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0,1,1,1,3,0],
  ],
};

// ====== 타워 정의 ======
const TOWER_DEFS = {
  miko: {
    id: 'miko',
    name: '미코',
    nameFull: '성역 무녀',
    emoji: '⛩️',
    image: 'assets/miko.png',
    color: '#e74c3c',
    cost: 100,
    description: '균형잡힌 기본 수호자',
    maxLevel: 5,
    stats: [
      { damage: 28, range: 130, fireRate: 1.0, slow: 0,   aoe: 0   },
      { damage: 42, range: 145, fireRate: 1.1, slow: 0,   aoe: 0   },
      { damage: 60, range: 160, fireRate: 1.2, slow: 0.1, aoe: 0   },
      { damage: 85, range: 175, fireRate: 1.3, slow: 0.1, aoe: 40  },
      { damage: 130,range: 200, fireRate: 1.5, slow: 0.2, aoe: 60  },
    ],
    upgradeCosts: [80, 130, 200, 320],
    projColor: '#e74c3c',
    projSize: 7,
  },
  samurai: {
    id: 'samurai',
    name: '사무라이',
    nameFull: '강철 무사',
    emoji: '⚔️',
    image: 'assets/samurai.png',
    color: '#e67e22',
    cost: 150,
    description: '강력한 근거리 수호자',
    maxLevel: 5,
    stats: [
      { damage: 65,  range: 90,  fireRate: 0.7, slow: 0,   aoe: 0   },
      { damage: 100, range: 100, fireRate: 0.75,slow: 0,   aoe: 0   },
      { damage: 145, range: 110, fireRate: 0.8, slow: 0,   aoe: 50  },
      { damage: 200, range: 120, fireRate: 0.85,slow: 0,   aoe: 70  },
      { damage: 300, range: 135, fireRate: 1.0, slow: 0,   aoe: 90  },
    ],
    upgradeCosts: [120, 190, 290, 450],
    projColor: '#e67e22',
    projSize: 10,
  },
  ninja: {
    id: 'ninja',
    name: '닌자',
    nameFull: '그림자 인법자',
    emoji: '🌟',
    image: 'assets/ninja.png',
    color: '#9b59b6',
    cost: 130,
    description: '빠른 다중 표적 공격자',
    maxLevel: 5,
    stats: [
      { damage: 18,  range: 120, fireRate: 2.5, slow: 0,    aoe: 0,  multiShot: 1 },
      { damage: 27,  range: 130, fireRate: 2.8, slow: 0,    aoe: 0,  multiShot: 2 },
      { damage: 38,  range: 140, fireRate: 3.0, slow: 0.1,  aoe: 0,  multiShot: 2 },
      { damage: 55,  range: 155, fireRate: 3.2, slow: 0.1,  aoe: 0,  multiShot: 3 },
      { damage: 80,  range: 170, fireRate: 3.5, slow: 0.15, aoe: 0,  multiShot: 3 },
    ],
    upgradeCosts: [100, 160, 250, 380],
    projColor: '#9b59b6',
    projSize: 5,
  },
  onmyoji: {
    id: 'onmyoji',
    name: '음양사',
    nameFull: '결계 술사',
    emoji: '🔮',
    image: 'assets/onmyoji.png',
    color: '#3498db',
    cost: 200,
    description: '광역 마법 + 감속 효과',
    maxLevel: 5,
    stats: [
      { damage: 35,  range: 150, fireRate: 0.6, slow: 0.35, aoe: 70  },
      { damage: 55,  range: 165, fireRate: 0.65,slow: 0.4,  aoe: 85  },
      { damage: 80,  range: 180, fireRate: 0.7, slow: 0.45, aoe: 100 },
      { damage: 115, range: 200, fireRate: 0.75,slow: 0.5,  aoe: 120 },
      { damage: 170, range: 220, fireRate: 0.85,slow: 0.6,  aoe: 150 },
    ],
    upgradeCosts: [160, 250, 380, 580],
    projColor: '#3498db',
    projSize: 12,
  },
  kitsune: {
    id: 'kitsune',
    name: '키츠네',
    nameFull: '신비의 여우',
    emoji: '🦊',
    image: 'assets/kitsune.png',
    color: '#e056a0',
    cost: 180,
    description: '주변 타워 강화 + 독 공격',
    maxLevel: 5,
    stats: [
      { damage: 22,  range: 140, fireRate: 0.8, slow: 0.15, aoe: 0,  buff: 0.10 },
      { damage: 35,  range: 155, fireRate: 0.9, slow: 0.2,  aoe: 0,  buff: 0.15 },
      { damage: 50,  range: 165, fireRate: 1.0, slow: 0.25, aoe: 40, buff: 0.20 },
      { damage: 72,  range: 180, fireRate: 1.1, slow: 0.3,  aoe: 55, buff: 0.25 },
      { damage: 110, range: 200, fireRate: 1.2, slow: 0.35, aoe: 70, buff: 0.30 },
    ],
    upgradeCosts: [140, 220, 340, 520],
    projColor: '#e056a0',
    projSize: 8,
  },
};

// ====== 적 정의 ======
const ENEMY_DEFS = {
  small: {
    id: 'small', name: '코오니', emoji: '🔴',
    color: '#ff6b6b', outlineColor: '#c0392b',
    baseHP: 60, baseSpeed: 2.8, reward: 8,
    size: 14, type: 'small',
    hpScale: 1.18,
  },
  normal: {
    id: 'normal', name: '오니', emoji: '🟠',
    color: '#fd9644', outlineColor: '#d35400',
    baseHP: 180, baseSpeed: 1.9, reward: 15,
    size: 18, type: 'normal',
    hpScale: 1.20,
  },
  tengu: {
    id: 'tengu', name: '텐구', emoji: '🦅',
    color: '#1abc9c', outlineColor: '#16a085',
    baseHP: 90, baseSpeed: 3.5, reward: 12,
    size: 16, type: 'tengu',
    hpScale: 1.18,
  },
  large: {
    id: 'large', name: '오오오니', emoji: '🟣',
    color: '#a29bfe', outlineColor: '#6c5ce7',
    baseHP: 480, baseSpeed: 1.1, reward: 25,
    size: 25, type: 'large',
    hpScale: 1.22,
  },
  boss: {
    id: 'boss', name: '보스 오니', emoji: '🟡',
    color: '#ffd700', outlineColor: '#8B6914',
    baseHP: 1800, baseSpeed: 0.85, reward: 80,
    size: 34, type: 'boss',
    hpScale: 1.25,
  },
};

// ====== 웨이브 구성 ======
function buildWaves() {
  const W = [];
  const compositions = [
    // wave 1
    [{ type:'small', count:8, interval:1.2 }],
    // wave 2
    [{ type:'small', count:12, interval:1.0 }, { type:'normal', count:3, interval:2.0 }],
    // wave 3 - 텐구 첫 등장
    [{ type:'normal', count:6, interval:1.5 }, { type:'tengu', count:4, interval:1.0 }],
    // wave 4
    [{ type:'small', count:15, interval:0.8 }, { type:'normal', count:5, interval:1.8 }],
    // wave 5 - 첫 보스
    [{ type:'normal', count:6, interval:1.5 }, { type:'boss', count:1, interval:0 }],
    // wave 6 - 텐구 러시
    [{ type:'tengu', count:10, interval:0.7 }, { type:'normal', count:6, interval:1.5 }],
    // wave 7
    [{ type:'large', count:6, interval:2.0 }],
    // wave 8
    [{ type:'small', count:18, interval:0.7 }, { type:'tengu', count:6, interval:0.8 }, { type:'large', count:3, interval:2.5 }],
    // wave 9
    [{ type:'normal', count:12, interval:1.0 }, { type:'large', count:5, interval:2.0 }],
    // wave 10 - 보스
    [{ type:'normal', count:8, interval:1.2 }, { type:'tengu', count:5, interval:0.9 }, { type:'boss', count:2, interval:5.0 }],
    // wave 11
    [{ type:'small', count:25, interval:0.5 }, { type:'normal', count:10, interval:1.0 }],
    // wave 12
    [{ type:'large', count:8, interval:2.0 }, { type:'tengu', count:8, interval:0.7 }],
    // wave 13
    [{ type:'small', count:30, interval:0.4 }, { type:'large', count:6, interval:2.0 }],
    // wave 14
    [{ type:'normal', count:15, interval:0.8 }, { type:'tengu', count:10, interval:0.6 }, { type:'large', count:6, interval:1.8 }],
    // wave 15 - 보스
    [{ type:'normal', count:10, interval:1.0 }, { type:'boss', count:3, interval:4.0 }],
    // wave 16
    [{ type:'small', count:35, interval:0.35 }, { type:'tengu', count:12, interval:0.5 }],
    // wave 17
    [{ type:'large', count:12, interval:1.5 }, { type:'normal', count:15, interval:0.8 }],
    // wave 18
    [{ type:'small', count:30, interval:0.4 }, { type:'large', count:10, interval:1.8 }, { type:'boss', count:1, interval:0 }],
    // wave 19
    [{ type:'normal', count:20, interval:0.6 }, { type:'tengu', count:15, interval:0.4 }, { type:'large', count:8, interval:1.5 }],
    // wave 20 - 최종
    [{ type:'normal', count:15, interval:0.7 }, { type:'large', count:10, interval:1.5 }, { type:'boss', count:4, interval:3.0 }],
  ];
  compositions.forEach((comp, i) => W.push({ wave: i+1, groups: comp }));
  return W;
}

const WAVES = buildWaves();
