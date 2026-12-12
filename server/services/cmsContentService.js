const mongoose = require('mongoose');
const CmsChapter = require('../modules/CmsChapter');
const CmsNpc = require('../modules/CmsNpc');
const CmsScenario = require('../modules/CmsScenario');
const Word = require('../modules/Word');
const { CHAPTERS } = require('../config/chapters');
const { HOTEL_SCENE_WORDS, getSceneWordBank } = require('../config/sceneVocabularies');
const defaultNpcProfiles = require('../test-new-model/data/npcProfiles.json');
const defaultScenarioGraph = require('../test-new-model/data/scenarioGraph.json');

const DEFAULT_CHAPTER_SEEDS = [
  {
    chapterId: 'A',
    name: '希尔顿酒店 · 午夜预订危机',
    shortName: '酒店场景',
    category: 'travel',
    categoryLabel: '旅行出行',
    scenario: 'hotel',
    scenarioLabel: 'Hotel Mission',
    description: '深夜抵达前台核对订单、确认押金条款，并礼貌争取行政套房升级。',
    storyTitle: 'Arthur Boss 实战：消失的预订单',
    avgScenarioId: 'scenario_hotel_01',
    bossName: 'Arthur',
    bossRole: '希尔顿前台主管 · 严谨看重礼节与凭证',
    bossAvatar: '🛎️',
    color: '#4A90E2',
    previewVocabulary: ['reservation', 'confirmation', 'complimentary', 'upgrade', 'concierge', 'deposit', 'refundable'],
    aiPrompt: CHAPTERS.A?.aiPrompt || '你是一个专业的酒店前台工作人员，请用英语与客人进行对话。',
    sortOrder: 1,
    status: 'published'
  },
  {
    chapterId: 'B',
    name: '米其林星级晚宴 · 商务接待',
    shortName: '餐厅场景',
    category: 'food',
    categoryLabel: '餐饮购物',
    scenario: 'restaurant',
    scenarioLabel: 'Restaurant Mission',
    description: '应对重要外宾招待，完成点餐推荐、忌口确认与分单结账沟通。',
    storyTitle: '餐厅服务员角色挑战',
    avgScenarioId: 'scenario_restaurant_01',
    bossName: 'Elena',
    bossRole: '餐厅高级领班 · 挑剔细节与节奏',
    bossAvatar: '🍷',
    color: '#F5A623',
    previewVocabulary: ['menu', 'order', 'appetizer', 'dessert', 'bill'],
    aiPrompt: CHAPTERS.B?.aiPrompt || '你是一个友好的餐厅服务员，请用英语为客人提供服务。',
    sortOrder: 2,
    status: 'published'
  }
];

const cache = {
  chapters: null,
  npcs: null,
  scenarios: null,
  wordsByChapter: new Map(),
  seeded: {
    chapters: false,
    npcs: false,
    scenarios: false,
    words: false
  }
};

function invalidateCache() {
  cache.chapters = null;
  cache.npcs = null;
  cache.scenarios = null;
  cache.wordsByChapter.clear();
}

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

async function ensureChaptersSeeded() {
  if (!isDbReady() || cache.seeded.chapters) return;
  const count = await CmsChapter.countDocuments();
  if (count === 0) {
    await CmsChapter.insertMany(DEFAULT_CHAPTER_SEEDS);
    // 首次接入 CMS 时顺带补全场景词库（避免老库只有部分词）
    await seedDefaultSceneWords();
  }
  cache.seeded.chapters = true;
}

async function seedDefaultSceneWords() {
  if (!isDbReady()) return;
  for (let idx = 0; idx < HOTEL_SCENE_WORDS.length; idx++) {
    const item = HOTEL_SCENE_WORDS[idx];
    const wordLower = String(item.word || '').trim().toLowerCase();
    if (!wordLower) continue;
    const existing = await Word.findOne({ word: wordLower, chapter: 'A' });
    if (!existing) {
      await Word.create({
        word: wordLower,
        chineseMeaning: item.mean || '',
        phonetics: item.phonetic_symbol ? [{ text: item.phonetic_symbol, audio: '' }] : [],
        meanings: [
          {
            partOfSpeech: item.partOfSpeech || 'noun',
            definitions: [
              {
                definition: item.mean || '',
                example: item.example || ''
              }
            ]
          }
        ],
        chapter: 'A',
        scenario: item.scenario || 'hotel',
        example: item.example || '',
        combatRole: item.combatRole || 'domain_chunk',
        sortOrder: idx + 1,
        source: 'scene_bank'
      });
    } else {
      let dirty = false;
      if (!existing.chineseMeaning && item.mean) {
        existing.chineseMeaning = item.mean;
        dirty = true;
      }
      if (!existing.example && item.example) {
        existing.example = item.example;
        dirty = true;
      }
      if (!existing.combatRole && item.combatRole) {
        existing.combatRole = item.combatRole;
        dirty = true;
      }
      if (!existing.sortOrder) {
        existing.sortOrder = idx + 1;
        dirty = true;
      }
      if (!existing.source) {
        existing.source = 'scene_bank';
        dirty = true;
      }
      if (dirty) await existing.save();
    }
  }
  cache.seeded.words = true;
}

async function ensureSceneWordsSeeded() {
  if (!isDbReady() || cache.seeded.words) return;
  const count = await Word.countDocuments({ chapter: 'A', source: 'scene_bank' });
  if (count === 0) {
    await seedDefaultSceneWords();
  }
  cache.seeded.words = true;
}

async function ensureNpcsSeeded() {
  if (!isDbReady() || cache.seeded.npcs) return;
  const count = await CmsNpc.countDocuments();
  if (count === 0) {
    const docs = Object.values(defaultNpcProfiles).map((npc) => ({
      npcId: String(npc.npcId).toLowerCase(),
      name: npc.name,
      title: npc.title || '',
      age: npc.age || 30,
      ttsVoice: npc.ttsVoice || 'Charon',
      persona: npc.persona || '',
      tonePreference: npc.tonePreference || '',
      tabooTone: npc.tabooTone || '',
      avatarEmoji: npc.npcId === 'arthur' ? '👔' : '☕',
      avatarAssets: npc.avatarAssets || {},
      status: 'active'
    }));
    if (docs.length > 0) {
      await CmsNpc.insertMany(docs);
    }
  }
  cache.seeded.npcs = true;
}

async function ensureScenariosSeeded() {
  if (!isDbReady() || cache.seeded.scenarios) return;
  const count = await CmsScenario.countDocuments();
  if (count === 0) {
    const docs = Object.values(defaultScenarioGraph).map((sc) => ({
      scenarioId: sc.scenarioId,
      title: sc.title,
      chapter: sc.scenarioId === 'scenario_hotel_01' ? 'A' : 'B',
      npcId: String(sc.npcId || 'arthur').toLowerCase(),
      sceneVisual: sc.sceneVisual || {},
      dramaticContext: sc.dramaticContext || {},
      openingLine: sc.openingLine || '',
      objectiveDescription: sc.objectiveDescription || '',
      inventoryWeapons: sc.inventoryWeapons || [],
      tacticalRounds: sc.tacticalRounds || [],
      smartSnapMatrix: sc.smartSnapMatrix || {},
      ngPlusTwists: sc.ngPlusTwists || [],
      climaxThresholdRound: sc.climaxThresholdRound || 2,
      endings: sc.endings || {},
      status: 'published'
    }));
    if (docs.length > 0) {
      await CmsScenario.insertMany(docs);
    }
  }
  cache.seeded.scenarios = true;
}

async function listChapters({ includeDraft = false } = {}) {
  if (!isDbReady()) {
    return DEFAULT_CHAPTER_SEEDS.filter(c => includeDraft || c.status === 'published');
  }
  await ensureChaptersSeeded();
  if (!cache.chapters) {
    cache.chapters = await CmsChapter.find({}).sort({ sortOrder: 1, chapterId: 1 }).lean();
  }
  return includeDraft
    ? cache.chapters
    : cache.chapters.filter(c => c.status === 'published');
}

async function getChapterById(chapterId, { includeDraft = false } = {}) {
  const upper = String(chapterId || '').trim().toUpperCase();
  if (!upper) return null;
  const chapters = await listChapters({ includeDraft });
  return chapters.find(c => c.chapterId === upper) || null;
}

async function getChapterMap({ includeDraft = false } = {}) {
  const chapters = await listChapters({ includeDraft });
  return chapters.reduce((acc, ch) => {
    acc[ch.chapterId] = ch;
    return acc;
  }, {});
}

async function listNpcs({ includeDisabled = false } = {}) {
  if (!isDbReady()) {
    return Object.values(defaultNpcProfiles);
  }
  await ensureNpcsSeeded();
  if (!cache.npcs) {
    cache.npcs = await CmsNpc.find({}).sort({ npcId: 1 }).lean();
  }
  return includeDisabled
    ? cache.npcs
    : cache.npcs.filter(n => n.status !== 'disabled');
}

async function getNpcMap({ includeDisabled = false } = {}) {
  const npcs = await listNpcs({ includeDisabled });
  const map = {};
  npcs.forEach(n => {
    map[n.npcId] = n;
  });
  return Object.keys(map).length > 0 ? map : { ...defaultNpcProfiles };
}

async function listScenarios({ includeDraft = false } = {}) {
  if (!isDbReady()) {
    return Object.values(defaultScenarioGraph);
  }
  await ensureScenariosSeeded();
  if (!cache.scenarios) {
    cache.scenarios = await CmsScenario.find({}).sort({ chapter: 1, scenarioId: 1 }).lean();
  }
  return includeDraft
    ? cache.scenarios
    : cache.scenarios.filter(s => s.status === 'published');
}

async function getScenarioMap({ includeDraft = false } = {}) {
  const scenarios = await listScenarios({ includeDraft });
  const map = {};
  scenarios.forEach(s => {
    map[s.scenarioId] = s;
  });
  return Object.keys(map).length > 0 ? map : { ...defaultScenarioGraph };
}

function mapWordDocToSceneItem(doc) {
  const def = doc.meanings?.[0]?.definitions?.[0] || {};
  return {
    _id: doc._id ? String(doc._id) : undefined,
    word: String(doc.word || '').trim().toLowerCase(),
    mean: doc.chineseMeaning || def.definition || '',
    phonetic_symbol: doc.phonetics?.[0]?.text || '',
    partOfSpeech: doc.meanings?.[0]?.partOfSpeech || 'noun',
    combatRole: doc.combatRole || 'domain_chunk',
    example: doc.example || def.example || '',
    chapter: String(doc.chapter || 'A').toUpperCase(),
    scenario: doc.scenario || 'hotel',
    sortOrder: doc.sortOrder || 0
  };
}

async function getChapterWordsForLearning(chapterId) {
  const upper = String(chapterId || '').trim().toUpperCase();
  if (!upper) return null;

  if (!isDbReady()) {
    return getSceneWordBank(upper);
  }

  await ensureSceneWordsSeeded();

  if (cache.wordsByChapter.has(upper)) {
    return cache.wordsByChapter.get(upper);
  }

  const docs = await Word.find({ chapter: upper })
    .sort({ sortOrder: 1, createTime: 1, _id: 1 })
    .lean();

  if (docs.length > 0) {
    const mapped = docs.map(mapWordDocToSceneItem);
    cache.wordsByChapter.set(upper, mapped);
    return mapped;
  }

  const staticBank = getSceneWordBank(upper);
  return staticBank || null;
}

module.exports = {
  invalidateCache,
  ensureChaptersSeeded,
  ensureNpcsSeeded,
  ensureScenariosSeeded,
  ensureSceneWordsSeeded,
  listChapters,
  getChapterById,
  getChapterMap,
  listNpcs,
  getNpcMap,
  listScenarios,
  getScenarioMap,
  getChapterWordsForLearning,
  mapWordDocToSceneItem
};
