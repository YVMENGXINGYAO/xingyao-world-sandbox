'use strict';

/* ============================================================
   世界沙盘推演器 — 纯前端原型
   ============================================================ */

const STORAGE_KEY = 'worldSandbox.v1';
// v11：不规则曲线版图参数（需在使用前定义：loadState 在文件顶部即调用）
const ORGANIC = { detail: 3, amp: 11, subDefault: 1 };
// v14：人物志分组折叠状态（默认在世展开、去世折叠）
let _charGroupOpen = { alive: true, dead: false };
// v15：人物志分批渲染上限——避免人物数百时生成数 MB HTML 造成卡顿
let _charLimit = 40;
const CHAR_BATCH = 40;
const PALETTE = ['#5dd6c4', '#e8b45c', '#e0695c', '#7aa9e8', '#b98ce0', '#78c679', '#d98cb3', '#8fa3b8'];
const GENRES = ['奇幻', '科幻', '末日', '历史架空', '都市异能', '自定义'];

// 种族预设库：bonuses 为对六大属性的成长加成系数（正数为增益）
const RACE_PRESETS = {
  human:    { key: 'human',    name: '人类',   desc: '适应力极强，各方面均衡发展。',        color: '#7aa9e8', traits: '适应,多元',   bonuses: { population: 1.0, wealth: 0.6, military: 0.4, tech: 0.4, influence: 0.6, morale: 0.3 } },
  elf:      { key: 'elf',      name: '精灵',   desc: '长寿而聪慧，精通魔法与艺术。',        color: '#78c679', traits: '智慧,魔法',   bonuses: { population: 0.2, wealth: 0.4, military: 0.3, tech: 1.2, influence: 0.5, morale: 0.6 } },
  dwarf:    { key: 'dwarf',    name: '矮人',   desc: '坚韧的工匠，擅长采矿与锻造。',        color: '#e8b45c', traits: '坚韧,工艺',   bonuses: { population: 0.4, wealth: 1.0, military: 0.8, tech: 0.7, influence: 0.2, morale: 0.7 } },
  orc:      { key: 'orc',      name: '兽人',   desc: '崇尚力量，骁勇善战的部族。',          color: '#e0695c', traits: '好战,坚韧',   bonuses: { population: 0.7, wealth: 0.2, military: 1.3, tech: 0.1, influence: 0.3, morale: 0.5 } },
  undead:   { key: 'undead',   name: '亡灵',   desc: '不畏劳作与死亡，人口增长诡异。',      color: '#b98ce0', traits: '不死,诡谲',   bonuses: { population: 1.2, wealth: 0.3, military: 0.7, tech: 0.6, influence: 0.2, morale: -0.6 } },
  dragonborn:{ key: 'dragonborn',name: '龙裔', desc: '传承龙血，个体强悍且威严。',          color: '#d98cb3', traits: '好战,威严',   bonuses: { population: 0.2, wealth: 0.3, military: 1.2, tech: 0.3, influence: 1.0, morale: 0.6 } },
  goblin:   { key: 'goblin',   name: '地精',   desc: '繁衍迅速，机敏而善于投机。',          color: '#8fa3b8', traits: '商业,机智',   bonuses: { population: 1.3, wealth: 0.8, military: 0.2, tech: 0.5, influence: 0.1, morale: 0.2 } },
  elemental:{ key: 'elemental',name: '元素',   desc: '由自然力量凝聚，能量充沛。',          color: '#5dd6c4', traits: '魔法,坚韧',   bonuses: { population: 0.1, wealth: 0.2, military: 1.0, tech: 0.9, influence: 0.4, morale: 0.3 } },
  machine:  { key: 'machine',  name: '机械',   desc: '造物之躯，逻辑精密而不知疲倦。',      color: '#9fb3c8', traits: '工艺,智慧',   bonuses: { population: 0.3, wealth: 0.7, military: 0.9, tech: 1.3, influence: 0.2, morale: -0.2 } },
  beast:    { key: 'beast',    name: '兽族',   desc: '野性与本能支配，适应严酷环境。',      color: '#c98e5c', traits: '坚韧,适应',   bonuses: { population: 0.8, wealth: 0.1, military: 0.9, tech: 0.1, influence: 0.1, morale: 0.4 } }
};

// 自定义特质库：bonuses 直接作用于每年属性变化量
const TRAIT_PRESETS = {
  '好战': { military: 1.8, influence: 0.2, morale: 0.2 },
  '智慧': { tech: 1.2, influence: 0.3 },
  '商业': { wealth: 1.5, influence: 0.4 },
  '坚韧': { population: 0.6, morale: 1.0 },
  '魔法': { tech: 0.8, influence: 0.3 },
  '保守': { morale: 0.4, tech: -0.3 },
  '适应': { population: 0.5, morale: 0.3 },
  '多元': { wealth: 0.4, influence: 0.3 },
  '工艺': { wealth: 0.6, tech: 0.6 },
  '不死': { population: 0.8, morale: -0.4 },
  '诡谲': { tech: 0.5, influence: 0.3 },
  '威严': { influence: 0.8, morale: 0.3 },
  '机智': { tech: 0.4, wealth: 0.3 },
  '威武': { military: 0.8, influence: 0.4 }
};
/* v13：自然语言语义解析——让用户录入的"诡异/克苏鲁"等描述真正参与推演。
   种族/特质的 name+desc+traits 文本中命中关键词即累加对应属性加成，并打上语义标签，
   语义标签用于触发专属事件（低语、疯狂、不可名状的知识等）。 */
const SEMANTIC_TAGS = [
  { re: /克苏鲁|旧日|古神|外神|不可名状|深潜|深渊|触手|章鱼|混沌之|无面/, key: 'eldritch', bonus: { tech: 0.7, influence: 0.4, morale: -0.9 } },
  { re: /诡异|诡谲|怪异|异怪|异常|神秘|未知|不可知|邪神|邪教/, key: 'unfamiliar', bonus: { tech: 0.5, influence: 0.3, morale: -0.4 } },
  { re: /疯狂|癫狂|失序|扭曲|幻觉|梦魇|恐惧/, key: 'madness', bonus: { morale: -1.1, tech: 0.3 } },
  { re: /不死|亡灵|僵尸|幽灵|亡者|复生|永生/, key: 'undead', bonus: { population: 0.8, morale: -0.4 } },
  { re: /好战|骁勇|尚武|战士|征伐|侵略/, key: 'warlike', bonus: { military: 1.4 } },
  { re: /智慧|聪慧|智慧|博学|学者|睿智|智商/, key: 'wise', bonus: { tech: 1.0 } },
  { re: /商业|贸易|重商|精明|财富|贪婪/, key: 'commerce', bonus: { wealth: 1.2 } },
  { re: /坚韧|顽强|耐久|吃苦耐劳/, key: 'tough', bonus: { population: 0.5, morale: 0.8 } },
  { re: /魔法|奥术|元素|灵能|超凡|法术/, key: 'arcane', bonus: { tech: 0.8, influence: 0.3 } },
  { re: /繁衍|多产|生育|迅速增/, key: 'fertile', bonus: { population: 1.0 } },
  { re: /机械|造物|精密|逻辑|金属/, key: 'machine', bonus: { tech: 0.9, wealth: 0.5 } }
];
// 解析一段文本，返回 { bonuses:{attr:num}, tags:[key] }
function semanticOf(text) {
  const s = String(text || '');
  const acc = { population: 0, wealth: 0, military: 0, tech: 0, influence: 0, morale: 0 };
  const tags = [];
  SEMANTIC_TAGS.forEach(rule => {
    if (!rule.re.test(s)) return;
    tags.push(rule.key);
    ATTRS.forEach(a => { acc[a.key] += Number(rule.bonus[a.key]) || 0; });
  });
  return { bonuses: acc, tags: tags };
}
const ENV_DEFS = [
  { key: 'resources', name: '资源丰度', desc: '越高越富足，财富与人口增长更快' },
  { key: 'harshness', name: '环境严酷', desc: '越高越易触发灾变与士气损耗' },
  { key: 'tech', name: '科技 / 魔法水平', desc: '推动技术突破与军力上限' },
  { key: 'order', name: '世界秩序', desc: '越高越稳定，冲突与内乱更少' },
  { key: 'information', name: '信息流通', desc: '影响技术交流与情报事件' },
  { key: 'population', name: '人口密度', desc: '过高会加剧资源压力' },
  { key: 'eventRate', name: '事件频率', desc: '每年触发随机事件的概率' }
];
const ASPECTS = { resources: '资源', stability: '稳定', tech: '科技', conflict: '冲突', population: '人口' };
const ATTRS = [
  { key: 'population', name: '人口' },
  { key: 'wealth', name: '国库' },   // v14：明确为国库财政储备，不是民间存款总和
  { key: 'military', name: '军力(兵)' },
  { key: 'tech', name: '科技' },
  { key: 'influence', name: '影响力' },
  { key: 'morale', name: '士气' }
];
// 可量化属性以“实际数量”计（人口=人、财富=货币、军力=兵）；定性属性仍为内部 0-100 指数
const QUANT_KEYS = ['population', 'wealth', 'military'];
// v14：军力是"士兵人数"，必须与人口成合理比例。常态兵役率 3%~12%，战时上限 20%。
const MILITARY_RATIO = { normal: 0.06, cap: 0.20 };
// v15：势力类型特异性武装称谓——只有"国家"才有兵力，
// 宗门称弟子、世家称家兵、教团称信徒、商会称护卫、学宫称学子等。
const ARMY_TERMS = {
  sect: { unit: '弟子', force: '门人', leader: '掌门' },
  family: { unit: '家兵', force: '家丁', leader: '家主' },
  clan: { unit: '族兵', force: '族人', leader: '族长' },
  temple: { unit: '信徒', force: '教众', leader: '教宗' },
  guild: { unit: '护卫', force: '伙计', leader: '会长' },
  academy: { unit: '学子', force: '执事', leader: '山长' },
  legion: { unit: '军团兵', force: '军团', leader: '统帅' },
  nation: { unit: '兵力', force: '军队', leader: '统帅' }
};
function factionArmyType(w, f) {
  if (!f) return 'nation';
  // 只依据势力名称判断（避免 traits/policy 里的"信仰"等词误判）
  const name = String(f.name || '');
  if (/王国|帝国|王朝|公国|侯国|城邦|共和国|王庭|国家/.test(name)) return 'nation';
  if (/宗|门|派|道统|仙门/.test(name)) return 'sect';
  if (/教团|教会|神殿|教廷|圣殿/.test(name)) return 'temple';
  if (/商会|商帮|行会/.test(name)) return 'guild';
  if (/学宫|学院|书院|学派/.test(name)) return 'academy';
  if (/世家|家族|门阀/.test(name)) return 'family';
  if (/氏族|部族|部落/.test(name)) return 'clan';
  if (/军团|军镇/.test(name)) return 'legion';
  // 有主导子组织则按其类型
  const orgs = f.subOrgs || [];
  if (orgs.length) {
    const main = orgs.slice().sort((a, b) => (b.influence || 0) - (a.influence || 0))[0];
    if (main && ARMY_TERMS[main.type]) return main.type;
  }
  // 政体判断：神权/寡头/部族等
  if (f.regime === 'theocracy') return 'temple';
  if (f.regime === 'tribal') return 'clan';
  if (f.scale === 'micro' || f.scale === 'small') return 'family';
  return 'nation';
}
function factionArmyTerm(w, f) { return ARMY_TERMS[factionArmyType(w, f)] || ARMY_TERMS.nation; }
function militaryCap(f) { return Math.max(10, Math.floor((Number(f.population) || 0) * MILITARY_RATIO.cap)); }
function clampMilitary(f) {
  const cap = militaryCap(f);
  if ((Number(f.military) || 0) > cap) f.military = cap;
  if (f.military < 0) f.military = 0;
  return f.military;
}
/* v14：合理经济体系
   - 国库(wealth) = 政府财政储备，量级约为年 GDP 的数倍，绝不是全体国民存款之和
   - 民间财富(civilWealth) = 居民储蓄，单独统计，不混入国库
   - 经济战：贸易禁运、货币战、资源争夺，作用于国库与价格指数 */
const ECON = {
  taxPerCapita: 1.6,       // 人均年税收（货币单位）：42万人口约67万/年
  treasuryYears: 2.2,      // 国库约为年税收的 2.2 倍（合理财政储备）
  civilRatio: 3.5          // 民间财富约为国库的 3.5 倍（但单独统计，不叠加到国库）
};
// 势力年度税收（ GDP 的近似：人均产出）
function annualTax(f) { return Math.max(1, Math.round((Number(f.population) || 0) * ECON.taxPerCapita)); }
// 国库合理上限
function treasuryCap(f) { return Math.max(100, Math.round(annualTax(f) * ECON.treasuryYears)); }
function clampTreasury(f) {
  f.wealth = Math.max(0, Math.round(Number(f.wealth) || 0));
  const cap = treasuryCap(f);
  if (f.wealth > cap) {
    // 国库超额部分转入民间财富（财富不会凭空消失，只是从政府储备转为居民储蓄）
    f.civilWealth = Math.round((Number(f.civilWealth) || 0) + (f.wealth - cap) * 0.5);
    f.wealth = cap;
  }
  f.civilWealth = Math.max(0, Math.round(Number(f.civilWealth) || 0));
  return f.wealth;
}
const QUAL_KEYS = ['tech', 'influence', 'morale'];
// 旧百分比存档迁移系数
const LEGACY_SCALE = { population: 5000, wealth: 20000, military: 1000 };
// 新生势力命名后缀（多样化国名：按地理/种族/方针三段式组合）
const NEW_FACTION_SUFFIX = ['自由邦', '新军', '公国', '部族', '自治领', '城邦联盟', '复兴军', '议事会', '教团', '佣兵团', '领地', '共同体', '汗国', '王庭', '城邦', '联邦', '帝国', '侯国', '邦联', '都护府', '苏丹国', '共和国', '酋长国', '公国'];
const NATION_PREFIX = ['星辉', '铁誓', '晨曦', '苍澜', '赤霄', '玄冥', '银月', '琥珀', '凛冬', '流沙', '碧落', '黑曜', '青岚', '赤焰', '幽篁', '沧溟', '紫微', '断岳', '逐日', '归墟', '云梦', '朔风', '万仞', '千屿', '磐石', '鸣沙', '天穹', '烬土', '霜刃', '长风'];
const NATION_MID = ['', '之', '·', '', '', '联合', '诸', '大'];
const NATION_CORE = ['星', '月', '日', '炎', '铁', '金', '玉', '风', '雪', '雷', '渊', '澜', '峰', '林', '沙', '海', '天', '龙', '凤', '鹰', '狼', '鹿', '莲', '松', '竹', '石', '火', '稻', '泉', '原'];
const NATION_FORM = ['王国', '帝国', '公国', '共和国', '联邦', '邦联', '城邦', '汗国', '王庭', '议事会', '教团', '部族', '共同体', '自治领', '都护府', '苏丹国', '酋长国', '联盟', '侯国', '自由邦'];
// 城市行政机构（部门）随政体与时间演化：某事件可令体系倾覆、部门增减
const BUREAUS = {
  chancellor: { name: '相府', role: 'chancellor', desc: '统摄百官，总揽政务' },
  treasury:   { name: '户部 / 财税司', role: 'treasurer', desc: '掌管财税与仓储' },
  military:   { name: '兵部 / 军务院', role: 'general', desc: '统兵与军备' },
  justice:    { name: '刑部 / 大理寺', role: 'judge', desc: '断狱明法' },
  academy:    { name: '学宫 / 科学院', role: 'scholar', desc: '钻研学术与技术' },
  inspector:  { name: '御史台 / 监察院', role: 'inspector', desc: '纠察百官' },
  rites:      { name: '礼部 / 神殿', role: 'prophet', desc: '主持祭祀与教化' },
  commerce:   { name: '市舶司 / 商会', role: 'merchant', desc: '管理贸易与市场' },
  publicworks:{ name: '工部 / 营造司', role: 'governor', desc: '兴修水利城防' },
  census:     { name: '户籍司', role: 'governor', desc: '编户齐民，管理人口' }
};
const BUREAU_KEYS = Object.keys(BUREAUS);
// 政体（体系）：城市/势力的权力组织结构，事件可令其倾覆更替
const REGIMES = {
  monarchy:   { name: '君主制', desc: '王权世袭，设相府与六部辅政。', bureaus: ['chancellor', 'treasury', 'military', 'justice', 'rites'] },
  empire:     { name: '帝制', desc: '中央集权，官僚体系庞大。', bureaus: ['chancellor', 'treasury', 'military', 'justice', 'inspector', 'publicworks', 'academy'] },
  republic:   { name: '共和制', desc: '议事会掌权，官由选举。', bureaus: ['chancellor', 'treasury', 'military', 'inspector', 'commerce'] },
  theocracy:  { name: '神权制', desc: '神殿主导，祭司参政。', bureaus: ['rites', 'chancellor', 'justice', 'academy'] },
  oligarchy:  { name: '寡头制', desc: '少数家族或商会共治。', bureaus: ['commerce', 'treasury', 'military', 'inspector'] },
  technocracy:{ name: '技术官僚制', desc: '学者与工程师治理，重视学宫。', bureaus: ['academy', 'publicworks', 'treasury', 'census', 'inspector'] },
  tribal:     { name: '部族制', desc: '长老与勇士共议，机构简朴。', bureaus: ['rites', 'military', 'census'] },
  military:   { name: '军管制', desc: '军方执政，军务院主导。', bureaus: ['military', 'chancellor', 'justice', 'publicworks'] },
  custom:     { name: '自定义', desc: '由你定义其权力结构。', bureaus: ['chancellor'] } // v14：自定义政体
};
const REGIME_KEYS = Object.keys(REGIMES);
// 因果链类型：一切变化都有前因后果
const CAUSE_TYPES = {
  regime: '政变', bureau: '机构调整', official: '人事任免', race: '种族诞生',
  system: '体系演化', disaster: '灾变', war: '战争', succession: '继承',
  scheme: '阴谋', birth: '新生', extinction: '覆灭', tech: '技术', economy: '经济', culture: '文化', other: '其他'
};
// 特殊情境催生新种族：灾变、遗迹、异象、迁徙、融合
const RACE_BIRTH_TRIGGERS = ['大灾变后的幸存者变异', '远古遗迹中苏醒的古老血脉', '异象照耀下诞生的新族', '迁徙途中与异族融合', '长期使用魔法/科技导致族裔分化', '神谕降下的新子民'];
const RACE_NAME_A = ['星', '月', '曦', '烬', '霜', '渊', '岚', '曜', '苍', '幽', '赤', '银', '雾', '岩', '风', '影'];
const RACE_NAME_B = ['裔', '族', '民', '灵', '人', '嗣', '眷属', '之民', '行者', '后裔'];
const RACE_TRAIT_POOL = ['适应', '坚韧', '智慧', '好战', '魔法', '商业', '工艺', '诡谲', '威严', '机智'];
// 地区默认人口承载基数
const GEO_CAPACITY_DEFAULT = 300000;
// 大陆蜂窝平铺网格参数（需在使用前定义：loadState 在文件顶部即调用）
const CONTINENT_GRID = { colStep: 160, rowStep: 115, rx: 70, ry: 50, maxCols: 5 };
// v9：独立势力版图参数——势力内部板块相接，势力之间由海域隔开
const DOMAIN_GRID = { colStep: 128, rowStep: 92, rx: 70, ry: 50, maxCols: 6 };
// v6：势力规模等级（需在使用前定义：makeFaction 在 loadState 中即调用）
const FACTION_SCALES = {
  tiny:   { name: '微型', max: 10000,  color: '#8fa3b8' },
  small:  { name: '小型', max: 80000,  color: '#78c679' },
  medium: { name: '中型', max: 400000, color: '#5dd6c4' },
  large:  { name: '大型', max: 1500000,color: '#e8b45c' },
  huge:   { name: '巨型', max: Infinity,color: '#e0695c' }
};
/* ---- v6：地形类型 / 超凡描述 ---- */
// 地形类型：大陆是一整块，内部含山川湖海；不同地形有不同视觉与承载/产出特性
const GEO_TYPES = {
  plain:     { key: 'plain',     name: '平原',   icon: '▤', color: '#79b57a', capacity: 1.0, desc: '肥沃开阔，利于农耕与人口繁衍' },
  continent: { key: 'continent', name: '大陆',   icon: '▣', color: '#c9a86b', capacity: 1.0, desc: '广袤陆地，可容纳城邦与王国' },
  mountain:  { key: 'mountain',  name: '山脉',   icon: '▲', color: '#9a8c7a', capacity: 0.55, desc: '矿产丰富、易守难攻，人口承载较低' },
  plateau:   { key: 'plateau',   name: '高原',   icon: '◺', color: '#b09a6f', capacity: 0.7, desc: '辽阔高峻，畜牧与商贸并重' },
  forest:    { key: 'forest',    name: '森林',   icon: '♣', color: '#4f9a63', capacity: 0.8, desc: '林木与异兽资源丰富' },
  desert:    { key: 'desert',    name: '沙漠',   icon: '≋', color: '#d0b578', capacity: 0.4, desc: '严酷贫瘠，孕育独特族群' },
  tundra:    { key: 'tundra',    name: '冻土',   icon: '❄', color: '#9fb8c4', capacity: 0.45, desc: '苦寒之地，资源以矿藏为主' },
  lake:      { key: 'lake',      name: '湖泊',   icon: '◍', color: '#4f8fc4', capacity: 0.25, desc: '淡水与渔获，难以驻扎大军' },
  sea:       { key: 'sea',       name: '海洋',   icon: '≈', color: '#3a6f9e', capacity: 0.15, desc: '广阔水域，利航运而难定居' },
  island:    { key: 'island',    name: '岛屿',   icon: '◈', color: '#6fb59a', capacity: 0.7, desc: '独立的海上陆地' }
};
const GEO_TYPE_KEYS = Object.keys(GEO_TYPES);
// 超凡力量改变地形的事件模板（依体系/境界/科技触发）
const SUPER_TERRAIN_EVENTS = [
  { name: '移山填海', type: 'mountain', desc: '大能出手，山峦自平地隆起，海岸线随之改变。' },
  { name: '天火焚原', type: 'desert', desc: '天降异火，沃土化为焦土荒漠。' },
  { name: '甘霖润土', type: 'plain', desc: '施法者呼风唤雨，荒原重现生机化为沃土。' },
  { name: '冰封千里', type: 'tundra', desc: '极寒之力降临，一方土地沦为永冻之原。' },
  { name: '海陆变迁', type: 'sea', desc: '地壳在超凡力量下改变，陆地沉入海中。' },
  { name: '神木成林', type: 'forest', desc: '生命之力勃发，巨木迅速覆盖昔日荒地。' },
  { name: '圣泉涌流', type: 'lake', desc: '地脉被打通，湖泊在盆地中凭空出现。' },
  { name: '浮空群岛', type: 'island', desc: '地块被超凡之力托举升空，化为浮空岛屿。' }
];
// 超凡描述生成词库（用于新生势力/地区/自动补全）
const SUPER_DESC_PREFIX = ['传说此地', '古籍记载', '当地人相信', '遗迹铭文显示', '学者考证', '每逢异象', '历代相传'];
const SUPER_DESC_BODY = ['地下沉睡着上古法阵', '曾有仙人在此飞升', '藏有一件通灵神器', '是连接异界的裂隙', '灵脉/能量节点汇聚于此', '时间流速与外界不同', '居住着隐世的超凡族群', '天象异变时力量会苏醒', '曾被一场超凡大战重塑地貌'];
const SUPER_DESC_SUFFIX = ['，故少有人敢久居。', '，因而被视为圣地。', '，吸引无数修行者前来。', '，成为未解之谜。', '，其力量至今仍在。'];

/* ---- v7：派系理念 / 家族宗门 / 海拔色带 / 伟力事件 / 时间单位 ---- */
// 派系理念：每个势力内部由若干派系构成，理念不同 → 内部争斗与权力更迭
const CLIQUE_IDEOLOGIES = {
  conservative: { key: 'conservative', name: '保守守旧', desc: '维护传统与旧秩序，反对剧变', color: '#8fa3b8', bias: { morale: 0.3, tech: -0.4 } },
  reform:       { key: 'reform',       name: '革新改良', desc: '主张渐进改革，重视学术与制度', color: '#5dd6c4', bias: { tech: 0.5, influence: 0.2 } },
  radical:      { key: 'radical',      name: '激进革命', desc: '要求彻底颠覆现状，风险极高', color: '#ef6b6b', bias: { morale: -0.3, military: 0.4 } },
  expansion:    { key: 'expansion',    name: '扩张主义', desc: '以武力开拓疆土，崇尚征服', color: '#e0695c', bias: { military: 0.6, morale: 0.2 } },
  commerce:     { key: 'commerce',     name: '商业重商', desc: '以贸易与财富立国', color: '#e8b45c', bias: { wealth: 0.6, influence: 0.1 } },
  theocratic:   { key: 'theocratic',   name: '神权信仰', desc: '以信仰与神谕为最高准则', color: '#b98ce0', bias: { morale: 0.6, tech: -0.2 } },
  militarist:   { key: 'militarist',   name: '军国主义', desc: '军方主导一切，纪律严明', color: '#d98cb3', bias: { military: 0.5, morale: 0.3 } },
  oligarch:     { key: 'oligarch',     name: '寡头贵族', desc: '少数世家大族把持权力', color: '#c9a86b', bias: { wealth: 0.3, influence: 0.4 } },
  populist:     { key: 'populist',     name: '民粹平民', desc: '代表平民利益，敌视特权', color: '#78c679', bias: { population: 0.4, morale: 0.3 } },
  technocrat:   { key: 'technocrat',   name: '技术官僚', desc: '由专业人士治理，重视效率', color: '#7aa9e8', bias: { tech: 0.6, wealth: 0.2 } }
};
const CLIQUE_IDEO_KEYS = Object.keys(CLIQUE_IDEOLOGIES);
// 家族 / 宗门 / 商会等次级组织：大势力内的"小势力"
const SUBORG_TYPES = {
  family:   { key: 'family',   name: '家族', icon: '⌂', desc: '血缘世家，盘踞一方，重视传承与人脉' },
  sect:     { key: 'sect',     name: '宗门', icon: '山', desc: '同门修行者结社，掌握超凡传承' },
  guild:    { key: 'guild',    name: '商会', icon: '◎', desc: '行会商帮，垄断贸易与财路' },
  temple:   { key: 'temple',   name: '教团', icon: '✧', desc: '宗教组织，凝聚信众与信仰' },
  academy:  { key: 'academy',  name: '学宫', icon: '卷', desc: '学术机构，传承知识与技艺' },
  legion:   { key: 'legion',   name: '军团', icon: '⚔', desc: '军事集团，拥兵自重' },
  clan:     { key: 'clan',     name: '氏族', icon: '族', desc: '古老氏族，保有部族传统' }
};
const SUBORG_TYPE_KEYS = Object.keys(SUBORG_TYPES);
// 分层设色地形图：海拔（米）色带，低→高
const ELEVATION_BANDS = [
  { max: -200, color: '#2a5c8a', name: '深海' },
  { max: 0,    color: '#4a8fc4', name: '浅海' },
  { max: 200,  color: '#7fae6a', name: '低地' },
  { max: 500,  color: '#9dbb6a', name: '丘陵' },
  { max: 1000, color: '#c2b56a', name: '高原' },
  { max: 2000, color: '#c19a6a', name: '山地' },
  { max: 3500, color: '#a8785a', name: '高山' },
  { max: 99999,color: '#e8e4dc', name: '雪峰' }
];
function elevationColor(ev) {
  const v = Number(ev) || 0;
  for (let i = 0; i < ELEVATION_BANDS.length; i++) if (v <= ELEVATION_BANDS[i].max) return ELEVATION_BANDS[i].color;
  return ELEVATION_BANDS[ELEVATION_BANDS.length - 1].color;
}
function elevationName(ev) {
  const v = Number(ev) || 0;
  for (let i = 0; i < ELEVATION_BANDS.length; i++) if (v <= ELEVATION_BANDS[i].max) return ELEVATION_BANDS[i].name;
  return '雪峰';
}
// 地形默认海拔（米）
const GEO_ELEVATION_DEFAULT = { plain: 120, continent: 320, mountain: 1800, plateau: 1100, forest: 260, desert: 240, tundra: 420, lake: -60, sea: -800, island: 180 };
// 伟力影响世界的事件模板（万千伟力于一身的高境界者）
const POWER_EVENTS = [
  { key: 'intervene', name: '一念定乾坤', desc: '绝顶强者现身战场，一击扭转战局。' },
  { key: 'coup', name: '以下克上', desc: '强者以武力逼宫，夺取势力之位。' },
  { key: 'found', name: '开宗立派', desc: '大能脱离旧势力，于荒土建立新势力。' },
  { key: 'terraform', name: '移山填海', desc: '伟力改易山河，地形为之变迁。' },
  { key: 'deter', name: '威慑止戈', desc: '强者威压四方，一场大战因此消弭。' },
  { key: 'ascend', name: '飞升异动', desc: '大能突破之际异象横空，世界格局随之震动。' }
];
// 推演时间单位
const TIME_UNITS = {
  year:  { key: 'year',  name: '年', days: 360, label: '推演一年', desc: '每年执行一次完整推演' },
  month: { key: 'month', name: '月', days: 30,  label: '推演一月', desc: '按月推进，变化量按 1/12 缩放' },
  day:   { key: 'day',   name: '天', days: 1,   label: '推演一天', desc: '按天推进，变化量按 1/360 缩放' }
};
// 派系 / 家族宗门名称词库（需在 loadState 调用 seedCliques 前定义）
const CLIQUE_NAME_A = ['清流', '浊流', '新', '旧', '少壮', '元老', '铁血', '金玉', '世家', '寒门', '守旧', '开明', '急进', '稳健'];
const CLIQUE_NAME_B = ['派', '党', '社', '团', '系', '会', '同盟', '阵线'];
const SUBORG_NAME_A = ['星', '云', '铁', '沈', '叶', '慕容', '青', '赤', '白', '玄', '南宫', '上官', '独孤', '澹台', '闻人'];
const SUBORG_NAME_B = { family: '家', sect: '宗', guild: '商会', temple: '教团', academy: '学宫', legion: '军团', clan: '氏族' };

/* ---- v12：典籍系统 ---- */
// biography=人物传记 / history=史书史记 / experience=经验书(魔法/修炼/技艺) / treatise=专著
const BOOK_TYPES = {
  biography:  { name: '人物传记', icon: '传', desc: '由记录者撰写某个人物的生平事迹' },
  history:    { name: '史书史记', icon: '史', desc: '汇编时代大事成的编年史/纪传体史书' },
  experience: { name: '经验秘典', icon: '术', desc: '记录魔法、修炼、技艺等心得经验' },
  treatise:   { name: '学术专著', icon: '论', desc: '关于某个领域的研究论述' }
};
const BOOK_TITLE_A = ['星辉', '晨曦', '铁誓', '苍澜', '赤霄', '玄冥', '银月', '琥珀', '凛冬', '流沙', '碧落', '万仞', '归墟', '云梦', '上古', '失落', '残卷', '秘传', '真传', '无双'];
const BOOK_TITLE_B = {
  biography: ['列传', '本纪', '行状', '传记', '生平录'],
  history:   ['史记', '编年', '实录', '纪事', '通史', '春秋'],
  experience:['秘典', '心法', '手札', '要诀', '经验谈', '奥义', '宝鉴'],
  treatise:  ['论', '疏', '考', '志', '学说', '要义']
};
// v13：典籍写作的差异化素材——让每本书有独立视角，避免内容高度重合
const BOOK_OPENERS = ['史官谨记', '余尝闻', '盖闻天地之间', '此编所载', '据旧档所录', '愚以为', '昔者有言', '今据所见'];
const BOOK_ASPECTS = {
  experience: ['入门心法', ' Breath吐纳之术', '御气要诀', '战斗经验', '炼制与仪式', '感悟与顿悟', '常见误区', '进阶瓶颈', '实战案例'],
  history:    ['外交与盟约', '边境战事', '王权更替', '灾变与应对', '经济与货币', '学术与异象', '民间疾苦', '地方割据'],
  treatise:   ['理论与源流', '实证与考察', '各家学说辩难', '应用与局限', '历史沿革', '与邻近学科的关系'],
  biography:  ['少年时候', '壮年抉择', '晚年归隐', '交友与师承', '最险一战', '治政主张']
};
const BOOK_INSIGHTS = ['凡大道至简，贵在持之以恒', '知者与智者常在一步之隔', '盛衰无常，唯识时务者为俊杰', '凡事预则立，不预则废', '强弱之势，不在一时', '非常之时，当有非常之识', '学然后知不足，行然后知困'];

/* ---- v8：地图双风格 / 分级汇报 / 地方势力 / 边境战争 ---- */
// 地图风格：atlas=世界政区图（参照现代世界地图），fantasy=奇幻疆域图（参照古风势力图），elevation=分层设色（原视图）
const MAP_STYLES = {
  county:   { name: '固定郡县图', desc: '整块大陆、势力色块、内部郡县细界，位置固定不可拖动' },
  atlas:    { name: '世界政区图', desc: '蓝色海洋、白色大陆、洲界与国界，现代地图质感' },
  fantasy:  { name: '奇幻疆域图', desc: '羊皮纸、山川林海、城关商路、势力色块，古风地图质感' },
  elevation:{ name: '分层设色', desc: '按海拔色带渲染，含等高线与比例尺' }
};
// 汇报层级：世界(年) / 国家(月·日) / 地区·城市·乡村(日)
const REPORT_LEVELS = {
  world:    { name: '世界', cadence: '每年', color: '#e8b45c' },
  nation:   { name: '国家', cadence: '每月 / 每日', color: '#5dd6c4' },
  region:   { name: '地区', cadence: '每日', color: '#7aa9e8' },
  city:     { name: '城市', cadence: '每日', color: '#78c679' },
  village:  { name: '乡村', cadence: '每日', color: '#b98ce0' }
};
const REPORT_CATS = {
  politics: '政务', war: '战事', diplomacy: '外交', economy: '经济',
  disaster: '灾异', culture: '文化', person: '人物', other: '其他'
};
// 王国内部的地方势力：每个地区/地方都可能有不同的家族、宗门、商会、教团或军团
const LOCAL_POWER_TYPES = {
  family:  { name: '世家', icon: '⌂', desc: '盘踞地方血缘大族' },
  guild:   { name: '商会', icon: '◎', desc: '掌控地方商贸与市集' },
  sect:    { name: '宗门', icon: '山', desc: '修行宗派，掌握地方武力' },
  temple:  { name: '教团', icon: '✧', desc: '寺庙或神殿，凝聚信众' },
  legion:  { name: '军团', icon: '⚔', desc: '边军或私兵集团' },
  council: { name: '议事会', icon: '★', desc: '地方自治议事机构' }
};
const LOCAL_TYPE_KEYS = Object.keys(LOCAL_POWER_TYPES);
const LOCAL_NAME_A = ['青', '赤', '白', '玄', '沈', '叶', '慕容', '上官', '独孤', '南宫', '星', '云', '铁', '沧', '鸣沙', '断岳', '流云', '万山', '临渊', '霜'];
const LOCAL_NAME_B = ['氏', '家', '商会', '宗', '教团', '军团', '议事会', '盟', '堂', '阁'];
const SETTLEMENT_TYPES = {
  city:    { name: '城市', icon: '🏰', count: 1 },
  town:    { name: '市镇', icon: '⌂', count: 1 },
  village: { name: '乡村', icon: '⌂', count: 2 }
};

function trimZeros(str) { return str.indexOf('.') >= 0 ? str.replace(/0+$/, '').replace(/\.$/, '') : str; }
// 大数格式化：12345 -> 1.23万；120000000 -> 1.2亿
function fmtNum(n) {
  n = Math.round(Number(n) || 0);
  const a = Math.abs(n);
  if (a >= 1e8) return trimZeros((n / 1e8).toFixed(2)) + '亿';
  if (a >= 1e4) return trimZeros((n / 1e4).toFixed(a >= 1e6 ? 1 : 2)) + '万';
  return String(n);
}
// 财富格式化（带货币符号）
function fmtWealth(n, symbol) {
  return fmtNum(n) + (symbol ? ' ' + symbol : '');
}
// 完整数字（带千分位）
function fmtFull(n) {
  n = Math.round(Number(n) || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
// v7：完整日期（年/月/日）
function formatDate(w) {
  const y = Number(w.turn) || 0, m = Number(w.month) || 1, d = Number(w.day) || 1;
  const unit = w.timeUnit || 'year';
  if (unit === 'year') return '第 ' + y + ' 年';
  if (unit === 'month') return '第 ' + y + ' 年 ' + m + ' 月';
  return '第 ' + y + ' 年 ' + m + ' 月 ' + d + ' 日';
}
function reportStamp(w) {
  return '第' + (Number(w.turn) || 0) + '年' + (Number(w.month) || 1) + '月' + (Number(w.day) || 1) + '日';
}

/* ---- v8：分级事件汇报 ---- */
// 每条汇报都带层级、日期、前因与影响，可由「事件汇报」标签按层级筛选
function addReport(w, entry) {
  if (!w || !entry) return;
  w.reports = Array.isArray(w.reports) ? w.reports : [];
  const level = REPORT_LEVELS[entry.level] ? entry.level : 'other';
  const title = String(entry.title || '').trim();
  if (!title) return;
  w.reports.push({
    id: uid('rp'),
    turn: Number(w.turn) || 0,
    month: Number(w.month) || 1,
    day: Number(w.day) || 1,
    stamp: reportStamp(w),
    level: level,
    entityId: String(entry.entityId || ''),
    entityName: String(entry.entityName || ''),
    category: REPORT_CATS[entry.category] ? entry.category : 'other',
    title: title,
    detail: String(entry.detail || ''),
    cause: String(entry.cause || ''),
    impact: String(entry.impact || ''),
    factionIds: Array.isArray(entry.factionIds) ? entry.factionIds.slice() : []
  });
  // 按天汇报会产生大量条目：reports 按时间升序 push，直接保留最近 N 条即可（O(n) 切片）。
  // 这样最近的各级细分汇报（含城市/乡村）都在，旧的自动淘汰，不再逐条 O(n²) 扫描。
  if (w.reports.length > 3000) w.reports = w.reports.slice(-3000);
}

/* ---- v8：地方势力与地区内的城市/乡村 ---- */
function makeLocalPower(w, g, type, name, extra) {
  const t = LOCAL_POWER_TYPES[type] ? type : 'family';
  return Object.assign({
    id: uid('lp'), name: name || (pick(LOCAL_NAME_A) + pick(LOCAL_NAME_B)),
    type: t, geoId: g.id, factionId: g.ownerFactionId || '',
    influence: randInt(18, 62), loyalty: randInt(45, 82),
    population: Math.max(200, Math.round((Number(g.capacity) || 300000) * (0.05 + Math.random() * 0.12))),
    military: randInt(200, 3000), status: 'active', foundedTurn: Number(w.turn) || 0,
    cause: '', lastTurn: Number(w.turn) || 0
  }, extra || {});
}
function ensureSettlements(w, g) {
  g.settlements = Array.isArray(g.settlements) ? g.settlements : [];
  const existing = g.settlements.length;
  if (existing >= 4) return;
  let n = existing;
  Object.keys(SETTLEMENT_TYPES).forEach(type => {
    const def = SETTLEMENT_TYPES[type];
    for (let i = 0; i < def.count && n < 4; i++, n++) {
      const suffix = type === 'city' ? '城' : type === 'town' ? '镇' : (i % 2 ? '南村' : '北村');
      g.settlements.push({
        id: uid('st'), name: (g.name || '新地').replace(/[城村镇]$/, '') + suffix,
        type: type, geoId: g.id, factionId: g.ownerFactionId || '',
        population: Math.max(80, Math.round((Number(g.capacity) || 300000) * (type === 'city' ? 0.14 : type === 'town' ? 0.07 : 0.03))),
        localPowerId: '', x: 0, y: 0
      });
    }
  });
}
function seedLocalPowers(w, g) {
  w.localPowers = Array.isArray(w.localPowers) ? w.localPowers : [];
  ensureSettlements(w, g);
  const existing = w.localPowers.filter(p => p.geoId === g.id);
  const want = clamp(Math.round((Number(g.capacity) || 300000) / 120000) + 1, 1, 4);
  for (let i = existing.length; i < want; i++) {
    const type = LOCAL_TYPE_KEYS[(i + String(g.id).length) % LOCAL_TYPE_KEYS.length];
    const lp = makeLocalPower(w, g, type);
    lp.name = (g.name || '地方').replace(/[城村镇]$/, '') + (i === 0 ? '' : pick(LOCAL_NAME_A)) + LOCAL_POWER_TYPES[type].name;
    w.localPowers.push(lp);
  }
  // 每个聚落归属一个地方势力，使城市/乡村也都有各自的势力
  const locals = w.localPowers.filter(p => p.geoId === g.id);
  g.settlements.forEach((s, i) => {
    s.factionId = g.ownerFactionId || '';
    s.localPowerId = locals.length ? locals[i % locals.length].id : '';
  });
}
function localPowerOfGeo(w, geoId) {
  return (w.localPowers || []).filter(p => p.geoId === geoId && p.status !== 'defunct');
}

/* ---- v8：边境判定——只有接壤领地之间才会爆发地面战争 ---- */
function geosAdjacent(a, b) {
  if (!a || !b || a.id === b.id) return false;
  // v10：固定郡县版图以 Voronoi 共享边判定接壤，边界完全贴合，不存在模糊地带
  const cell = _tess && _tess.byId && _tess.byId[a.id];
  if (cell && cell.neighbors.indexOf(b.id) >= 0) return true;
  if (cell && _tess.byId[b.id]) return false;
  const ax = Number(a.x) || 500, ay = Number(a.y) || 310, bx = Number(b.x) || 500, by = Number(b.y) || 310;
  const rx = (Number(a.rx) || 70) + (Number(b.rx) || 70);
  const ry = (Number(a.ry) || 50) + (Number(b.ry) || 50);
  const dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
  return dx <= rx + 8 && dy <= ry + 8;
}
function borderGeoPairs(w, a, b) {
  const pairs = [];
  const geos = w.geo || [];
  for (let i = 0; i < geos.length; i++) {
    for (let j = i + 1; j < geos.length; j++) {
      const ga = geos[i], gb = geos[j];
      if (isWaterGeo(ga) || isWaterGeo(gb)) continue;
      const oa = ga.ownerFactionId, ob = gb.ownerFactionId;
      if (!oa || !ob || oa === ob) continue;
      if ((oa === a.id && ob === b.id) || (oa === b.id && ob === a.id)) {
        if (geosAdjacent(ga, gb)) pairs.push([ga, gb]);
      }
    }
  }
  return pairs;
}

// 人物身份：bonus 为每年给所属势力的属性加成权重（与人物能力相乘）
const PERSON_ROLES = {
  leader:   { name: '领袖', desc: '掌舵势力，声望与人心出众', bonus: { influence: 1.0, morale: 0.5 } },
  general:  { name: '将领', desc: '统兵作战，强化军力',       bonus: { military: 1.0, morale: 0.3 } },
  scholar:  { name: '学者', desc: '钻研知识，推动科技',       bonus: { tech: 1.0, influence: 0.2 } },
  merchant: { name: '商人', desc: '经营贸易，积累财富',       bonus: { wealth: 1.0, influence: 0.2 } },
  prophet:  { name: '先知', desc: '凝聚信仰，鼓舞士气',       bonus: { morale: 1.0, influence: 0.4 } },
  hero:     { name: '英雄', desc: '勇武兼备，全面提升',       bonus: { military: 0.5, morale: 0.5, influence: 0.4 } },
  advisor:  { name: '谋士', desc: '运筹帷幄，科技与声望并进', bonus: { tech: 0.6, influence: 0.6 } },
  chancellor:{ name: '丞相', desc: '统摄百官，总揽行政，强化影响力与秩序', bonus: { influence: 0.8, morale: 0.3, wealth: 0.2 }, official: true },
  governor: { name: '总督', desc: '治理一方领地，稳固人口与财赋', bonus: { population: 0.5, wealth: 0.4, morale: 0.2 }, official: true },
  minister: { name: '大臣', desc: '执掌一部事务，依部门影响势力', bonus: { influence: 0.4, tech: 0.3 }, official: true },
  treasurer:{ name: '财政官', desc: '掌管财税，促进财富积累', bonus: { wealth: 0.9, influence: 0.2 }, official: true },
  judge:    { name: '司法官', desc: '断狱明法，安定民心',       bonus: { morale: 0.5, influence: 0.3 }, official: true },
  inspector:{ name: '监察官', desc: '纠察百官，抑制腐败',       bonus: { influence: 0.5, morale: 0.3 }, official: true },
  custom:   { name: '自定义', desc: '由你决定其定位',          bonus: {} }
};
const PERSON_STATUS = { alive: '在世', dead: '已故' };
// 人物来历（选项式，影响各势力对人物的态度）
const PERSON_ORIGINS = ['王族', '贵族', '平民', '流浪者', '神谕者', '遗迹遗民', '异乡来客', '商贾', '学者', '军人', '奴隶', '神秘存在'];

// 体系（修炼体系等）：可自定义，人物与势力可归属某体系并拥有境界
const SYSTEM_PRESETS = {
  cultivation: { name: '修仙', desc: '以境界为阶梯，凝气结丹，长生久视。', realms: ['凡人', '炼气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘', '渡劫'] },
  magic:       { name: '魔法', desc: '研习元素与奥术，以法术改写现实。', realms: ['学徒', '见习法师', '法师', '大法师', '魔导士', '大魔导', '传奇法师'] },
  martial:     { name: '武道', desc: '以肉身证道，拳脚可裂山河。', realms: ['初学', '外门', '内门', '宗师', '大宗师', '武圣', '武神'] },
  divine:      { name: '神权', desc: '信仰凝聚神力，神职越高力量越强。', realms: ['信徒', '虔信者', '执事', '祭司', '大祭司', '主教', '神使'] },
  mechanic:    { name: '机甲', desc: '以机关与蒸汽驱动力量，工坊等级决定战力。', realms: ['学徒', '技师', '工程师', '大工程师', '机师', '王牌机师', '传奇机师'] },
  psychic:     { name: '灵能', desc: '开发精神力，念动之间转移山海。', realms: ['感知者', '导引者', '灵能者', '大师', '宗师', '主宰', '虚空行者'] }
};
// v15：境界好处描述模板——每个境界"到达后获得的好处"，用户可自定义覆盖
const REALM_BENEFIT_PRESETS = {
  cultivation: ['凡人寿百，体魄强健', '炼气延寿一百二十载，可御气疗伤', '筑基寿两百，能腾空而行', '金丹寿五百，可移山填海', '元婴寿千载，元神出窍远游', '化神寿两千，一念可改易山河', '炼虚寿五千，可开辟洞天', '合体与天地相合，寿元上万', '大乘近乎不死，可撕裂空间', '渡劫飞升，超脱此界'],
  magic: ['学徒识得魔力', '见习法师可施小法术', '法师能御元素', '大法师可造魔法奇物', '魔导士能改写局部法则', '大魔导可召远古魔法', '传奇法师言出法随'],
  martial: ['初学强身', '外门可断木', '内门能碎石', '宗师开宗立派', '大宗师拳裂山岳', '武圣万夫莫敌', '武神一拳崩山'],
  divine: ['信徒得祈福', '虔信者通神念', '执事可 bless 信众', '祭司能行神迹', '大祭司可召神力', '主教代神行权', '神使肉身成圣'],
  mechanic: ['学徒识机关', '技师造器械', '工程师制机甲', '大工程师造战争机器', '机师驾驭机甲', '王牌机师以一敌百', '传奇机师可造移动要塞'],
  psychic: ['感知者察气', '导引者御气', '灵能者念动', '大师可 read 人心', '宗师隔空摄物', '主宰念力移山', '虚空行者瞬移千里']
};
// 为第 i 个境界取默认好处描述（按境界名兜底生成）
function defaultRealmBenefit(sysName, realmName, i) {
  const key = Object.keys(SYSTEM_PRESETS).find(k => SYSTEM_PRESETS[k].name === sysName);
  const tpl = key && REALM_BENEFIT_PRESETS[key];
  if (tpl && tpl[i]) return tpl[i];
  return (realmName || ('第' + (i + 1) + '境')) + '：修成后可获得相应神通与寿元增益';
}
// 动态人物姓名生成库
const NAME_SURNAMES = ['星', '月', '风', '云', '铁', '叶', '苏', '洛', '萧', '林', '沈', '顾', '白', '墨', '夜', '祁', '宁', '楚', '燕', '秦', '敖', '慕容', '独孤', '司徒', '诸葛', '南宫', '轩辕', '上官'];
const NAME_GIVEN = ['辰', '璃', '殇', '羽', '澜', '铮', '雪', '焱', '寒', '曦', '影', '砚', '舟', '瑶', '珏', '霖', '霄', '策', '瞳', '墨', '瑶光', '无涯', '青锋', '若水', '惊鸿', '逐月', '临风', '玄策', '知微', '星河'];
const NAME_TITLES = ['少主', '公子', '将军', '国师', '使者', '学者', '游侠', '祭司', '掌柜', '使者', '王子', '公主', '先知', '督导', '客卿', '浪客'];
// 阴谋事件类型（背叛/骗局/计谋）
const SCHEME_TYPES = ['背叛', '骗局', '计谋'];
// 势力年龄阶段：新生势力在建立后 N 年内为「新兴期」，可能兴起也可能早夭
const NEWBORN_AGE = 8;
// 势力对人物的态度
const ATTITUDES = {
  friendly: { label: '友善', score: 2, color: '#5dd6c4' },
  neutral:  { label: '中立', score: 0, color: '#8fa3b8' },
  wary:     { label: '戒备', score: -1, color: '#e8b45c' },
  hostile:  { label: '敌视', score: -2, color: '#ef6b6b' }
};
// 方针策略关键词 → 内部属性成长引导（科技/影响力/士气不对外显示数字）
const POLICY_KEYWORDS = [
  { re: /科技|研究|学术|魔法|发明|智库|学院|探索|求知/, attr: 'tech', amount: 0.9 },
  { re: /扩张|征服|军事|战争|尚武|军备|征伐|铁血|征战/, attr: 'military', amount: 0.9, extra: { morale: 0.3 } },
  { re: /贸易|商业|财富|经商|市场|流通|关税|致富/, attr: 'wealth', amount: 0.9 },
  { re: /仁德|安抚|民生|繁衍|赐福|宽政|休养生息|仁政/, attr: 'population', amount: 0.7, extra: { morale: 0.4 } },
  { re: /外交|结盟|联盟|声望|威严|霸权|秩序|朝贡/, attr: 'influence', amount: 0.8 },
  { re: /信仰|神权|祭祀|先知|圣殿|崇拜|教义/, attr: 'morale', amount: 0.8 },
  { re: /保守|封闭|排外|隔离|守旧|固守/, attr: 'morale', amount: -0.3, extra: { tech: -0.4 } }
];
// 历史编年史分类
const CHRONICLE_CATS = {
  politics: '政治', war: '战争', diplomacy: '外交', culture: '文化',
  disaster: '灾变', tech: '科技', person: '人物', other: '其他'
};
const CAT_COLORS = {
  politics: '#7aa9e8', war: '#ef6b6b', diplomacy: '#5dd6c4', culture: '#b98ce0',
  disaster: '#e0695c', tech: '#e8b45c', person: '#78c679', other: '#8fa3b8'
};

// 世界格局：改变冲突、外交、财富与领袖影响力倾向
const STRUCTURES = {
  unipolar: { name: '单极霸权', desc: '一个超级势力主导秩序，其他势力受压但大规模战争较少。', conflict: -0.18, diplomacy: -0.1, leader: 2.2, wealth: 0, morale: 0.2 },
  bipolar: { name: '两极对峙', desc: '两大阵营长期对抗，冲突烈度高但格局稳定。', conflict: 0.15, diplomacy: 0, leader: 0, wealth: 0, morale: 0 },
  multipolar: { name: '多极均衡', desc: '多方势力相互制衡，外交与贸易活跃。', conflict: -0.06, diplomacy: 0.25, leader: 0, wealth: 0.3, morale: 0.2 },
  fragmented: { name: '群雄割据', desc: '中央秩序崩解，边境冲突频发。', conflict: 0.3, diplomacy: -0.2, leader: 0, wealth: -0.2, morale: -0.3 },
  federation: { name: '联邦共治', desc: '势力间共享制度，内部矛盾以协商化解。', conflict: -0.3, diplomacy: 0.35, leader: 0, wealth: 0.4, morale: 0.5 },
  empire: { name: '帝国体系', desc: '单一帝国名义上统御诸地，扩张与镇压并存。', conflict: 0.1, diplomacy: -0.1, leader: 3, wealth: 0.2, morale: -0.1 }
};

// 世界气氛：改变士气、冲突与随机事件倾向
const ATMOSPHERES = {
  hopeful: { name: '希望', desc: '社会普遍相信未来会变好。', morale: 1.5, conflict: -0.1, bias: 'positive' },
  tense: { name: '紧张', desc: '猜忌与军备竞赛蔓延。', morale: -0.5, conflict: 0.2, bias: 'conflict' },
  grim: { name: '肃杀', desc: '严刑与战争成为日常。', morale: -1.2, conflict: 0.25, bias: 'negative' },
  eerie: { name: '诡谲', desc: '异常现象与隐秘组织活跃。', morale: -0.3, conflict: 0, bias: 'eerie' },
  absurd: { name: '荒诞', desc: '规则本身不再可靠，变化剧烈。', morale: -0.2, conflict: 0.1, bias: 'chaos' },
  desolate: { name: '荒芜', desc: '资源枯竭后的漫长余烬。', morale: -1.5, conflict: 0.15, bias: 'negative' }
};

// 社会运行逻辑：决定哪种属性最能转化为影响力
const LOGICS = {
  power: { name: '力量至上', desc: '军力决定话语权，弱者难以掌握命运。', weights: { military: 1.6, wealth: 0.6, morale: 0.4, tech: 0.4, population: 0.4 }, tech: 0, conflict: 0.15, morale: 0 },
  wealth: { name: '财富至上', desc: '金钱可以买到影响力与忠诚。', weights: { wealth: 1.6, military: 0.5, morale: 0.3, tech: 0.5, population: 0.3 }, tech: 0.1, conflict: 0, morale: 0 },
  faith: { name: '信仰主导', desc: '信念凝聚人心，技术探索受质疑。', weights: { morale: 1.6, wealth: 0.4, military: 0.5, tech: 0.2, population: 0.6 }, tech: -0.6, conflict: 0.1, morale: 0.6 },
  tech: { name: '技术垄断', desc: '掌握技术者垄断权力。', weights: { tech: 1.8, wealth: 0.7, military: 0.6, morale: 0.2, population: 0.2 }, tech: 0.8, conflict: 0.05, morale: 0 },
  lineage: { name: '血统世袭', desc: '出身决定地位，变革缓慢。', weights: { population: 1.4, morale: 0.6, military: 0.6, wealth: 0.3, tech: 0.1 }, tech: -0.4, conflict: 0.05, morale: 0.3 },
  law: { name: '法治秩序', desc: '规则稳定可预期，冲突受制度约束。', weights: { wealth: 0.8, military: 0.5, morale: 0.8, tech: 0.6, population: 0.5 }, tech: 0.2, conflict: -0.25, morale: 0.8 },
  survival: { name: '弱肉强食', desc: '资源与武力是唯一硬道理。', weights: { military: 1.2, wealth: 0.8, morale: 0.3, tech: 0.3, population: 0.6 }, tech: 0, conflict: 0.3, morale: -0.5 }
};

function defaultCulture() {
  return {
    currencies: [
      { id: 'cur_base', name: '金币', symbol: 'G', region: '通用', rate: 1, value: 60, inflation: 25, priceIndex: 100, supply: 1000000, isBase: true }
    ],
    structure: 'multipolar', structureNote: '',
    atmosphere: 'tense', atmosphereNote: '',
    logic: 'power', logicNote: '',
    supernatural: '',          // v6：世界级超凡描述（超凡力量的来源、规则、代价等）
    notes: []
  };
}
// 基准货币（culture.currency 始终指向 currencies 中的基准货币，兼容旧代码）
function baseCurrency(c) {
  const list = (c && c.currencies) || [];
  return list.find(x => x.isBase) || list[0] ||
    { name: '金币', symbol: 'G', value: 60, inflation: 25, rate: 1, region: '通用' };
}

// 体系辅助：按 id 找体系、取某人物的境界名称、境界强度（0~1）
function getSystem(w, id) { return (w.systems || []).find(s => s.id === id) || null; }
function realmName(w, person) {
  const sy = getSystem(w, person && person.systemId);
  if (!sy || !sy.realms.length) return '';
  return sy.realms[clamp(Number(person.realm) || 0, 0, sy.realms.length - 1)];
}
function realmPower(w, person) {
  const sy = getSystem(w, person && person.systemId);
  if (!sy || !sy.realms.length) return 0;
  const idx = clamp(Number(person.realm) || 0, 0, sy.realms.length - 1);
  const base = (idx + 1) / sy.realms.length; // 0~1
  // v14：体系增幅倍数参与威力计算（归一化到 0~1.2，避免破坏阈值判断）
  const mult = clamp(Number(sy.multiplier) || 1, 0.2, 5);
  return clamp(base * mult, 0, 1.2);
}
// 势力的最高境界人物（用于体系对势力强弱的加成）
function factionTopRealm(w, f) {
  let best = 0;
  (w.characters || []).forEach(c => {
    if (c.status === 'alive' && c.factionId === f.id && c.systemId === f.systemId) {
      best = Math.max(best, realmPower(w, c));
    }
  });
  return best;
}
// 随机生成一个人物（推演中诞生）
function makeGeneratedPerson(w, faction, opts) {
  const surname = pick(NAME_SURNAMES), given = pick(NAME_GIVEN);
  const sys = faction && faction.systemId ? getSystem(w, faction.systemId) : null;
  const races = w.races || [];
  const race = faction && faction.raceMix ? dominantRace(w, faction) : (races[0] || null);
  const realmMax = sys ? Math.min(2, sys.realms.length - 1) : 0;
  return makePerson(surname + given, Object.assign({
    title: pick(NAME_TITLES),
    origin: pick(PERSON_ORIGINS),
    factionId: faction ? faction.id : '',
    raceId: race ? race.id : '',
    age: randInt(16, 30),
    role: pick(['custom', 'general', 'scholar', 'merchant', 'hero', 'advisor']),
    systemId: sys ? sys.id : '',
    realm: randInt(0, realmMax),
    birthTurn: w.turn,
    generated: true,
    bio: '',
    events: [{ turn: w.turn, text: '诞生于' + (getFaction(w, faction ? faction.id : '') ? getFaction(w, faction.id).name : '乱世') + '。' }]
  }, opts || {}));
}

// 默认种族库（从预设复制，可编辑）
function defaultRaces() {
  return ['human', 'elf', 'dwarf', 'orc', 'undead'].map(k =>
    Object.assign({}, RACE_PRESETS[k], { id: k, bonuses: Object.assign({}, RACE_PRESETS[k].bonuses) })
  );
}

const MAP_W = 1000, MAP_H = 620;
let _tess = null, _tessSig = '', _tessWorld = null;
let _boundaryCache = null, _sitePoolCache = null;

let uidCounter = 0;
let state = loadState();
let activeTab = 'overview';
let modalConfirm = null;
let toastTimer = null;
let playTimer = null;
let isPlaying = false;
let selectedFactionId = null;
let selectedGeoId = null;
let draggingId = null;
let dragKind = null; // 'faction' | 'geo' | 'domain'
let dragOffset = { x: 0, y: 0 };
let domainDragMode = false; // 整体移动势力版图开关
let dragOrigin = null, dragItems = null;
let sandboxView = '2d';
let scene3d = null, camera3d = null, renderer3d = null, nodes3d = {}, lines3d = {}, controls3d = null;
let threeReady = false, threeLoading = false;
const threeWaiters = [];
let active3dHost = 'sandbox3d';

// 异步按需加载 Three.js（避免 CDN 阻塞整个页面导致按钮失灵）
function loadThree(cb) {
  if (window.THREE && window.THREE.Scene) { threeReady = true; if (cb) cb(true); return; }
  if (cb) threeWaiters.push(cb);
  if (threeLoading) return;
  threeLoading = true;
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  s.onload = () => {
    threeReady = true; threeLoading = false;
    threeWaiters.splice(0).forEach(f => f(true));
  };
  s.onerror = () => {
    threeLoading = false;
    threeWaiters.splice(0).forEach(f => f(false));
  };
  document.head.appendChild(s);
  // 超时兜底：8 秒后仍未加载则通知失败
  setTimeout(() => {
    if (!threeReady) { threeWaiters.splice(0).forEach(f => f(false)); }
  }, 8000);
}

// 当前可用的 3D 宿主容器 id
function active3dContainerId() {
  const app = document.getElementById('app');
  if (app && app.classList.contains('panel-open')) return 'panelSandbox3d';
  if (app && app.classList.contains('fullscreen-sandbox')) return 'panelSandbox3d';
  return 'sandbox3d';
}

/* ---------------- 基础工具 ---------------- */
function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + (uidCounter++).toString(36) + Math.random().toString(36).slice(2, 6);
}
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }
function pairKey(a, b) { return [a, b].sort().join('|'); }

/* ---------------- 界面缩放（rem 根字号，矢量级精确 + 单次重排） ----------------
   原理：所有尺寸基于 14px 基准换算为 rem，缩放只改 html 的 --ui-scale，
   文字随之重新排版（非位图拉伸），因此不模糊、坐标天然正确、点击无偏移。
   性能：仅在切换档位时触发一次重排，无持续逐帧开销；缩小反而减少合成像素。*/
const UI_SCALE_KEY = 'worldSandbox.uiScale';
const UI_SCALE_STEPS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6];
let uiScale = 1;

function loadUiScale() {
  try {
    const v = parseFloat(localStorage.getItem(UI_SCALE_KEY));
    return UI_SCALE_STEPS.includes(v) ? v : 1;
  } catch (e) { return 1; }
}
function applyUiScale(scale, persist) {
  uiScale = clamp(Number(scale) || 1, 0.7, 1.6);
  document.documentElement.style.setProperty('--ui-scale', uiScale);
  const label = document.getElementById('zoomLabel');
  if (label) label.textContent = Math.round(uiScale * 100) + '%';
  if (persist) { try { localStorage.setItem(UI_SCALE_KEY, String(uiScale)); } catch (e) {} }
  // 面板让位宽度需按当前缩放重新计算（原本固定 340px）
  syncPanelOffset();
  // 3D 画布按新容器尺寸重算投影，避免拉伸
  if (sandboxView === '3d' && renderer3d) {
    requestAnimationFrame(() => { resize3D(); });
  }
}
function stepUiScale(dir) {
  let idx = UI_SCALE_STEPS.indexOf(uiScale);
  if (idx < 0) idx = 3;
  const next = UI_SCALE_STEPS[clamp(idx + dir, 0, UI_SCALE_STEPS.length - 1)];
  applyUiScale(next, true);
}
function traitHas(f, tag) {
  return String(f.traits || '').split(/[,，、\s]+/).includes(tag);
}
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

/* ---------------- 世界构建 ---------------- */
// 人物能力：与六大属性对应，0-100；role 决定哪些能力转化为势力加成
function makePerson(name, extra) {
  return Object.assign({
    id: uid('p'), name: name || '新人物', title: '', origin: '平民',
    factionId: '', raceId: '', age: 30, status: 'alive', bio: '',
    role: 'custom', systemId: '', realm: 0,        // 体系与境界（realm 为境界索引）
    birthTurn: 0, deathTurn: null,                 // 出生/逝世年份
    isRuler: false, generated: false,              // 是否势力之主 / 推演自动生成
    bureauId: '', tenureStart: 0, tenureEnd: null,  // 所属行政部门 / 任期起止
    summary: '',                                   // 精细简介（由经历与身份生成）
    events: [],                                    // 生平事迹 [{turn, text}]
    knowledge: []                                  // v12：研读典籍所得知识条目
  }, extra || {});
}

function makeFaction(name, color, traits, stats, raceMix, extra) {
  const f = Object.assign({
    id: uid('f'), name: name, color: color, traits: traits || '',
    policy: '', goal: '', homeGeoId: '', capitalGeoId: '', capitalLocked: true, raceMix: raceMix || {}, _quant: true,
    rulerId: '', systemId: '', foundedTurn: 0, newborn: false,  // 势力之主 / 体系 / 建立年份 / 新生标记
    regime: 'tribal', regimeTurn: 0, bureaus: [], regimeHistory: [], // 政体 / 建立年 / 行政部门 / 政体变迁
    scale: 'medium', parentId: '', vassals: [],                  // v6：规模等级 / 宗主 / 附庸势力列表
    supernatural: '',                                            // v6：该势力的超凡描述
    cliques: [], subOrgs: [], cliqueTurn: 0                      // v7：派系 / 家族宗门 / 上次派系变动年
  }, stats, extra || {});
  // v6 bug 修复：人口为 0 的势力不成立（至少 1 人，避免 0 人势力诞生）
  f.population = Math.max(1, Math.round(Number(f.population) || 0));
  // v14：军力受人口约束，杜绝人口百万而军力万亿
  f.military = Math.max(0, Math.round(Number(f.military) || 0));
  clampMilitary(f);
  // v14：国库与民间财富分离
  f.civilWealth = Math.max(0, Math.round(Number(f.civilWealth) || 0));
  clampTreasury(f);
  // v8：都城地点固定——占领新领土不会自动迁移势力坐标
  f.capitalGeoId = String(f.capitalGeoId || f.homeGeoId || '');
  f.capitalLocked = f.capitalLocked !== false;
  f.scale = FACTION_SCALES[f.scale] ? f.scale : inferScale(f.population);
  f.base = {};
  QUANT_KEYS.concat(QUAL_KEYS).forEach(k => { f.base[k] = Number(f[k]) || 0; });
  return f;
}

// 添加一条历史编年史（自动去重：同年份+同标题）
function addChronicle(w, entry) {
  w.chronicle = w.chronicle || [];
  const title = String(entry.title || '').trim();
  if (!title) return;
  const year = Number(entry.year) || 0;
  if (w.chronicle.some(c => c.year === year && c.title === title)) return;
  w.chronicle.push({
    id: uid('ch'), year: year, title: title,
    desc: String(entry.desc || ''), category: CHRONICLE_CATS[entry.category] ? entry.category : 'other',
    factionIds: Array.isArray(entry.factionIds) ? entry.factionIds.slice() : [],
    characterIds: Array.isArray(entry.characterIds) ? entry.characterIds.slice() : [],
    auto: !!entry.auto
  });
  if (w.chronicle.length > 400) w.chronicle.shift();
}

// 记录一条因果链：任何重大变化都标明「前因 → 变化 → 后果」
function addCausality(w, entry) {
  w.causality = w.causality || [];
  const cause = String(entry.cause || '').trim();
  const effect = String(entry.effect || '').trim();
  if (!cause && !effect) return;
  w.causality.push({
    id: uid('cau'),
    turn: Number(entry.turn != null ? entry.turn : w.turn) || 0,
    cause: cause,
    effect: effect,
    type: CAUSE_TYPES[entry.type] ? entry.type : 'other',
    factionIds: Array.isArray(entry.factionIds) ? entry.factionIds.slice() : [],
    characterIds: Array.isArray(entry.characterIds) ? entry.characterIds.slice() : []
  });
  if (w.causality.length > 500) w.causality.shift();
}

/* ---------------- v12：典籍系统（传记 / 史记 / 经验书）---------------- */
function bookTitle(w, type, subjectName) {
  const b = BOOK_TITLE_B[type] || BOOK_TITLE_B.treatise;
  const a = pick(BOOK_TITLE_A);
  const core = subjectName ? subjectName.replace(/[·\s]/g, '') : a;
  return (type === 'biography' || type === 'history') ? (core + pick(b)) : (a + pick(b));
}
// 依据书籍类型与被记录对象，生成内容正文与知识条目
// v13：idx 用于错开取材窗口与写作视角，避免同类型典籍高度重合
function composeBook(w, type, subjectId, idx) {
  const person = (w.characters || []).find(c => c.id === subjectId);
  const n = Number(idx) || 0;
  const content = [], knowledge = [];
  let authorId = '', factionId = person ? person.factionId : '';
  const opener = BOOK_OPENERS[n % BOOK_OPENERS.length];
  const aspectList = BOOK_ASPECTS[type] || BOOK_ASPECTS.treatise;
  const aspect = aspectList[n % aspectList.length].replace(/^\s+/, '');
  const insight = BOOK_INSIGHTS[n % BOOK_INSIGHTS.length];
  if (type === 'biography' && person) {
    const evAll = person.events || [];
    const start = Math.max(0, evAll.length - 8 - (n % 3) * 2);
    const ev = evAll.slice(start, start + 6);
    content.push('《' + person.name + '传》');
    content.push(opener + '：' + (person.title ? person.title + '「' + person.name + '」' : person.name) + '，出身' + (person.origin || '平民') + (person.bio ? '。' + person.bio : '。'));
    if (person.systemId) {
      const sy = (w.systems || []).find(s => s.id === person.systemId);
      content.push('修' + (sy ? sy.name : '某体系') + '之道，境界至' + realmName(w, person) + '。');
    }
    content.push('本传侧重其' + aspect + '。');
    if (ev.length) content.push('生平要事：' + ev.map(e => '第' + (e.turn || 0) + '年，' + e.text).join('；') + '。');
    else content.push('其事迹散见于当代记载，尚待后人补录。');
    content.push('论曰：' + insight + '。');
    knowledge.push(person.name + '的生平事迹', aspect, (person.title || '身份') + '见闻');
    if (person.systemId) knowledge.push(realmName(w, person) + '的修行见闻');
    const scribes = (w.characters || []).filter(c => c.role === 'scholar' && c.status !== 'dead' && c.id !== person.id && (!factionId || c.factionId === factionId));
    authorId = scribes.length ? scribes[n % scribes.length].id : '';
  } else if (type === 'history') {
    const all = w.chronicle || [];
    const span = 10, start = Math.max(0, all.length - span - (n % 4) * 3);
    const items = all.slice(start, start + span);
    content.push('第' + w.turn + '年 · ' + aspect + '纪要');
    content.push('当世共' + (w.factions || []).length + '国并立，' + (w.geo || []).length + '处疆域。' + opener + '，述其' + aspect + '。');
    if (items.length) content.push('大事记：' + items.map(c => '第' + c.year + '年，' + c.title + (c.desc ? '——' + c.desc : '')).join('；') + '。');
    else content.push('未有详录，仅记其时势大局。');
    const causesAll = w.causality || [];
    const causes = causesAll.slice(Math.max(0, causesAll.length - 4 - (n % 3) * 2), Math.max(0, causesAll.length - 4 - (n % 3) * 2) + 3);
    if (causes.length) content.push('因果沿革：' + causes.map(c => c.cause + '，故' + c.effect).join('；') + '。');
    content.push('史官曰：' + insight + '。');
    knowledge.push('当代列国局势 · ' + aspect, '第' + w.turn + '年编年', '局势因果沿革');
    const scribes = (w.characters || []).filter(c => (c.role === 'scholar' || c.role === 'advisor') && c.status !== 'dead');
    authorId = scribes.length ? scribes[n % scribes.length].id : '';
  } else if (type === 'experience' && person) {
    const sy = (w.systems || []).find(s => s.id === person.systemId);
    const sysName = sy ? sy.name : (person.systemId ? '某体系' : '阅历');
    const realm = realmName(w, person);
    content.push('《' + sysName + '·' + aspect + '》');
    content.push('此编' + person.name + '（' + (realm || '行者') + '）所悟' + sysName + '之' + aspect + '。' + opener + '。');
    content.push('大要：' + (person.bio || '积年修行，略有所得') + '。');
    if (sy && sy.realms && sy.realms.length) {
      const from = n % Math.max(1, sy.realms.length - 1);
      content.push('境界阶梯（节录）：' + sy.realms.slice(from).join(' → ') + '。');
      knowledge.push(sy.realms.slice(from, from + 3).join('、') + '境界要义');
    }
    const ev = (person.events || []).slice(-3);
    if (ev.length) content.push('亲身经历：' + ev.map(e => e.text).join('；') + '。');
    content.push('心得：' + insight + '。学者宜自验之，不可尽信书。');
    knowledge.push(sysName + '·' + aspect, (realm || '入门') + '阶段心得', insight);
    authorId = person.id;
  } else {
    const topic = (subjectId && person) ? person.name : aspect;
    content.push('《' + topic + BOOK_TYPES[type].name + '》');
    content.push(opener + '，专论' + topic + '之' + aspect + '。');
    content.push('汇当代见闻而成，摭拾众说，以资后学。' + insight + '。');
    if (person && person.bio) content.push('参见' + person.name + '之事：' + person.bio);
    knowledge.push(topic + '·' + aspect, '当世见闻', insight);
    const scribes = (w.characters || []).filter(c => (c.role === 'scholar' || c.role === 'advisor') && c.status !== 'dead');
    authorId = scribes.length ? scribes[n % scribes.length].id : '';
  }
  return { content: content.join('\n'), knowledge: knowledge, authorId: authorId, factionId: factionId };
}
function writeBook(w, opts) {
  opts = opts || {};
  w.books = w.books || [];
  const type = BOOK_TYPES[opts.type] ? opts.type : 'treatise';
  const subjectId = String(opts.subjectId || '');
  const subject = (w.characters || []).find(c => c.id === subjectId);
  // v13：用已有典籍数量作为写作序号，错开取材与视角，避免内容高度重合
  const bookIdx = (w.books || []).filter(b => b.type === type).length;
  const composed = composeBook(w, type, subjectId, bookIdx);
  const authorId = opts.authorId || composed.authorId;
  const author = (w.characters || []).find(c => c.id === authorId);
  const quality = clamp(Math.round(Number(opts.quality) || (50 + (author ? Math.round(realmPower(w, author) * 40) : 10))), 0, 100);
  const book = {
    id: uid('bk'), title: String(opts.title || bookTitle(w, type, subject && subject.name)),
    type: type, authorId: authorId, subjectId: subjectId,
    factionId: opts.factionId || composed.factionId,
    year: Number(opts.year != null ? opts.year : w.turn) || 0,
    content: composed.content, knowledge: composed.knowledge,
    quality: quality, readers: []
  };
  w.books.push(book);
  // 因果链 + 编年史 + 作者传记事件
  addCausality(w, {
    type: 'culture', turn: w.turn,
    cause: (author ? author.name : '一位史官') + '记录' + (subject ? subject.name + '之事' : '当世之变'),
    effect: '《' + book.title + '》成书，知识流传后世',
    characterIds: [authorId, subjectId].filter(Boolean), factionIds: [book.factionId].filter(Boolean)
  });
  addChronicle(w, { year: w.turn, title: '《' + book.title + '》成书', desc: BOOK_TYPES[type].name + '，' + (author ? author.name + '撰' : '佚名撰'), category: 'culture', characterIds: [authorId].filter(Boolean) });
  if (author) addPersonEvent(author, w.turn, '撰成《' + book.title + '》');
  return book;
}
// 给人物追加生平事件（传记/AI 生成共用）
function addPersonEvent(person, turn, text) {
  if (!person) return;
  person.events = Array.isArray(person.events) ? person.events : [];
  person.events.push({ turn: Number(turn) || 0, text: String(text || '') });
  if (person.events.length > 30) person.events.shift();
}
// 角色研读典籍：把书中知识转化为经验/境界提升，并记录读者与因果
function readBook(w, bookId, charId) {
  const book = (w.books || []).find(b => b.id === bookId);
  const person = (w.characters || []).find(c => c.id === charId);
  if (!book || !person) return null;
  if ((book.readers || []).some(r => r.characterId === charId)) return null; // 已读过
  book.readers = book.readers || [];
  const base = Math.round(book.quality * 0.3 + (book.knowledge || []).length * 4);
  const learned = clamp(base + randInt(-3, 6), 1, 100);
  book.readers.push({ characterId: charId, year: w.turn, gain: learned });
  // 知识转化：有体系者提升境界进度，同时提升财富(学问声望)与科技贡献
  let realmUp = false;
  if (person.systemId) {
    const sy = (w.systems || []).find(s => s.id === person.systemId);
    const maxIdx = sy && sy.realms ? sy.realms.length - 1 : 20;
    if (learned >= 30 && (person.realm || 0) < maxIdx) {
      person.realm = clamp((person.realm || 0) + 1, 0, maxIdx);
      realmUp = true;
    }
  }
  person.wealth = Math.round((person.wealth || 0) + Math.round(learned * 0.2));
  person.knowledge = Array.isArray(person.knowledge) ? person.knowledge : [];
  (book.knowledge || []).forEach(k => { if (person.knowledge.indexOf(k) < 0) person.knowledge.push(k); });
  const gainText = realmUp ? '境界提升至' + realmName(w, person) : '学识大增';
  addPersonEvent(person, w.turn, '研读《' + book.title + '》，' + gainText);
  addCausality(w, {
    type: 'culture', turn: w.turn,
    cause: person.name + '研读《' + book.title + '》',
    effect: gainText + '（获得' + (book.knowledge || []).length + '条知识）',
    characterIds: [person.id, book.authorId].filter(Boolean), factionIds: [person.factionId].filter(Boolean)
  });
  return { learned: learned, realmUp: realmUp, knowledge: (book.knowledge || []).slice() };
}
// 推演中：每年有学识的角色可能把人物生平/时局/修行心得写成书
function maybeAutoWriteBooks(w, ctx) {
  if (!ctx || !ctx.crossYear) return;
  const scholars = (w.characters || []).filter(c => c.status !== 'dead' && (c.role === 'scholar' || c.role === 'advisor' || (c.realm || 0) >= 3));
  if (!scholars.length) return;
  const chance = clamp(0.18 + (w.env.information / 100) * 0.25, 0, 0.6);
  if (Math.random() > chance) return;
  const author = pick(scholars);
  const roll = Math.random();
  let type, subjectId = '';
  if (roll < 0.34) {
    // 传记：为一位有声望的人物作传
    const notable = (w.characters || []).filter(c => c.id !== author.id && ((c.events || []).length >= 2 || c.isRuler || (c.realm || 0) >= 2));
    if (!notable.length) return;
    type = 'biography'; subjectId = pick(notable).id;
  } else if (roll < 0.62 && (w.chronicle || []).length >= 3) {
    type = 'history';
  } else if ((author.realm || 0) >= 1 || author.systemId) {
    type = 'experience'; subjectId = author.id;
  } else {
    type = 'treatise';
  }
  // 避免同一对象重复成书
  if ((w.books || []).some(b => b.type === type && b.subjectId === subjectId && b.authorId === author.id)) return;
  writeBook(w, { type: type, subjectId: subjectId, authorId: author.id, factionId: author.factionId });
}
// v13：推演中角色主动研读典籍——解决"典籍库没人读"。
// 有学识/修炼体系/高境界的角色，每年按信息流通度与书质量概率研读一本未读过的书。
function maybeAutoReadBooks(w, ctx) {
  if (!ctx || !ctx.crossYear) return;
  const books = (w.books || []).filter(b => b.knowledge && b.knowledge.length);
  if (!books.length) return;
  const readers = (w.characters || []).filter(c => c.status !== 'dead' &&
    (c.role === 'scholar' || c.role === 'advisor' || c.systemId || (c.realm || 0) >= 1));
  if (!readers.length) return;
  const chance = clamp(0.25 + (w.env.information / 100) * 0.35, 0, 0.8);
  readers.forEach(c => {
    // 每人每年最多读一本
    if (Math.random() > chance) return;
    const unread = books.filter(b => !(b.readers || []).some(r => r.characterId === c.id));
    if (!unread.length) return;
    // 质量优先 + 轻微随机：高分书更可能被挑中
    const weighted = unread.map(b => ({ b: b, w: Math.max(1, (b.quality || 50) / 25 + Math.random()) }));
    weighted.sort((x, y) => y.w - x.w);
    const chosen = weighted[0].b;
    readBook(w, chosen.id, c.id);
  });
}

/* ---------------- 大陆平铺布局：新增地区互不重叠、平铺成整块大陆 ---------------- */
// 给定地区总数 n 与序号 i，返回蜂窝状平铺的坐标与半径（相邻板块相切而不重叠）
// 地图视图 1000×620；参数见文件顶部 CONTINENT_GRID，可保证 blob 噪声下不相交
function continentSlot(i, n) {
  const cols = Math.min(CONTINENT_GRID.maxCols, Math.max(1, Math.ceil(Math.sqrt(n))));
  const rows = Math.ceil(n / cols);
  const row = Math.floor(i / cols);
  let col = i % cols;
  const rowCount = Math.min(cols, n - row * cols);
  const { colStep, rowStep, rx, ry } = CONTINENT_GRID;
  const x0 = 500 - ((cols - 1) * colStep) / 2;
  const y0 = 310 - ((rows - 1) * rowStep) / 2;
  // 奇数行错开半格，形成蜂窝大陆；单行居中
  const offset = (row % 2) ? colStep / 2 : 0;
  const rowShift = (cols - rowCount) * colStep / 2;
  const x = Math.round(x0 + rowShift + col * colStep + offset);
  const y = Math.round(y0 + row * rowStep);
  return { x: clamp(x, 90, 930), y: clamp(y, 80, 550), rx, ry };
}
// v10：固定版图布局——地区位置由连续大陆剖分算法确定，不再重排/拖动
function reflowContinent(w) { invalidateTessellation(); tessellationOf(w); if (typeof syncCapitalPositions === "function") syncCapitalPositions(w); }
function layoutDomains(w) { invalidateTessellation(); tessellationOf(w); if (typeof syncCapitalPositions === "function") syncCapitalPositions(w); }

// 为新地区取一个不与任何现有地区重叠的槽位（找一个离"开垦者"最近的空位）
function nextContinentSlot(w, preferX, preferY) {
  const geos = w.geo || [];
  // 依次尝试扩大网格规模，取第一个满足间距的候选点
  for (let n = geos.length + 1; n <= geos.length + 8; n++) {
    const candidates = [];
    for (let i = 0; i < n; i++) {
      const slot = continentSlot(i, n);
      const clear = geos.every(g => {
        const dx = (g.x - slot.x) / (CONTINENT_GRID.colStep * 0.92);
        const dy = (g.y - slot.y) / (CONTINENT_GRID.rowStep * 0.92);
        return dx * dx + dy * dy > 1;
      });
      if (clear) candidates.push(slot);
    }
    if (candidates.length) {
      if (preferX != null && preferY != null) {
        candidates.sort((a, b) =>
          ((a.x - preferX) ** 2 + (a.y - preferY) ** 2) - ((b.x - preferX) ** 2 + (b.y - preferY) ** 2));
      }
      return candidates[0];
    }
  }
  return continentSlot(geos.length, geos.length + 1);
}

/* ---------------- v10：固定郡县版图（整块大陆 + 无缝拼接 + 势力色块） ----------------
   版图坐标由固定算法生成，不随拖动改变；每个地区是一块郡县，边界完全共享。
   与参考图一致：整块大陆上按势力着大色块，内部细分郡县边界。 */

function fixedRand(seed) {
  let s = seed >>> 0;
  return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
function convexHullPoints(pts) {
  if (pts.length < 3) return pts.slice();
  const arr = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  arr.forEach(p => { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
  for (let i = arr.length - 1; i >= 0; i--) { const p = arr[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// 固定大陆轮廓：椭圆骨架 + 确定性扰动，取凸包保证无缝裁剪
function continentBoundary() {
  if (_boundaryCache) return _boundaryCache;
  const rnd = fixedRand(20261220);
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const k = 0.86 + 0.16 * rnd();
    pts.push([500 + Math.cos(a) * 432 * k, 318 + Math.sin(a) * 268 * k]);
  }
  _boundaryCache = convexHullPoints(pts);
  return _boundaryCache;
}
function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// 固定候选点池：抖动网格 + 最远点采样，前 n 个始终稳定
function fixedSitePool() {
  if (_sitePoolCache) return _sitePoolCache;
  const boundary = continentBoundary();
  const rnd = fixedRand(881235);
  const cands = [];
  for (let y = 60; y <= 570; y += 46) {
    for (let x = 70; x <= 930; x += 52) {
      const p = [x + (rnd() - 0.5) * 26, y + (rnd() - 0.5) * 24];
      if (pointInPolygon(p, boundary)) cands.push(p);
    }
  }
  const pool = [];
  let first = cands[0] || [180, 310];
  cands.forEach(p => { if (p[0] < first[0]) first = p; });
  pool.push(first);
  while (pool.length < cands.length) {
    let best = null, bestD = -1;
    cands.forEach(p => {
      if (pool.indexOf(p) >= 0) return;
      let d = Infinity;
      pool.forEach(q => { const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (dd < d) d = dd; });
      if (d > bestD) { bestD = d; best = p; }
    });
    if (!best) break;
    pool.push(best);
  }
  _sitePoolCache = pool;
  return pool;
}
// 半平面裁剪（Sutherland-Hodgman）：保留 dist(p) <= 0 一侧
function clipHalfPlane(poly, dist) {
  const out = [];
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    const da = dist(a), db = dist(b);
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}
function polyCentroid(poly) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const f = p[0] * q[1] - q[0] * p[1];
    a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f;
  }
  if (Math.abs(a) < 1e-6) {
    const n = poly.length || 1;
    return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}
function pointsPath(pts) {
  if (!pts || !pts.length) return '';
  let d = 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
  for (let i = 1; i < pts.length; i++) d += ' L ' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
  return d + ' Z';
}

/* ---------------- v11：不规则曲线版图 ----------------
   设计要点：
   1) 每条 Voronoi 直边按「端点规范化 key」生成确定性扰动点，相邻板块共享同一条边时
      得到完全相同的点序列（遍历方向相反但几何重合），因此曲线严丝合缝、无缝无重叠。
   2) 子块细分只在渲染层做（局部 Voronoi），不增加 geo/report 数据模型，
      因此不会加剧推演卡顿——卡顿来自数据膨胀，而非 SVG 元素数量。           */
function organicEdgePoints(a, b, opts) {
  const detail = opts && opts.detail != null ? opts.detail : ORGANIC.detail;
  const amp = opts && opts.amp != null ? opts.amp : ORGANIC.amp;
  const ka = (Math.round(a[0] * 10) / 10) + ',' + (Math.round(a[1] * 10) / 10);
  const kb = (Math.round(b[0] * 10) / 10) + ',' + (Math.round(b[1] * 10) / 10);
  const forward = ka <= kb;
  const A = forward ? a : b, B = forward ? b : a;
  // key 必须与遍历方向无关：始终按字典序拼接，否则同一条边反向调用会得到不同扰动
  const key = forward ? (ka + '|' + kb) : (kb + '|' + ka);
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = fixedRand(h >>> 0);
  const dx = B[0] - A[0], dy = B[1] - A[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [];
  for (let i = 1; i <= detail; i++) {
    const t = i / (detail + 1);
    const w = (rnd() - 0.5) * 2 * amp * Math.sin(Math.PI * t);
    pts.push([A[0] + dx * t + nx * w, A[1] + dy * t + ny * w]);
  }
  return forward ? pts : pts.reverse();
}
// 把多边形每条边替换为有机扰动折线（不规则 N 边形，相邻板块严格无缝）
function organicPath(poly, opts) {
  if (!poly || poly.length < 3) return '';
  let d = 'M ' + poly[0][0].toFixed(1) + ' ' + poly[0][1].toFixed(1);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const mids = organicEdgePoints(a, b, opts);
    for (let k = 0; k < mids.length; k++) d += ' L ' + mids[k][0].toFixed(1) + ' ' + mids[k][1].toFixed(1);
    d += ' L ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
  }
  return d + ' Z';
}
// 单条边的有机曲线（用于国界描边，与郡县边界完全重合）
function organicEdgePath(a, b, opts) {
  const mids = organicEdgePoints(a, b, opts);
  let d = 'M ' + a[0].toFixed(1) + ' ' + a[1].toFixed(1);
  for (let k = 0; k < mids.length; k++) d += ' L ' + mids[k][0].toFixed(1) + ' ' + mids[k][1].toFixed(1);
  return d + ' L ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
}
// 单个 cell 内的局部 Voronoi 细分（渲染层，返回子多边形数组）
function subCellPolys(poly, seed, count) {
  if (!poly || poly.length < 3 || count <= 1) return [poly];
  const rnd = fixedRand((seed >>> 0) || 1);
  const c = polyCentroid(poly);
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const sites = [[c[0] + (rnd() - 0.5) * w * 0.12, c[1] + (rnd() - 0.5) * h * 0.12]];
  for (let i = 0; i < count - 1; i++) {
    const ang = (i / (count - 1)) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const rr = 0.26 + rnd() * 0.22;
    sites.push([c[0] + Math.cos(ang) * w * rr, c[1] + Math.sin(ang) * h * rr]);
  }
  return sites.map((s, i) => {
    let sub = poly.map(p => p.slice());
    for (let j = 0; j < sites.length; j++) {
      if (i === j) continue;
      const o = sites[j];
      const nx = o[0] - s[0], ny = o[1] - s[1];
      const mx = (s[0] + o[0]) / 2, my = (s[1] + o[1]) / 2;
      sub = clipHalfPlane(sub, p => nx * (p[0] - mx) + ny * (p[1] - my));
    }
    return sub;
  }).filter(s => s.length >= 3);
}
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// 生成整块大陆的无缝郡县剖分（Voronoi）
function buildTessellation(w) {
  const geos = (w && w.geo) || [];
  const factions = (w && w.factions) || [];
  const sig = geos.map(g => g.id + ':' + (g.ownerFactionId || '')).join('|') + '#' + factions.map(f => f.id).join(',');
  if (_tess && _tessSig === sig && _tessWorld === w) return _tess;
  const boundary = continentBoundary();
  const pool = fixedSitePool();
  const n = geos.length;
  if (!n) { _tess = { cells: [], byId: {}, boundary, edges: [] }; _tessSig = sig; _tessWorld = w; return _tess; }
  // 势力按索引成带，地区在带内按原顺序；站点按 x 排序，保证同势力领地相连
  const fidx = id => { const i = factions.findIndex(f => f.id === id); return i < 0 ? factions.length : i; };
  const order = geos.map((g, i) => ({ i, key: fidx(g.ownerFactionId) * 100000 + i })).sort((a, b) => a.key - b.key);
  const pts = pool.slice(0, n).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const sites = new Array(n);
  order.forEach((o, k) => { sites[o.i] = pts[k] || [500, 310]; });
  const cells = [], byId = {};
  for (let i = 0; i < n; i++) {
    const site = sites[i];
    let poly = boundary.map(p => p.slice());
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const other = sites[j];
      const nx = other[0] - site[0], ny = other[1] - site[1];
      const mx = (site[0] + other[0]) / 2, my = (site[1] + other[1]) / 2;
      const dist = p => nx * (p[0] - mx) + ny * (p[1] - my);
      poly = clipHalfPlane(poly, dist);
    }
    // v11：顶点精度对齐——相邻 cell 的共享交点浮点值可能有 1e-9 微差，
    // snap 到 0.1px 网格后完全一致，保证有机曲线 key 相同、边界严丝合缝
    poly = poly.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
    const c = polyCentroid(poly);
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const cell = { geoId: geos[i].id, poly, centroid: c, neighbors: [],
      rx: Math.max(12, (Math.max.apply(null, xs) - Math.min.apply(null, xs)) / 2),
      ry: Math.max(10, (Math.max.apply(null, ys) - Math.min.apply(null, ys)) / 2) };
    cells.push(cell); byId[cell.geoId] = cell;
    // 同步地区坐标（固定，不随拖动改变）
    geos[i].x = Math.round(c[0]); geos[i].y = Math.round(c[1]);
    geos[i].rx = Math.round(cell.rx); geos[i].ry = Math.round(cell.ry);
  }
  // 共享边表：用于绘制势力国界（不同势力之间加粗）
  const edgeMap = {};
  cells.forEach(cell => {
    const g = geos.find(x => x.id === cell.geoId);
    for (let k = 0; k < cell.poly.length; k++) {
      const a = cell.poly[k], b = cell.poly[(k + 1) % cell.poly.length];
      const key = [a, b].map(p => (Math.round(p[0] * 10) / 10) + ',' + (Math.round(p[1] * 10) / 10)).sort().join('|');
      (edgeMap[key] = edgeMap[key] || []).push({ a, b, owner: g ? g.ownerFactionId : '', geoId: cell.geoId });
    }
  });
  const edges = Object.keys(edgeMap).map(key => {
    const list = edgeMap[key];
    const owners = {};
    list.forEach(e => { owners[e.owner || '_'] = 1; });
    // 真正共享同一条边的两个郡县才互为邻居
    if (list.length === 2) {
      const c1 = byId[list[0].geoId], c2 = byId[list[1].geoId];
      if (c1 && c2 && c1.neighbors.indexOf(list[1].geoId) < 0) c1.neighbors.push(list[1].geoId);
      if (c2 && c1 && c2.neighbors.indexOf(list[0].geoId) < 0) c2.neighbors.push(list[0].geoId);
    }
    return { a: list[0].a, b: list[0].b, border: Object.keys(owners).length > 1 };
  });
  _tess = { cells, byId, boundary, edges }; _tessSig = sig; _tessWorld = w;
  return _tess;
}
function tessellationOf(w) { return buildTessellation(w); }
function invalidateTessellation() { _tess = null; _tessSig = ''; }
function geoCellPath(g) {
  const cell = _tess && _tess.byId && _tess.byId[g.id];
  return cell && cell.poly.length ? pointsPath(cell.poly) : '';
}
function continentBasePathFixed(w) { return pointsPath(tessellationOf(w).boundary); }

/* ---------------- 多样化国名生成 ---------------- */
function genNationName(w, hint) {
  const used = new Set((w.factions || []).map(f => f.name));
  // 三段式：前缀 + 核心 + 政体；也可纯前缀 + 政体
  const make = () => {
    const style = randInt(0, 3);
    const prefix = pick(NATION_PREFIX);
    if (style === 0) return prefix + pick(NATION_FORM);
    if (style === 1) return prefix + pick(NATION_MID) + pick(NATION_CORE) + pick(NATION_FORM);
    if (style === 2 && hint) return String(hint).replace(/(新垦地|边陲|拓荒|远境|开拓|新城|新市|移民).*$/, '') + pick(NATION_FORM);
    return prefix + pick(NATION_CORE) + pick(NATION_FORM);
  };
  for (let i = 0; i < 40; i++) {
    const name = make();
    if (name && !used.has(name)) return name;
  }
  return pick(NATION_PREFIX) + (w.factions.length + 1) + pick(NATION_FORM);
}

/* ---------------- v6：势力规模 / 超凡描述 / 地形 ---------------- */
// 依人口规模推断势力等级
function inferScale(pop) {
  const p = Number(pop) || 0;
  if (p < FACTION_SCALES.tiny.max) return 'tiny';
  if (p < FACTION_SCALES.small.max) return 'small';
  if (p < FACTION_SCALES.medium.max) return 'medium';
  if (p < FACTION_SCALES.large.max) return 'large';
  return 'huge';
}
// 是否为水域地形（海/湖不可建国、不可驻军承载）
function isWaterGeo(g) {
  const t = g && g.type ? g.type : 'continent';
  return t === 'sea' || t === 'lake';
}
// 生成一段超凡描述（用于地区/势力/自动补全）
function genSupernaturalDesc(hint) {
  const body = hint ? pick(SUPER_DESC_BODY) : pick(SUPER_DESC_BODY);
  return pick(SUPER_DESC_PREFIX) + body + pick(SUPER_DESC_SUFFIX);
}
// 生成一块地形（供新增大陆/海/山川使用）
function makeGeo(w, opts) {
  opts = opts || {};
  const type = GEO_TYPES[opts.type] ? opts.type : 'continent';
  const def = GEO_TYPES[type];
  const slot = opts.slot || nextContinentSlot(w);
  const scale = clamp(Number(opts.scale) || 1, 0.4, 2.6);
  return {
    id: uid('geo'),
    name: opts.name || (def.name + ' ' + ((w.geo || []).length + 1)),
    desc: opts.desc || '',
    type: type,
    supernatural: opts.supernatural || '',
    scale: scale,
    color: opts.color || def.color,
    customs: opts.customs || '', laws: opts.laws || '',
    ownerFactionId: opts.ownerFactionId || '',
    capacity: Math.max(1000, Math.round(Number(opts.capacity || GEO_CAPACITY_DEFAULT * def.capacity))),
    x: slot.x, y: slot.y,
    rx: Math.round(slot.rx * scale), ry: Math.round(slot.ry * scale),
    elevation: opts.elevation != null ? Math.round(Number(opts.elevation)) : GEO_ELEVATION_DEFAULT[type]
  };
}

/* ---------------- v7：派系 / 家族宗门辅助 ---------------- */
// 派系名称词库（常量定义已移至文件顶部）
function makeClique(name, ideology, influence, extra) {
  return Object.assign({
    id: uid('clq'), name: name || (pick(CLIQUE_NAME_A) + pick(CLIQUE_NAME_B)),
    ideology: CLIQUE_IDEOLOGIES[ideology] ? ideology : pick(CLIQUE_IDEO_KEYS),
    influence: clamp(Math.round(Number(influence) || 20), 0, 100),
    loyalty: randInt(45, 80),
    leaderId: '', status: 'active', foundedTurn: 0
  }, extra || {});
}
function makeSubOrg(type, name, influence, extra) {
  const t = SUBORG_TYPES[type] ? type : 'family';
  return Object.assign({
    id: uid('org'), name: name || (pick(SUBORG_NAME_A) + SUBORG_NAME_B[t]),
    type: t, influence: clamp(Math.round(Number(influence) || 15), 0, 100),
    leaderId: '', desc: '', foundedTurn: 0
  }, extra || {});
}
// 依势力规模/政体生成初始派系（大国派系更多）
function seedCliques(w, f) {
  if (! Array.isArray(f.cliques)) f.cliques = [];
  const n = f.scale === 'huge' ? 4 : f.scale === 'large' ? 3 : 2;
  const usedIdeo = [];
  for (let i = 0; i < n; i++) {
    let ideo = pick(CLIQUE_IDEO_KEYS);
    let guard = 0;
    while (usedIdeo.indexOf(ideo) >= 0 && guard++ < 10) ideo = pick(CLIQUE_IDEO_KEYS);
    usedIdeo.push(ideo);
    const c = makeClique(
      i === 0 ? '主流' : pick(CLIQUE_NAME_A) + pick(CLIQUE_NAME_B),
      ideo, i === 0 ? randInt(45, 65) : randInt(12, 35),
      { foundedTurn: w.turn }
    );
    f.cliques.push(c);
  }
  // 为派系指派领袖（在势力人物中）
  assignCliqueLeaders(w, f);
}
// 依规模生成初始家族宗门（大势力才有）
function seedSubOrgs(w, f) {
  if (! Array.isArray(f.subOrgs)) f.subOrgs = [];
  const big = f.scale === 'huge' || f.scale === 'large';
  if (!big) return;
  const n = f.scale === 'huge' ? randInt(3, 5) : randInt(1, 3);
  const types = w.systems && w.systems.length ? SUBORG_TYPE_KEYS : SUBORG_TYPE_KEYS.filter(k => k !== 'sect' && k !== 'academy');
  for (let i = 0; i < n; i++) {
    const o = makeSubOrg(pick(types), null, randInt(10, 40), { foundedTurn: w.turn });
    o.desc = SUBORG_TYPES[o.type].desc;
    f.subOrgs.push(o);
  }
  assignSubOrgLeaders(w, f);
}
// 为派系/家族宗门指派领袖（优先真人，其次生成人物）
function assignCliqueLeaders(w, f) {
  const people = (w.characters || []).filter(c => c.status === 'alive' && c.factionId === f.id);
  (f.cliques || []).forEach(c => {
    if (c.leaderId && people.some(p => p.id === c.leaderId)) return;
    if (people.length) c.leaderId = pick(people).id;
  });
}
function assignSubOrgLeaders(w, f) {
  const people = (w.characters || []).filter(c => c.status === 'alive' && c.factionId === f.id);
  (f.subOrgs || []).forEach(o => {
    if (o.leaderId && people.some(p => p.id === o.leaderId)) return;
    if (people.length) o.leaderId = pick(people).id;
  });
}

/* ---------------- 政体（体系）与行政部门辅助 ---------------- */
// 依据世界社会逻辑与势力特质，为新势力选择初始政体
function pickInitialRegime(w) {
  const logic = (w.culture && w.culture.logic) || 'power';
  const note = String((w.culture && w.culture.logicNote) || '') + String((w.culture && w.culture.description) || '') + String(w.description || '');
  const map = {
    power: ['military', 'monarchy', 'oligarchy'],
    wealth: ['oligarchy', 'republic', 'monarchy'],
    faith: ['theocracy', 'monarchy', 'tribal'],
    tech: ['technocracy', 'republic', 'oligarchy'],
    lineage: ['monarchy', 'empire', 'tribal'],
    law: ['republic', 'empire', 'technocracy'],
    survival: ['tribal', 'military', 'oligarchy']
  };
  const pool = (map[logic] || REGIME_KEYS).slice();
  // 若设定文本明确提到某政体，优先采用
  REGIME_KEYS.forEach(k => { if (note.includes(REGIMES[k].name)) pool.unshift(k); });
  return pick(pool);
}
// 依政体生成初始行政部门（带设立年份）
function initialBureaus(regimeKey, turn) {
  const keys = (REGIMES[regimeKey] || REGIMES.tribal).bureaus;
  return keys.map(k => ({ key: k, foundedTurn: turn, status: 'active' }));
}
// 势力当前在任的部门长官（官员）
function bureauHead(w, f, bureauKey) {
  const bureau = (f.bureaus || []).find(b => b.key === bureauKey && b.status === 'active');
  if (!bureau) return null;
  return (w.characters || []).find(c => c.status === 'alive' && c.factionId === f.id && c.bureauId === bureauKey) || null;
}

/* ---------------- 特殊情境催生新种族 ---------------- */
function spawnRace(w, trigger, opts) {
  w.races = w.races || [];
  if (w.races.length >= 16) return null;
  const used = new Set(w.races.map(r => r.name));
  let name = '';
  for (let i = 0; i < 30; i++) {
    const candidate = pick(RACE_NAME_A) + pick(RACE_NAME_B);
    if (!used.has(candidate)) { name = candidate; break; }
  }
  if (!name) name = '新族' + (w.races.length + 1);
  const traits = [];
  const t1 = pick(RACE_TRAIT_POOL); traits.push(t1);
  const t2 = pick(RACE_TRAIT_POOL); if (t2 !== t1) traits.push(t2);
  const bonuses = {};
  ATTRS.forEach(a => { bonuses[a.key] = 0; });
  traits.forEach(t => {
    const def = TRAIT_PRESETS[t] || {};
    ATTRS.forEach(a => { bonuses[a.key] = Math.round(((def[a.key] || 0) * 0.4) * 10) / 10; });
  });
  const race = Object.assign({
    id: uid('race'), name: name,
    desc: '诞生于第 ' + w.turn + ' 年的特殊情境：' + (trigger || '未知异变') + '。',
    popDesc: '新兴族群，人口尚少，正于大陆各处繁衍。',
    color: pick(PALETTE), traits: traits.join(','), bonuses: bonuses,
    origin: trigger || '未知异变', bornTurn: w.turn
  }, opts || {});
  w.races.push(race);
  pushLog(w, '新族', '特殊情境「' + (trigger || '未知异变') + '」催生新种族「' + name + '」。');
  addChronicle(w, { year: w.turn, title: '新种族「' + name + '」诞生', desc: '因「' + (trigger || '未知异变') + '」，新种族「' + name + '」出现在这片世界。', category: 'culture', auto: true });
  addCausality(w, { type: 'race', cause: trigger || '未知异变', effect: '新种族「' + name + '」诞生（特质：' + traits.join('、') + '）' });
  return race;
}

function layoutPositions(factions) {
  const positions = {};
  const n = Math.max(factions.length, 1);
  const r = Math.min(190, 80 + n * 20);
  factions.forEach((f, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    positions[f.id] = {
      x: clamp(Math.round(500 + r * Math.cos(angle)), 70, 930),
      y: clamp(Math.round(310 + r * Math.sin(angle)), 60, 560)
    };
  });
  return positions;
}

function makeRelations(factions) {
  const r = {};
  for (let i = 0; i < factions.length; i++) {
    for (let j = i + 1; j < factions.length; j++) {
      r[pairKey(factions[i].id, factions[j].id)] = 'neutral';
    }
  }
  return r;
}

// 新建世界：默认完全空白，由用户点击各标签自行编写（不再预置任何内容）
function createWorld(name, genre, description) {
  return {
    id: uid('w'), name: name, genre: genre || '自定义', description: description || '',
    createdAt: Date.now(), turn: 0, month: 1, day: 1, timeUnit: 'year', // v7：年/月/日 + 推演单位
    env: { resources: 60, harshness: 35, tech: 45, order: 55, information: 50, population: 50, eventRate: 55 },
    culture: defaultCulture(),
    races: [], customEvents: [], traitDefs: [], rules: [],
    factions: [], relations: {}, baseRelations: {}, mapPositions: {},
    systems: [], geo: [], timeline: [],
    characters: [], chronicle: [],
    books: [],   // v12：典籍（传记/史书/经验书），由世界中的角色撰述，可被角色研读获取知识
    cosmos: { bodies: [] },
    causality: [], evolution: { systemPolicy: 'auto', lastSystemTurn: 0 },
    // v8：地图风格、分级汇报、地方势力；v11：版图视觉细分密度
    mapStyle: 'county', mapSubdivision: ORGANIC.subDefault, reports: [], localPowers: [],
    reportCursor: { turn: 0, month: 1, day: 1 },
    history: [], logs: [], lastDeltas: {}, isBlank: true
  };
}

// 仅为首次打开的示例世界填充内容（新建世界不会调用）
function populateDemo(w) {
  w.isBlank = false;
  w.races = defaultRaces();
  // 体系：默认修仙 + 魔法
  w.systems = [
    { id: 'sys_cult', name: '修仙', desc: SYSTEM_PRESETS.cultivation.desc, realms: SYSTEM_PRESETS.cultivation.realms.slice() },
    { id: 'sys_magic', name: '魔法', desc: SYSTEM_PRESETS.magic.desc, realms: SYSTEM_PRESETS.magic.realms.slice() }
  ];
  w.culture.currencies = [
    { id: 'cur_base', name: '星晶', symbol: '晶', region: '破碎大陆通用', rate: 1, value: 62, inflation: 18, isBase: true },
    { id: uid('cur'), name: '王庭金镑', symbol: '镑', region: '晨曦王庭', rate: 1.2, value: 66, inflation: 12, isBase: false },
    { id: uid('cur'), name: '军团铜记', symbol: '铜', region: '铁誓军团', rate: 0.8, value: 55, inflation: 22, isBase: false }
  ];
  w.culture.atmosphere = 'eerie';
  w.culture.atmosphereNote = '遗迹中的低语在夜里变得更加清晰。';
  w.culture.logic = 'tech';
  w.culture.logicNote = '学会掌握失传技术，因而拥有超凡话语权。';
  w.culture.notes = [{ id: uid('n'), key: '魔法税', value: '施法者需向王庭缴纳十分之一收入' }];
  w.rules = [
    { id: uid('r'), name: '遗迹复苏', aspect: 'tech', value: 62, desc: '古代遗物重新激活，技术与魔法更易突破' },
    { id: uid('r'), name: '边境紧张', aspect: 'conflict', value: 58, desc: '各方摩擦增加，武装冲突更频繁' }
  ];
  w.culture.supernatural = '上古遗迹中残留的"星辉之力"是这个世界超凡力量的源头：修士借灵脉施法，每使用一次力量都会在天空留下细微的星痕；越是强大的存在，越会受到"遗迹低语"的侵蚀。科技与魔法并存，但普通人难以承受直接接触遗迹核心。';
  w.geo = [
    { id: uid('geo'), name: '曙光平原', desc: '王庭所在的肥沃谷地', type: 'plain', supernatural: '平原中央的晨曦石柱每逢日出会自发共鸣，被王庭奉为神迹。', color: '#e8b45c', customs: '日出时分行加冕礼，敬奉光之神', laws: '王权至上，什一税入律', x: 330, y: 220, rx: 130, ry: 90, capacity: 420000 },
    { id: uid('geo'), name: '铁誓荒原', desc: '军团盘踞的边境冻土', type: 'tundra', supernatural: '冻土深处封冻着一支远古军团的亡魂，狂风之夜可听见金戈之声。', color: '#9fb8c4', customs: '以战功论尊卑，成年礼为第一场胜仗', laws: '军法严苛，临阵退缩者逐出部族', x: 700, y: 200, rx: 140, ry: 95, capacity: 300000 },
    { id: uid('geo'), name: '星辉群岛', desc: '学会掌控的浮空列岛', type: 'island', supernatural: '岛屿悬浮于灵脉节点之上，星辉学会在此观测到可扭曲重力的星象。', color: '#6fb59a', customs: '以观测星象决定庆典日期', laws: '知识共享，禁止私藏典籍', x: 560, y: 440, rx: 120, ry: 85, capacity: 240000 },
    { id: uid('geo'), name: '裂谷山脉', desc: '横亘大陆中部的险峻山岭', type: 'mountain', supernatural: '山脉裂隙中涌动着失控的元素乱流，是天然的超凡试炼场。', color: '#9a8c7a', customs: '山民以岩纹占卜吉凶', laws: '矿脉归部族共有', x: 500, y: 320, rx: 90, ry: 70, capacity: 180000 },
    { id: uid('geo'), name: '镜月湖', desc: '倒映天象的古老湖泊', type: 'lake', supernatural: '湖面在不同月相下会映出未来的碎片，先知们常来此观湖占卜。', color: '#4f8fc4', customs: '月圆之夜禁渔', laws: '湖水不得用于施法', x: 380, y: 430, rx: 78, ry: 58, capacity: 90000 }
  ];
  w.factions = [
    makeFaction('晨曦王庭', PALETTE[1], '虔诚, 保守', { population: 420000, wealth: 1480000, military: 58000, tech: 42, influence: 66, morale: 64 }, { human: 70, elf: 30 }, { policy: '以仁德安抚领民，倚仗信仰维系王权，谨慎扩张', goal: '重振王庭荣光，统一破碎大陆', homeGeoId: w.geo[0].id }),
    makeFaction('铁誓军团', PALETTE[2], '好战, 坚韧', { population: 310000, wealth: 960000, military: 82000, tech: 38, influence: 52, morale: 70 }, { orc: 60, dwarf: 40 }, { policy: '军事扩张，以战养战，崇尚铁血与征服', goal: '夺取遗迹，建立军国霸业', homeGeoId: w.geo[1].id }),
    makeFaction('星辉学会', PALETTE[3], '智慧, 魔法', { population: 260000, wealth: 1240000, military: 34000, tech: 82, influence: 50, morale: 58 }, { elf: 80, human: 20 }, { policy: '钻研科技与魔法，以学术研究引领世界', goal: '揭开遗迹之谜，垄断失落知识', homeGeoId: w.geo[2].id })
  ];
  // 势力占领地区：版图归属
  w.geo[0].ownerFactionId = w.factions[0].id;
  w.geo[1].ownerFactionId = w.factions[1].id;
  w.geo[2].ownerFactionId = w.factions[2].id;
  // v10：示例世界补足细分郡县，形成参考图那样"势力大色块 + 内部郡县细界"
  const countyNames = [
    '曦光郡','白露郡','金穗郡','崇文郡','望舒郡','临渊郡','曜日郡','承平郡',
    '铁壁郡','寒锋郡','玄甲郡','漠北郡','鹰扬郡','断岳郡','黑水郡','戎武郡',
    '星渚郡','云梦郡','青冥郡','观星郡','灵汐郡','霜华郡','归墟郡','万象郡'
  ];
  const countyTypes = ['plain', 'continent', 'forest', 'plain', 'tundra'];
  countyNames.forEach((nm, i) => {
    const owner = w.factions[i % 3].id;
    w.geo.push({
      id: uid('geo'), name: nm, desc: nm + '之地', type: countyTypes[i % countyTypes.length],
      supernatural: '', color: '', customs: '', laws: '',
      ownerFactionId: owner, scale: 1,
      capacity: Math.max(1000, Math.round(GEO_CAPACITY_DEFAULT * (0.6 + (i % 4) * 0.16))),
      x: 500, y: 310, rx: 70, ry: 50, elevation: GEO_ELEVATION_DEFAULT[countyTypes[i % countyTypes.length]]
    });
  });
  // 固定剖分：整块大陆无缝拼接，位置由算法确定
  reflowContinent(w);
  w.relations = makeRelations(w.factions);
  w.relations[pairKey(w.factions[0].id, w.factions[1].id)] = 'enemy';
  w.relations[pairKey(w.factions[1].id, w.factions[2].id)] = 'enemy';
  w.relations[pairKey(w.factions[0].id, w.factions[2].id)] = 'ally';
  w.baseRelations = Object.assign({}, w.relations);
  w.mapPositions = {};
  w.factions.forEach(f => {
    f.capitalGeoId = f.homeGeoId;
    f.capitalLocked = true;
    const home = (w.geo || []).find(g => g.id === f.capitalGeoId);
    w.mapPositions[f.id] = home ? { x: home.x, y: home.y - 4 } : { x: 500, y: 310 };
  });
  // v8：王国内部每个地方都有不同的地方势力，城市/乡村归其管辖
  w.mapStyle = 'county';
  w.reports = [];
  w.localPowers = [];
  w.reportCursor = { turn: 0, month: 1, day: 1 };
  w.geo.forEach(g => seedLocalPowers(w, g));
  addReport(w, { level: 'world', category: 'politics', title: '开国元年 · 世界局势总报', detail: '三大势力割据破碎大陆，边境摩擦与遗迹之争构成世界主线。', cause: '上古魔法衰退后，诸势力围绕遗迹与资源重新划分疆域。', impact: '世界进入长期均势，任何边境冲突都可能改写版图。' });
  w.factions[0].systemId = 'sys_cult'; w.factions[1].systemId = 'sys_cult'; w.factions[2].systemId = 'sys_magic';
  // 示例世界政体与行政部门
  const demoRegimes = ['monarchy', 'military', 'technocracy'];
  const demoScale = ['large', 'large', 'medium'];
  const demoSuper = [
    '王庭声称其统治合法性来自晨曦石柱的神谕，历代君主皆能借石柱之力进行有限的预言。',
    '军团掌握着将亡魂之力注入兵器的秘法，但使用者会逐渐被亡魂侵蚀心智。',
    '学会以科学方法研究星辉之力，建立了可复现的"星文术式"体系，主张超凡应当被标准化。'
  ];
  w.factions.forEach((f, i) => {
    f.foundedTurn = 0;
    f.scale = demoScale[i];
    f.supernatural = demoSuper[i];
    f.regime = demoRegimes[i];
    f.regimeTurn = 0;
    f.bureaus = initialBureaus(f.regime, 0);
    f.regimeHistory = [{ turn: 0, from: '', to: f.regime, cause: '开国建制' }];
  });
  w.characters = [
    makePerson('阿尔文一世', { title: '晨曦之王', origin: '王族', factionId: w.factions[0].id, raceId: 'human', age: 28, role: 'leader', systemId: 'sys_cult', realm: 3, isRuler: true, bio: '自遗迹之战中归来的年轻君主，誓言重振王庭荣光。', events: [{ turn: 0, text: '继承晨曦王庭，加冕为王。' }] }),
    makePerson('铁腕·卡洛', { title: '军团统帅', origin: '军人', factionId: w.factions[1].id, raceId: 'orc', age: 45, role: 'general', systemId: 'sys_cult', realm: 2, isRuler: true, bio: '出身行伍的统帅，信奉以战止战。', events: [{ turn: 0, text: '凭战功成为铁誓军团统帅。' }] }),
    makePerson('星语者·伊莱', { title: '首席学者', origin: '学者', factionId: w.factions[2].id, raceId: 'elf', age: 132, role: 'scholar', systemId: 'sys_magic', realm: 6, isRuler: true, bio: '破解古代星文的学者，掌握诸多失传知识，已臻大魔导之境，一身汇集万千星辉伟力。', events: [{ turn: 0, text: '破解古代星文，执掌星辉学会，臻至大魔导之境。' }] }),
    makePerson('侍月者·莉娜', { title: '神殿先知', origin: '神谕者', factionId: w.factions[0].id, raceId: 'human', age: 24, role: 'prophet', systemId: 'sys_cult', realm: 2, bureauId: 'rites', bio: '能听见遗迹低语的预言者，其谶语常影响王庭决策。', events: [{ turn: 0, text: '因能聆听遗迹低语，被礼部聘为神殿先知。' }] }),
    makePerson('沈砚', { title: '王庭丞相', origin: '贵族', factionId: w.factions[0].id, raceId: 'human', age: 52, role: 'chancellor', bureauId: 'chancellor', bio: '出身旧贵族的能臣，善理财政与吏治，是阿尔文一世倚重的臂膀。', events: [{ turn: 0, text: '受新王任命，总揽相府，主持朝政。' }] }),
    makePerson('石敢', { title: '军务院总管', origin: '军人', factionId: w.factions[1].id, raceId: 'dwarf', age: 48, role: 'general', bureauId: 'military', bio: '军团中最擅长营造与后勤的老兵，掌管军务院。', events: [{ turn: 0, text: '因战功与匠艺出任军务院总管。' }] }),
    makePerson('叶知微', { title: '学宫祭酒', origin: '学者', factionId: w.factions[2].id, raceId: 'elf', age: 96, role: 'scholar', bureauId: 'academy', bio: '学会中辈分最高的学者，主持学宫，门下弟子遍布诸地。', events: [{ turn: 0, text: '被推举为学宫祭酒，执掌学术。' }] })
  ];
  // v7：示例势力的派系与家族宗门（在人物创建后指派领袖）
  w.factions.forEach(f => { seedCliques(w, f); seedSubOrgs(w, f); });
  // 生成精细简介
  w.characters.forEach(c => { c.summary = buildPersonSummary(w, c); });
  w.factions[0].rulerId = w.characters[0].id;
  w.factions[1].rulerId = w.characters[1].id;
  w.factions[2].rulerId = w.characters[2].id;
  w.cosmos = { bodies: [
    { id: uid('body'), name: '破碎大陆', color: '#5dd6c4', size: 1.3, orbit: 4, angle: 0, speed: 0.06, ownerFactionId: '', desc: '故事的主舞台，三大势力割据的大陆世界。', continents: [
      { id: uid('ct'), name: '曙光平原', ownerFactionId: w.factions[0].id, desc: '王庭沃土', color: '#e8b45c', seed: 1 },
      { id: uid('ct'), name: '铁誓荒原', ownerFactionId: w.factions[1].id, desc: '军团冻土', color: '#e0695c', seed: 2 },
      { id: uid('ct'), name: '星辉群岛', ownerFactionId: w.factions[2].id, desc: '学者浮岛', color: '#7aa9e8', seed: 3 }
    ] },
    { id: uid('body'), name: '遗迹星', color: '#b98ce0', size: 0.8, orbit: 7.5, angle: 2.1, speed: 0.045, ownerFactionId: w.factions[2].id, desc: '古代文明遗留的机械星球，归属星辉学会。', continents: [
      { id: uid('ct'), name: '核心遗迹区', ownerFactionId: w.factions[2].id, desc: '遗迹核心', color: '#b98ce0', seed: 11 }
    ] }
  ] };
}

function normalizeWorld(w) {
  w.id = w.id || uid('w');
  w.name = w.name || '未命名世界';
  w.genre = w.genre || '自定义';
  w.description = w.description || '';
  w.turn = Number(w.turn) || 0;
  w.month = clamp(Math.round(Number(w.month) || 1), 1, 12);
  w.day = clamp(Math.round(Number(w.day) || 1), 1, 30);
  w.timeUnit = TIME_UNITS[w.timeUnit] ? w.timeUnit : 'year';
  // v8：地图风格与分级汇报
  w.mapStyle = MAP_STYLES[w.mapStyle] ? w.mapStyle : 'county';
  // v11：版图视觉细分密度（1/3/5/8，仅影响渲染，不影响数据与推演）
  w.mapSubdivision = [1, 3, 5, 8].includes(Number(w.mapSubdivision)) ? Number(w.mapSubdivision) : ORGANIC.subDefault;
  w.reports = Array.isArray(w.reports) ? w.reports.filter(r => r && typeof r === 'object') : [];
  w.reports.forEach(r => {
    r.id = r.id || uid('rp');
    r.level = REPORT_LEVELS[r.level] ? r.level : 'other';
    r.category = REPORT_CATS[r.category] ? r.category : 'other';
    r.title = String(r.title || '');
    r.detail = String(r.detail || '');
    r.cause = String(r.cause || '');
    r.impact = String(r.impact || '');
    r.entityId = String(r.entityId || '');
    r.entityName = String(r.entityName || '');
    r.stamp = String(r.stamp || ('第' + (Number(r.turn) || 0) + '年'));
    r.factionIds = Array.isArray(r.factionIds) ? r.factionIds : [];
  });
  w.localPowers = Array.isArray(w.localPowers) ? w.localPowers.filter(p => p && typeof p === 'object') : [];
  w.reportCursor = w.reportCursor && typeof w.reportCursor === 'object' ? w.reportCursor : { turn: w.turn, month: w.month, day: w.day };
  w.env = w.env || {};
  ENV_DEFS.forEach(d => { w.env[d.key] = clamp(Number(w.env[d.key]) || 0, 0, 100); });
  const defaults = defaultCulture();
  w.culture = w.culture || {};
  // 多货币：兼容旧的单货币结构
  if (!Array.isArray(w.culture.currencies) || !w.culture.currencies.length) {
    const old = w.culture.currency || defaults.currencies[0];
    w.culture.currencies = [Object.assign({ id: 'cur_base', region: '通用', rate: 1, isBase: true }, old)];
  }
  w.culture.currencies.forEach(c => {
    c.id = c.id || uid('cur');
    c.name = String(c.name || '货币');
    c.symbol = String(c.symbol || '¤');
    c.region = String(c.region || '通用');
    c.rate = Math.max(0.0001, Number(c.rate) || 1);
    c.value = clamp(Number(c.value) || 0, 0, 100);
    c.inflation = clamp(Number(c.inflation) || 0, 0, 100);
    // v7：价格指数（100 = 初始购买力，越高越贬值）、发行量、通胀历史
    c.priceIndex = Math.max(1, Number(c.priceIndex) || 100);
    c.supply = Math.max(0, Math.round(Number(c.supply) || 1000000));
    c.history = Array.isArray(c.history) ? c.history.slice(-60) : [];
  });
  if (!w.culture.currencies.some(c => c.isBase)) w.culture.currencies[0].isBase = true;
  w.culture.currency = baseCurrency(w.culture);
  if (!STRUCTURES[w.culture.structure]) w.culture.structure = defaults.structure;
  if (!ATMOSPHERES[w.culture.atmosphere]) w.culture.atmosphere = defaults.atmosphere;
  if (!LOGICS[w.culture.logic]) w.culture.logic = defaults.logic;
  w.culture.structureNote = String(w.culture.structureNote || '');
  w.culture.atmosphereNote = String(w.culture.atmosphereNote || '');
  w.culture.logicNote = String(w.culture.logicNote || '');
  w.culture.supernatural = String(w.culture.supernatural || '');
  w.culture.notes = Array.isArray(w.culture.notes) ? w.culture.notes : [];
  w.culture.notes.forEach(n => { n.id = n.id || uid('n'); n.key = String(n.key || ''); n.value = String(n.value || ''); });

  // 地理区域（v6：地形类型 / 超凡描述 / 自定义大小）
  w.geo = Array.isArray(w.geo) ? w.geo : [];
  w.geo.forEach((g, i) => {
    g.id = g.id || uid('geo');
    g.name = String(g.name || '未命名区域');
    g.desc = String(g.desc || '');
    if (!GEO_TYPES[g.type]) g.type = 'continent'; // 旧档迁移为大陆
    g.type = String(g.type);
    g.supernatural = String(g.supernatural || '');
    g.scale = clamp(Number(g.scale) || 1, 0.4, 2.6);
    // v7：海拔（米）——分层设色地形图依此着色；旧档按地形类型推断
    g.elevation = Math.round(Number(g.elevation) || GEO_ELEVATION_DEFAULT[g.type] || 320);
    const tdef = GEO_TYPES[g.type];
    g.color = /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : tdef.color;
    g.customs = String(g.customs || '');
    g.laws = String(g.laws || '');
    g.ownerFactionId = String(g.ownerFactionId || '');
    g.capacity = Math.max(1000, Math.round(Number(g.capacity) || GEO_CAPACITY_DEFAULT * tdef.capacity));
    const angle = (i / Math.max(w.geo.length, 1)) * Math.PI * 2 - Math.PI / 2;
    g.x = clamp(Number(g.x) || Math.round(500 + 300 * Math.cos(angle)), 60, 940);
    g.y = clamp(Number(g.y) || Math.round(310 + 190 * Math.sin(angle)), 60, 560);
    g.rx = clamp(Number(g.rx) || Math.round(95 * g.scale), 40, 300);
    g.ry = clamp(Number(g.ry) || Math.round(68 * g.scale), 30, 240);
    // v8：地区内的城市 / 市镇 / 乡村，以及地方势力（王国内部的不同势力）
    g.settlements = Array.isArray(g.settlements) ? g.settlements.filter(s => s && typeof s === 'object') : [];
    g.settlements.forEach(s => {
      s.id = s.id || uid('st');
      s.name = String(s.name || '聚落');
      s.type = SETTLEMENT_TYPES[s.type] ? s.type : 'village';
      s.geoId = g.id;
      s.factionId = String(s.factionId || g.ownerFactionId || '');
      s.localPowerId = String(s.localPowerId || '');
      s.population = Math.max(50, Math.round(Number(s.population) || 1000));
    });
    if (!g.settlements.length) ensureSettlements(w, g);
    if (!w.isBlank) seedLocalPowers(w, g);
  });
  // v8：地方势力归一化（与地区/聚落双向绑定）
  w.localPowers = w.localPowers.filter(p => {
    const g = (w.geo || []).find(x => x.id === p.geoId);
    return !!g;
  }).map(p => {
    const g = (w.geo || []).find(x => x.id === p.geoId);
    p.id = p.id || uid('lp');
    p.name = String(p.name || '地方势力');
    p.type = LOCAL_POWER_TYPES[p.type] ? p.type : 'family';
    p.geoId = g.id;
    p.factionId = String(p.factionId || g.ownerFactionId || '');
    p.influence = clamp(Number(p.influence) || 10, 0, 100);
    p.loyalty = clamp(Number(p.loyalty) || 50, 0, 100);
    p.population = Math.max(100, Math.round(Number(p.population) || 1000));
    p.military = Math.max(0, Math.round(Number(p.military) || 100));
    p.status = p.status === 'defunct' ? 'defunct' : 'active';
    p.foundedTurn = Number(p.foundedTurn) || 0;
    p.lastTurn = Number(p.lastTurn) || 0;
    p.cause = String(p.cause || '');
    return p;
  });
  // 纪年 / 时间线
  w.timeline = Array.isArray(w.timeline) ? w.timeline : [];
  w.timeline.forEach(t => {
    t.id = t.id || uid('tl');
    t.year = Number(t.year) || 0;
    t.title = String(t.title || '新纪元');
    t.desc = String(t.desc || '');
  });
  w.timeline.sort((a, b) => a.year - b.year);

  // 人物库归一化
  w.characters = Array.isArray(w.characters) ? w.characters : [];
  w.characters.forEach(c => {
    c.id = c.id || uid('p');
    c.name = String(c.name || '未命名人物');
    if (!PERSON_ROLES[c.role]) c.role = 'custom';
    c.factionId = String(c.factionId || '');
    c.raceId = String(c.raceId || '');
    c.title = String(c.title || '');
    c.origin = PERSON_ORIGINS.includes(c.origin) ? c.origin : '平民';
    c.age = clamp(Number(c.age) || 0, 0, 500);
    c.status = c.status === 'dead' ? 'dead' : 'alive';
    c.bio = String(c.bio || '');
    c.systemId = String(c.systemId || '');
    c.realm = clamp(Math.round(Number(c.realm) || 0), 0, 20);
    c.birthTurn = Number(c.birthTurn) || 0;
    c.deathTurn = c.deathTurn == null ? null : (Number(c.deathTurn) || 0);
    c.isRuler = !!c.isRuler;
    c.generated = !!c.generated;
    c.bureauId = String(c.bureauId || '');
    c.tenureStart = Number(c.tenureStart) || 0;
    c.tenureEnd = c.tenureEnd == null ? null : (Number(c.tenureEnd) || 0);
    c.summary = String(c.summary || '');
    c.events = Array.isArray(c.events) ? c.events.filter(e => e && typeof e === 'object').map(e => ({
      turn: Number(e.turn) || 0, text: String(e.text || ''),
      cause: String(e.cause || ''), impact: String(e.impact || '')
    })) : [];
    c.knowledge = Array.isArray(c.knowledge) ? c.knowledge.map(k => String(k)) : []; // v12：研读典籍所得知识
    // 迁移：移除旧的能力数值字段
    delete c.skills; delete c.born; delete c.died; delete c.gender; delete c.traits;
  });
  // 历史编年史归一化
  w.chronicle = Array.isArray(w.chronicle) ? w.chronicle : [];
  w.chronicle.forEach(c => {
    c.id = c.id || uid('ch');
    c.year = Number(c.year) || 0;
    c.title = String(c.title || '');
    c.desc = String(c.desc || '');
    if (!CHRONICLE_CATS[c.category]) c.category = 'other';
    c.factionIds = Array.isArray(c.factionIds) ? c.factionIds : [];
    c.characterIds = Array.isArray(c.characterIds) ? c.characterIds : [];
    c.auto = !!c.auto;
  });
  w.chronicle.sort((a, b) => a.year - b.year);

  // v12：典籍归一化（传记/史书/经验书），角色研读记录挂在书籍 readers 上
  w.books = Array.isArray(w.books) ? w.books.filter(b => b && typeof b === 'object') : [];
  w.books.forEach(b => {
    b.id = b.id || uid('bk');
    b.title = String(b.title || '未命名典籍');
    if (!BOOK_TYPES[b.type]) b.type = 'treatise';
    b.authorId = String(b.authorId || '');
    b.subjectId = String(b.subjectId || '');
    b.factionId = String(b.factionId || '');
    b.year = Number(b.year) || 0;
    b.content = String(b.content || '');
    b.knowledge = Array.isArray(b.knowledge) ? b.knowledge.map(k => String(k)) : [];
    b.quality = clamp(Number(b.quality) || 50, 0, 100);
    b.readers = Array.isArray(b.readers) ? b.readers.filter(r => r && typeof r === 'object').map(r => ({
      characterId: String(r.characterId || ''), year: Number(r.year) || 0,
      gain: clamp(Number(r.gain) || 0, 0, 100)
    })) : [];
  });

  // 种族库归一化
  w.races = Array.isArray(w.races) ? w.races : defaultRaces();
  // 空白世界保持种族为空，由用户自定义（其余情况兜底默认种族）
  if (!w.races.length && !w.isBlank) w.races = defaultRaces();
  w.races.forEach(r => {
    r.id = r.id || uid('race');
    r.name = String(r.name || '未知种族');
    r.desc = String(r.desc || '');
    r.popDesc = String(r.popDesc || '');
    r.color = /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#7aa9e8';
    r.traits = String(r.traits || '');
    r.bonuses = r.bonuses || {};
    ATTRS.forEach(a => { r.bonuses[a.key] = clamp(Number(r.bonuses[a.key]) || 0, -3, 3); });
  });
  // 自定义事件归一化
  w.customEvents = Array.isArray(w.customEvents) ? w.customEvents : [];
  w.customEvents.forEach(ev => {
    ev.id = ev.id || uid('ce');
    ev.name = String(ev.name || '自定义事件');
    ev.text = String(ev.text || '');
    ev.probability = clamp(Number(ev.probability) || 10, 0, 100);
    ev.effects = ev.effects || {};
    ATTRS.forEach(a => { ev.effects[a.key] = clamp(Number(ev.effects[a.key]) || 0, -30, 30); });
    ev.target = ev.target === 'all' ? 'all' : 'one';
  });
  // 体系（修炼体系等）归一化
  w.systems = Array.isArray(w.systems) ? w.systems : [];
  w.systems.forEach(sy => {
    sy.id = sy.id || uid('sys');
    sy.name = String(sy.name || '未命名体系');
    sy.desc = String(sy.desc || '');
    sy.realms = Array.isArray(sy.realms) && sy.realms.length ? sy.realms.map(r => String(r)) : ['凡人', '入门', '精通', '大师', '宗师'];
    // v15：每个境界"到达后获得的好处"描述，用户可自定义，未填则按预设生成
    sy.realmBenefits = Array.isArray(sy.realmBenefits) ? sy.realmBenefits.map(x => String(x)) : [];
    sy.realms.forEach((r, i) => {
      if (!sy.realmBenefits[i]) sy.realmBenefits[i] = defaultRealmBenefit(sy.name, r, i);
    });
    sy.realmBenefits.length = sy.realms.length;
    // v14：体系增幅与注释（自定义可识别、参与推演）
    sy.multiplier = clamp(Number(sy.multiplier) || 1, 0.2, 5); // 境界威力增幅倍数
    sy.note = String(sy.note || '');                            // 自定义注释（可被语义识别）
    sy.custom = !!sy.custom;                                    // 是否用户自定义体系
    // 从注释/名称中识别语义标签（如克苏鲁/诡异），供推演使用
    sy.semantic = semanticOf((sy.name || '') + ' ' + (sy.note || '') + ' ' + (sy.desc || '')).tags;
  });
  // 自定义特质归一化
  w.traitDefs = w.traitDefs && typeof w.traitDefs === 'object' ? w.traitDefs : {};
  Object.keys(w.traitDefs).forEach(t => {
    const def = w.traitDefs[t] || {};
    ATTRS.forEach(a => { def[a.key] = clamp(Number(def[a.key]) || 0, -5, 5); });
    w.traitDefs[t] = def;
  });

  w.relations = w.relations || {};
  w.factions.forEach((f, i) => {
    f.goal = String(f.goal || '');
    f.policy = String(f.policy || '');
    f.homeGeoId = String(f.homeGeoId || '');
    // v8：都城/势力地点固定，攻占领土不会自动迁移
    f.capitalGeoId = String(f.capitalGeoId || f.homeGeoId || '');
    f.capitalLocked = f.capitalLocked !== false;
    f.rulerId = String(f.rulerId || '');
    f.systemId = String(f.systemId || '');
    f.foundedTurn = Number(f.foundedTurn) || 0;
    f.newborn = !!f.newborn;
    f.supernatural = String(f.supernatural || '');
    f.parentId = String(f.parentId || '');
    f.vassals = Array.isArray(f.vassals) ? f.vassals.slice() : [];
    // v14：国库/民间财富分离与军力人口约束
    f.civilWealth = Math.max(0, Math.round(Number(f.civilWealth) || 0));
    clampTreasury(f);
    clampMilitary(f);
    // v7：派系与家族宗门归一化
    f.cliques = Array.isArray(f.cliques) ? f.cliques.filter(c => c && typeof c === 'object').map(c => ({
      id: c.id || uid('clq'), name: String(c.name || '未名派系'),
      ideology: CLIQUE_IDEOLOGIES[c.ideology] ? c.ideology : 'conservative',
      influence: clamp(Number(c.influence) || 10, 0, 100),
      loyalty: clamp(Number(c.loyalty) || 60, 0, 100),
      leaderId: String(c.leaderId || ''), status: c.status === 'suppressed' ? 'suppressed' : 'active',
      foundedTurn: Number(c.foundedTurn) || 0
    })) : [];
    f.subOrgs = Array.isArray(f.subOrgs) ? f.subOrgs.filter(o => o && typeof o === 'object').map(o => ({
      id: o.id || uid('org'), name: String(o.name || '未名组织'),
      type: SUBORG_TYPES[o.type] ? o.type : 'family',
      influence: clamp(Number(o.influence) || 10, 0, 100),
      leaderId: String(o.leaderId || ''), desc: String(o.desc || ''),
      foundedTurn: Number(o.foundedTurn) || 0
    })) : [];
    f.cliqueTurn = Number(f.cliqueTurn) || 0;
    // 空白世界不自动补派系；已有势力至少有一个派系
    if (!f.cliques.length && !w.isBlank) f.cliques = [makeClique('主流', pick(CLIQUE_IDEO_KEYS), 55)];
    if (!REGIMES[f.regime]) f.regime = 'tribal';
    f.regimeTurn = Number(f.regimeTurn) || f.foundedTurn || 0;
    f.bureaus = Array.isArray(f.bureaus) ? f.bureaus.filter(b => b && BUREAUS[b.key]).map(b => ({
      key: b.key, foundedTurn: Number(b.foundedTurn) || 0, status: b.status === 'abolished' ? 'abolished' : 'active'
    })) : [];
    f.regimeHistory = Array.isArray(f.regimeHistory) ? f.regimeHistory.map(h => ({
      turn: Number(h.turn) || 0, from: String(h.from || ''), to: String(h.to || ''), cause: String(h.cause || '')
    })) : [];
    // 旧百分比存档 → 实际数量迁移
    const legacy = !f._quant && QUANT_KEYS.every(k => (Number(f[k]) || 0) <= 100);
    if (legacy) QUANT_KEYS.forEach(k => { f[k] = Math.round((Number(f[k]) || 0) * LEGACY_SCALE[k]); });
    f._quant = true;
    QUANT_KEYS.forEach(k => { f[k] = Math.max(0, Math.round(Number(f[k]) || 0)); });
    QUAL_KEYS.forEach(k => { f[k] = clamp(Number(f[k]) || 0, 0, 100); });
    // v6：规模按人口自动推断（用户可在界面手动覆盖，此处仅对缺失/微小规模补正）
    if (!FACTION_SCALES[f.scale]) f.scale = inferScale(f.population);
    f.base = f.base || {};
    QUANT_KEYS.concat(QUAL_KEYS).forEach(k => { f.base[k] = Number(f.base[k]) || f[k]; });
    // 势力种族构成归一化
    f.raceMix = f.raceMix && typeof f.raceMix === 'object' ? f.raceMix : {};
    Object.keys(f.raceMix).forEach(rid => { f.raceMix[rid] = clamp(Number(f.raceMix[rid]) || 0, 0, 100); });
    w.factions.slice(i + 1).forEach(g => {
      const k = pairKey(f.id, g.id);
      if (!w.relations[k]) w.relations[k] = 'neutral';
    });
  });
  w.baseRelations = Object.assign({}, w.baseRelations || w.relations);
  const autoPositions = layoutPositions(w.factions);
  w.mapPositions = w.mapPositions || {};
  w.factions.forEach(f => {
    const p = w.mapPositions[f.id] || autoPositions[f.id];
    w.mapPositions[f.id] = { x: clamp(Number(p.x) || 500, 40, 960), y: clamp(Number(p.y) || 310, 40, 580) };
  });
  // 诸天宇宙：星球 → 大陆板块 → 势力划分
  w.cosmos = w.cosmos && typeof w.cosmos === 'object' ? w.cosmos : { bodies: [] };
  w.cosmos.bodies = Array.isArray(w.cosmos.bodies) ? w.cosmos.bodies : [];
  w.cosmos.bodies.forEach((b, i) => {
    b.id = b.id || uid('body');
    b.name = String(b.name || ('星球 ' + (i + 1)));
    b.color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : PALETTE[i % PALETTE.length];
    b.size = clamp(Number(b.size) || 1, 0.4, 2.4);
    b.orbit = clamp(Number(b.orbit) || (3 + i * 1.6), 2, 14);
    b.angle = Number(b.angle) || (i * 1.7);
    b.speed = Number(b.speed) || (0.06 + (i % 3) * 0.02);
    b.ownerFactionId = String(b.ownerFactionId || '');
    b.desc = String(b.desc || '');
    b.continents = Array.isArray(b.continents) ? b.continents : [];
    b.continents.forEach((ct, j) => {
      ct.id = ct.id || uid('ct');
      ct.name = String(ct.name || ('大陆 ' + (j + 1)));
      ct.ownerFactionId = String(ct.ownerFactionId || '');
      ct.desc = String(ct.desc || '');
      ct.color = /^#[0-9a-f]{6}$/i.test(ct.color) ? ct.color : PALETTE[(i + j) % PALETTE.length];
      ct.seed = Number(ct.seed) || (i * 10 + j + 1);
    });
  });
  // 因果链：一切变化的前因后果
  w.causality = Array.isArray(w.causality) ? w.causality.filter(c => c && typeof c === 'object').map(c => ({
    id: c.id || uid('cau'),
    turn: Number(c.turn) || 0,
    cause: String(c.cause || ''),
    effect: String(c.effect || ''),
    type: CAUSE_TYPES[c.type] ? c.type : 'other',
    factionIds: Array.isArray(c.factionIds) ? c.factionIds : [],
    characterIds: Array.isArray(c.characterIds) ? c.characterIds : []
  })) : [];
  w.evolution = w.evolution && typeof w.evolution === 'object' ? w.evolution : {};
  if (!['auto', 'supernatural', 'mundane', 'off'].includes(w.evolution.systemPolicy)) w.evolution.systemPolicy = 'auto';
  w.evolution.lastSystemTurn = Number(w.evolution.lastSystemTurn) || 0;
  w.history = Array.isArray(w.history) ? w.history : [];
  w.logs = Array.isArray(w.logs) ? w.logs : [];
  w.lastDeltas = w.lastDeltas || {};
  return w;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.worlds) && parsed.worlds.length) {
        parsed.worlds.forEach(normalizeWorld);
        if (!parsed.worlds.some(w => w.id === parsed.activeWorldId)) {
          parsed.activeWorldId = parsed.worlds[0].id;
        }
        return parsed;
      }
    }
  } catch (e) { /* 存档损坏则重建 */ }
  const demo = createWorld('破碎大陆', '奇幻', '上古魔法衰退后，诸势力围绕遗迹与资源展开博弈。');
  populateDemo(demo);
  normalizeWorld(demo);
  return { version: 1, savedAt: Date.now(), activeWorldId: demo.id, worlds: [demo] };
}

/* ---------------- v12：大容量存储（IndexedDB 主存 + localStorage 兜底镜像） ----------------
   背景：localStorage 通常仅 5MB，世界复杂后（典籍/长编年史/汇报）容易写满失败。
   IndexedDB 容量由浏览器/系统决定，通常数百 MB~数 GB，且 APK 的 WebView 同样支持，
   不增加 APK 体积。策略：首屏仍从 localStorage 同步恢复（不阻塞渲染），
   IndexedDB 异步加载后若副本更新则热替换；保存时双写，IDB 为主、LS 为兜底。 */
const IDB_NAME = 'worldSandboxDB', IDB_STORE = 'saves', IDB_KEY = 'state';
let _idb = null, _idbReady = false, _idbSaving = false, _idbPending = false;
let _lastSaveAt = 0;
let _storageWarned = false;

function idbOpen() {
  return new Promise((resolve, reject) => {
    try {
      if (!window.indexedDB) return reject(new Error('no indexedDB'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => { _idb = req.result; _idbReady = true; resolve(_idb); };
      req.onerror = () => reject(req.error || new Error('idb open failed'));
      req.onblocked = () => reject(new Error('idb blocked'));
    } catch (e) { reject(e); }
  });
}
function idbPut(json) {
  if (!_idbReady || !_idb) return Promise.reject(new Error('idb not ready'));
  return new Promise((resolve, reject) => {
    try {
      const tx = _idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ k: IDB_KEY, v: json, savedAt: Date.now() }, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('idb put failed'));
      tx.onabort = () => reject(tx.error || new Error('idb aborted'));
    } catch (e) { reject(e); }
  });
}
function idbGet() {
  if (!_idbReady || !_idb) return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const tx = _idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}
// 异步加载 IndexedDB 副本：若其时间戳更新，则热替换内存 state 并重绘
async function loadFromIDB() {
  try { await idbOpen(); } catch (e) { return; }
  const rec = await idbGet();
  if (!rec || !rec.v) return;
  const lsRaw = (() => { try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; } })();
  let lsSavedAt = 0;
  try { if (lsRaw) lsSavedAt = Number(JSON.parse(lsRaw).savedAt) || 0; } catch (e) {}
  // 只有 IDB 明显更新才接管，避免首屏写入的镜像覆盖更完整的 IDB 存档
  if (Number(rec.savedAt) <= lsSavedAt) return;
  try {
    const parsed = JSON.parse(rec.v);
    if (!parsed || !Array.isArray(parsed.worlds) || !parsed.worlds.length) return;
    parsed.worlds.forEach(normalizeWorld);
    if (!parsed.worlds.some(wm => wm.id === parsed.activeWorldId)) parsed.activeWorldId = parsed.worlds[0].id;
    state = parsed;
    if (typeof renderAll === 'function') renderAll();
    toast('已从大容量存档恢复世界');
  } catch (e) { /* 损坏副本忽略 */ }
}
// IndexedDB 异步落盘（串行化，避免并发写覆盖）
function idbScheduleSave() {
  if (!_idbReady) return;
  if (_idbSaving) { _idbPending = true; return; }
  _idbSaving = true;
  (async () => {
    try {
      const json = JSON.stringify(state);
      await idbPut(json);
    } catch (e) { /* IDB 失败不影响 LS 镜像 */ }
    finally {
      _idbSaving = false;
      if (_idbPending) { _idbPending = false; idbScheduleSave(); }
    }
  })();
}
// 超限降级：优先保留世界/国家高层汇报，裁剪低层日报与冗长历史，保证存档可写入
function slimStateForStorage() {
  (state.worlds || []).forEach(w => {
    if (Array.isArray(w.reports) && w.reports.length > 1500) {
      const hi = w.reports.filter(r => r.level === 'world' || r.level === 'nation');
      const lo = w.reports.filter(r => r.level !== 'world' && r.level !== 'nation').slice(-600);
      w.reports = hi.concat(lo);
    }
    if (Array.isArray(w.logs) && w.logs.length > 500) w.logs = w.logs.slice(-500);
    if (Array.isArray(w.chronicle) && w.chronicle.length > 300) w.chronicle = w.chronicle.slice(-300);
    if (Array.isArray(w.causality) && w.causality.length > 400) w.causality = w.causality.slice(-400);
    if (Array.isArray(w.history) && w.history.length > 200) w.history = w.history.slice(-200);
  });
}
function saveState(opts) {
  opts = opts || {};
  const now = Date.now();
  // 自动推演时节流：非强制保存至少间隔 1000ms，避免每步全量序列化造成卡顿
  if (opts.throttle && now - _lastSaveAt < 1000) return;
  _lastSaveAt = now;
  state.savedAt = now; // 供 IndexedDB 与 localStorage 副本比较新旧
  // 主存：IndexedDB（大容量，不增加 APK 体积）
  if (_idbReady) idbScheduleSave();
  // 兜底镜像：localStorage（首屏同步恢复用），写满则裁剪重试
  const write = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  try { write(); _storageWarned = false; return; }
  catch (e) {
    // IDB 已保存全量时，LS 镜像写满可安全裁剪（不影响主存档完整）
    slimStateForStorage();
    try { write(); if (!_storageWarned) { toast(_idbReady ? '存档已存入大容量存储' : '存档过大，已自动压缩历史记录'); _storageWarned = true; } return; }
    catch (e2) {
      if (!_storageWarned) { toast(_idbReady ? '已存入大容量存储，镜像已满' : '本地存储写入失败，请导出备份（存档已满）'); _storageWarned = true; }
    }
  }
}

function getWorld() {
  return state.worlds.find(w => w.id === state.activeWorldId) || state.worlds[0];
}
function getFaction(w, id) { return w.factions.find(f => f.id === id); }

/* ---------------- 沙盘面板控制 ---------------- */
// 面板让位宽度随缩放同步：面板 CSS 宽 340px，缩放后实宽 = 340 × ui-scale
function syncPanelOffset() {
  const app = document.getElementById('app');
  const open = app && app.classList.contains('panel-open');
  const wide = window.innerWidth > 820;
  const full = app && app.classList.contains('fullscreen-sandbox');
  const offset = open && wide && !full ? 'calc(340px * var(--ui-scale))' : '0px';
  document.documentElement.style.setProperty('--panel-open', offset);
}

function toggleSandbox(show) {
  const panel = document.getElementById('sandboxPanel');
  const app = document.getElementById('app');
  if (show) {
    panel.classList.add('active');
    app.classList.add('panel-open');
    // 桌面端让主内容腾出空间，避免遮挡；窄屏保持浮层
    syncPanelOffset();
    setTimeout(() => {
      syncCosmosBackBtn();
      if (sandboxView === '2d') renderSandbox2D();
      else if (sandboxView === '3d') initSandbox3D();
    }, 60);
  } else {
    panel.classList.remove('active');
    app.classList.remove('panel-open');
    app.classList.remove('fullscreen-sandbox');
    syncPanelOffset();
    if (sandboxView === '3d') disposeSandbox3D();
  }
}

function switchSandboxView(view) {
  if (view === sandboxView) return;
  sandboxView = view;
  document.querySelectorAll('.sandbox-tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  syncCosmosBackBtn();
  // 同时切换内嵌与浮层两套视图容器
  document.querySelectorAll('.sandbox-view').forEach(v => {
    const is2d = v.id.indexOf('2d') >= 0;
    v.classList.toggle('active', view === '2d' ? is2d : !is2d);
  });
  if (view === '2d') {
    disposeSandbox3D();
    renderSandbox2D();
  } else if (view === '3d') {
    initSandbox3D();
  }
}

/* ---------------- 2D 沙盘渲染 ---------------- */
const SANDBOX_BG = {
  hopeful: ['#123b34', '#0b1f1b'],
  tense: ['#2a2333', '#141019'],
  grim: ['#352127', '#170f12'],
  eerie: ['#1c2b3d', '#0c1420'],
  absurd: ['#302c1e', '#171408'],
  desolate: ['#292929', '#111111']
};
const REL_LABEL = { ally: '同盟', neutral: '中立', enemy: '敌对' };

// 用确定性伪随机生成一块地形轮廓（同一 seed 结果一致）
// 不同地形类型有不同轮廓噪声：山脉多尖角、湖海更圆润、岛屿破碎
function geoBlobPath(g) {
  const cx = g.x || 500, cy = g.y || 310;
  const rx = g.rx || 95, ry = g.ry || 68;
  const seed = String(g.id || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 7);
  const type = g.type || 'continent';
  const pts = [];
  const N = (type === 'island' || type === 'sea') ? 26 : 22;
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * Math.PI * 2;
    let noise = 0.78 + 0.22 * Math.sin(i * 2.7 + seed) + 0.1 * Math.cos(i * 5.3 + seed * 0.7);
    if (type === 'mountain') noise = 0.62 + 0.4 * Math.abs(Math.sin(i * 1.9 + seed)); // 尖角锯齿
    else if (type === 'lake' || type === 'sea') noise = 0.88 + 0.08 * Math.sin(i * 1.3 + seed); // 圆润
    else if (type === 'island') noise = 0.7 + 0.28 * Math.sin(i * 3.1 + seed) + 0.14 * Math.cos(i * 7 + seed);
    pts.push([cx + Math.cos(ang) * rx * noise, cy + Math.sin(ang) * ry * noise]);
  }
  let d = 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
  for (let i = 1; i < N; i++) d += ' L ' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
  d += ' Z';
  return d;
}

// v7：分层设色等高线——按海拔生成若干圈同心轮廓（由外到内海拔升高）
function geoContourPaths(g) {
  const type = g.type || 'continent';
  if (type === 'sea' || type === 'lake') return ''; // 水域不画等高线（用波纹）
  const cx = g.x || 500, cy = g.y || 310;
  const rx = g.rx || 95, ry = g.ry || 68;
  const seed = String(g.id || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 7);
  const rings = [0.78, 0.58, 0.38, 0.2];
  let s = '';
  rings.forEach((k, ri) => {
    const pts = [];
    const N = 20;
    for (let i = 0; i < N; i++) {
      const ang = (i / N) * Math.PI * 2;
      const noise = 0.85 + 0.15 * Math.sin(i * 2.3 + seed + ri);
      pts.push([cx + Math.cos(ang) * rx * k * noise, cy + Math.sin(ang) * ry * k * noise]);
    }
    let d = 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (let i = 1; i < N; i++) d += ' L ' + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
    d += ' Z';
    s += '<path d="' + d + '" fill="none" stroke="#3a2f22" stroke-opacity="' + (0.18 + ri * 0.05).toFixed(2) + '" stroke-width="0.8"/>';
  });
  return s;
}

// 地形内部的装饰性 SVG（山川纹理、湖泊波纹、森林树木等）
function terrainDecor(g) {
  const type = g.type || 'continent';
  const cx = g.x || 500, cy = g.y || 310;
  const rx = g.rx || 95, ry = g.ry || 68;
  const seed = String(g.id || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 3);
  let s = '';
  if (type === 'mountain') {
    for (let i = 0; i < 5; i++) {
      const mx = cx - rx * 0.6 + (i * rx * 0.3) + (seed % 7);
      const mh = ry * (0.4 + 0.3 * Math.sin(i + seed));
      s += '<path d="M ' + (mx - rx * 0.14).toFixed(1) + ' ' + (cy + ry * 0.3).toFixed(1) +
        ' L ' + mx.toFixed(1) + ' ' + (cy - mh).toFixed(1) +
        ' L ' + (mx + rx * 0.14).toFixed(1) + ' ' + (cy + ry * 0.3).toFixed(1) + ' Z" fill="#c9bba6" fill-opacity="0.55" stroke="#5f5344" stroke-opacity="0.5" stroke-width="1"/>';
    }
  } else if (type === 'forest') {
    for (let i = 0; i < 9; i++) {
      const tx = cx - rx * 0.7 + ((i * 37 + seed) % Math.round(rx * 1.4));
      const ty = cy - ry * 0.6 + ((i * 53 + seed) % Math.round(ry * 1.2));
      s += '<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="' + (5 + i % 3) + '" fill="#2f7a45" fill-opacity="0.5"/>';
    }
  } else if (type === 'lake' || type === 'sea') {
    for (let i = 0; i < 4; i++) {
      const wy = cy - ry * 0.5 + i * ry * 0.34;
      s += '<path d="M ' + (cx - rx * 0.5).toFixed(1) + ' ' + wy.toFixed(1) +
        ' q ' + (rx * 0.25).toFixed(1) + ' -5 ' + (rx * 0.5).toFixed(1) + ' 0' +
        ' q ' + (rx * 0.25).toFixed(1) + ' 5 ' + (rx * 0.5).toFixed(1) + ' 0" fill="none" stroke="#bfe3ff" stroke-opacity="0.35" stroke-width="1.5"/>';
    }
  } else if (type === 'desert') {
    for (let i = 0; i < 4; i++) {
      const dy = cy - ry * 0.4 + i * ry * 0.3;
      s += '<path d="M ' + (cx - rx * 0.55).toFixed(1) + ' ' + dy.toFixed(1) +
        ' q ' + (rx * 0.28).toFixed(1) + ' -10 ' + (rx * 0.55).toFixed(1) + ' 0" fill="none" stroke="#e8d3a0" stroke-opacity="0.4" stroke-width="1.5"/>';
    }
  } else if (type === 'tundra') {
    for (let i = 0; i < 6; i++) {
      const sx = cx - rx * 0.6 + ((i * 41 + seed) % Math.round(rx * 1.2));
      const sy = cy - ry * 0.5 + ((i * 29 + seed) % Math.round(ry));
      s += '<text x="' + sx.toFixed(1) + '" y="' + sy.toFixed(1) + '" font-size="10" fill="#dbeaf2" fill-opacity="0.5">❄</text>';
    }
  }
  return s;
}

// 计算所有陆地地形的整体轮廓（凸包式外接），用于绘制"一整块大陆"底座
function continentBasePath(w) {
  const lands = (w.geo || []).filter(g => (g.type || 'continent') !== 'sea' && g.type !== 'lake');
  if (lands.length < 2) return '';
  // 取所有陆地外缘点（每个地形 12 个方向），求 Andrew 单调链凸包
  const pts = [];
  lands.forEach(g => {
    const cx = g.x || 500, cy = g.y || 310, rx = g.rx || 95, ry = g.ry || 68;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * rx * 0.94, cy + Math.sin(a) * ry * 0.94]);
    }
  });
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  pts.forEach(p => { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  if (hull.length < 3) return '';
  let d = 'M ' + hull[0][0].toFixed(1) + ' ' + hull[0][1].toFixed(1);
  for (let i = 1; i < hull.length; i++) d += ' L ' + hull[i][0].toFixed(1) + ' ' + hull[i][1].toFixed(1);
  return d + ' Z';
}

/* ---- v9：独立势力版图轮廓 ---- */
// 由点集求凸包路径（用于单个势力的一块连续版图）
function convexHullPath(pts) {
  if (pts.length < 3) return '';
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  pts.forEach(p => { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); });
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  if (hull.length < 3) return '';
  let d = 'M ' + hull[0][0].toFixed(1) + ' ' + hull[0][1].toFixed(1);
  for (let i = 1; i < hull.length; i++) d += ' L ' + hull[i][0].toFixed(1) + ' ' + hull[i][1].toFixed(1);
  return d + ' Z';
}
// 一个势力可能被战事切成数块，逐块生成轮廓，避免凸包跨海连接
function domainPaths(w, factionId) {
  const list = (w.geo || []).filter(g => g.ownerFactionId === factionId && !isWaterGeo(g));
  const seen = new Set(), paths = [];
  list.forEach(start => {
    if (seen.has(start.id)) return;
    const stack = [start], cluster = [];
    seen.add(start.id);
    while (stack.length) {
      const g = stack.pop(); cluster.push(g);
      list.forEach(o => { if (!seen.has(o.id) && geosAdjacent(g, o)) { seen.add(o.id); stack.push(o); } });
    }
    const pts = [];
    cluster.forEach(g => {
      const cx = g.x || 500, cy = g.y || 310, rx = g.rx || 70, ry = g.ry || 50;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * rx * 0.98, cy + Math.sin(a) * ry * 0.98]);
      }
    });
    const d = convexHullPath(pts);
    if (d) paths.push(d);
  });
  return paths;
}
// 各势力独立版图底座：不再用整块大陆凸包，势力之间自然留出海域
function domainBasesSVG(w, style, filterId) {
  const groups = (w.factions || []).map(f => ({ id: f.id, color: f.color || '#8fa3b8' }));
  groups.push({ id: '', color: '#8a9a8c' });
  let s = '';
  groups.forEach(g => {
    domainPaths(w, g.id).forEach(d => {
      const fill = style === 'atlas' ? '#ffffff' : style === 'fantasy' ? '#d9c69e' : g.color;
      const opacity = style === 'atlas' ? 0.82 : style === 'fantasy' ? 0.6 : 0.2;
      s += '<path d="' + d + '" fill="' + fill + '" fill-opacity="' + opacity + '" stroke="' + esc(g.color) +
        '" stroke-opacity="' + (g.id ? 0.85 : 0.4) + '" stroke-width="' + (g.id ? 2.6 : 1.4) + '"' +
        (g.id ? ' stroke-dasharray="7 4"' : '') + (filterId ? ' filter="url(#' + filterId + ')"' : '') + '/>';
    });
  });
  return s;
}

/* ---- v10：固定郡县图（整块大陆 + 势力色块 + 内部郡县细界） ---- */
function renderCountyMap(w) {
  const W = MAP_W, H = MAP_H;
  const t = tessellationOf(w);
  const geos = w.geo || [];
  const factions = w.factions || [];
  const sub = clamp(Number(w.mapSubdivision) || ORGANIC.subDefault, 1, 8);
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
  svg += '<defs>' +
    '<radialGradient id="countySea" cx="50%" cy="45%" r="78%"><stop offset="0%" stop-color="#f2f7fb"/><stop offset="100%" stop-color="#dfeaf2"/></radialGradient>' +
    '<radialGradient id="unknownMist" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#b9c9d4" stop-opacity="0"/><stop offset="100%" stop-color="#8fa6b8" stop-opacity="0.55"/></radialGradient>' +
    '<filter id="countyShadow"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#5b7085" flood-opacity="0.3"/></filter>' +
    '</defs>';
  svg += '<rect width="' + W + '" height="' + H + '" fill="url(#countySea)"/>';
  for (let x = 0; x <= W; x += 100) svg += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '" stroke="#7fa8c4" stroke-opacity="0.1"/>';
  for (let y = 0; y <= H; y += 100) svg += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '" stroke="#7fa8c4" stroke-opacity="0.1"/>';
  // v14：未知疆域——大陆之外的迷雾海域，标注"未知"，示意世界边缘仍有未探索之地
  svg += '<rect width="' + W + '" height="' + H + '" fill="url(#unknownMist)"/>';
  [[70,90,'未知海域'],[930,150,'未知'],[520,585,'南方未知之地'],[95,540,' unexplored']].forEach(u => {
    svg += '<text x="' + u[0] + '" y="' + u[1] + '" text-anchor="middle" font-size="11" fill="#7c92a3" opacity="0.75" font-style="italic">' + esc(u[2] === ' unexplored' ? '未知疆域' : u[2]) + '</text>';
  });
  // 整块大陆底：外轮廓也用有机曲线，幅度小一些保持整体海岸自然
  const base = organicPath(t.boundary, { detail: 2, amp: 7 });
  if (base) svg += '<path d="' + base + '" fill="#f7f3e8" stroke="#6b7a52" stroke-width="2.4" filter="url(#countyShadow)"/>';

  // 按势力铺色块：每个郡县用有机曲线填充，同势力同色；相邻郡县共享同一条曲线，无缝
  factions.forEach(f => {
    t.cells.forEach(c => {
      const g = geos.find(x => x.id === c.geoId);
      if (!g || g.ownerFactionId !== f.id) return;
      const d = organicPath(c.poly);
      // 整块郡县统一填充一次，杜绝子块各自填充产生的接缝条纹
      svg += '<path d="' + d + '" fill="' + esc(f.color) + '" fill-opacity="0.62"/>';
    });
  });

  // 各郡县：有机曲线轮廓 + 悬浮标题
  geos.forEach(g => {
    const cell = t.byId[g.id];
    if (!cell) return;
    const d = organicPath(cell.poly);
    const owner = getFaction(w, g.ownerFactionId);
    const sel = selectedGeoId === g.id;
    const water = isWaterGeo(g);
    svg += '<g class="sandbox-geo' + (sel ? ' selected' : '') + '" data-geo="' + esc(g.id) + '">' +
      '<title>' + esc(g.name + (owner ? ' · ' + owner.name : ' · 无主') + ' · ' + (GEO_TYPES[g.type] || GEO_TYPES.continent).name) + '</title>' +
      '<path d="' + d + '" fill="' + (water ? '#bcdaea' : 'transparent') + '" fill-opacity="' + (water ? 0.7 : 0) + '" stroke="' + (sel ? '#111827' : '#5c6b74') + '" stroke-opacity="' + (sel ? 0.95 : 0.42) + '" stroke-width="' + (sel ? 2.6 : 1.05) + '"/>';
    // 子块细界（内部再分，细线）
    if (sub > 1) {
      const subs = subCellPolys(cell.poly, hashString(g.id), sub);
      const outline = cell.poly.map(p => Math.round(p[0]) + ',' + Math.round(p[1])).sort().join('|');
      subs.forEach(sp => {
        // 只描子块内部细界：完整路径中去掉与郡县外轮廓重合的段会导致不闭合，
        // 这里直接画细线且透明度更低，外轮廓已由郡县层覆盖，视觉上接缝不可见
        const sd = organicPath(sp, { detail: 2, amp: 6 });
        svg += '<path d="' + sd + '" fill="none" stroke="#4a5a63" stroke-opacity="0.22" stroke-width="0.55"/>';
      });
    }
    if (g.type === 'mountain') svg += '<text x="' + cell.centroid[0].toFixed(1) + '" y="' + (cell.centroid[1] - 16).toFixed(1) + '" text-anchor="middle" font-size="13" fill="#5c5344" opacity="0.6">▲</text>';
    const label = g.name.length > 4 ? g.name.slice(0, 4) : g.name;
    svg += '<text x="' + cell.centroid[0].toFixed(1) + '" y="' + cell.centroid[1].toFixed(1) + '" text-anchor="middle" font-size="12" fill="#28313b" style="paint-order:stroke;stroke:#ffffff;stroke-width:2.6px">' + esc(label) + '</text>';
    svg += '</g>';
  });

  // 势力国界：不同势力的共享边用有机曲线加粗（与郡县边界完全重合）
  t.edges.forEach(e => {
    if (!e.border) return;
    svg += '<path d="' + organicEdgePath(e.a, e.b) + '" fill="none" stroke="#33404a" stroke-width="2.3" stroke-opacity="0.92"/>';
  });

  // 势力大字标注：落在势力领地重心
  factions.forEach(f => {
    const cells = t.cells.filter(c => { const g = geos.find(x => x.id === c.geoId); return g && g.ownerFactionId === f.id; });
    if (!cells.length) return;
    const cx = cells.reduce((s, c) => s + c.centroid[0], 0) / cells.length;
    const cy = cells.reduce((s, c) => s + c.centroid[1], 0) / cells.length;
    svg += '<text x="' + cx.toFixed(1) + '" y="' + (cy + 5).toFixed(1) + '" text-anchor="middle" font-size="26" font-weight="800" fill="#1e2730" opacity="0.9" style="paint-order:stroke;stroke:#ffffff;stroke-width:4px">' + esc(f.name) + '</text>';
  });

  // 都城标记
  factions.forEach(f => {
    const p = factionMapPos(w, f);
    const sel = selectedFactionId === f.id;
    svg += '<g class="sandbox-node" data-node="' + esc(f.id) + '" transform="translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')">' +
      '<circle r="7" fill="' + esc(f.color) + '" stroke="#fff" stroke-width="2"/>' +
      '<circle r="12" fill="none" stroke="' + esc(f.color) + '" stroke-width="' + (sel ? 3 : 1.6) + '"/>' +
      '<text y="-14" text-anchor="middle" font-size="10" fill="#1e2730" style="paint-order:stroke;stroke:#fff;stroke-width:2px">◆ ' + esc(f.name) + '</text>' +
      '</g>';
  });

  // 图例
  const lx = 24, ly = 470;
  svg += '<g transform="translate(' + lx + ',' + ly + ')">' +
    '<rect x="0" y="0" width="150" height="116" rx="6" fill="#ffffff" fill-opacity="0.86" stroke="#9fb9cc"/>' +
    '<text x="12" y="20" font-size="13" font-weight="700" fill="#33404a">固定郡县版图</text>';
  factions.slice(0, 5).forEach((f, i) => {
    svg += '<rect x="12" y="' + (30 + i * 16) + '" width="12" height="12" fill="' + esc(f.color) + '" fill-opacity="0.7" stroke="#5c6b74"/>' +
      '<text x="32" y="' + (40 + i * 16) + '" font-size="11" fill="#33404a">' + esc(f.name) + '</text>';
  });
  svg += '</g>';
  if (w.logs.length) {
    const last = w.logs[w.logs.length - 1];
    svg += '<text x="22" y="604" font-size="11" fill="#41505d">第' + last.turn + '年 【' + esc(last.type) + '】' + esc(last.text.length > 46 ? last.text.slice(0, 46) + '…' : last.text) + '</text>';
  }
  svg += '</svg>';
  paintSandboxSVG(svg);
}

// 把生成的 SVG 同时写入内嵌与浮层两套容器
function paintSandboxSVG(svg) {
  ['sandbox2d', 'panelSandbox2d'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = svg;
  });
  renderSandboxInfo();
}

function renderSandbox2D() {
  const w = getWorld();
  // v14：只保留固定郡县图；历史 2D 风格（政区/奇幻/分层设色）已移除
  return renderCountyMap(w);
}

/* ---- v8：地图风格 A — 世界政区图（蓝色海洋 / 白色大陆 / 洲界国界） ---- */
function renderAtlasMap(w) {
  const W = 1000, H = 620;
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
  svg += '<defs>' +
    '<radialGradient id="atlasSea" cx="50%" cy="45%" r="78%"><stop offset="0%" stop-color="#e4f1fb"/><stop offset="100%" stop-color="#c6e0f2"/></radialGradient>' +
    '<linearGradient id="atlasLand" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef3f6"/></linearGradient>' +
    '<filter id="atlasShadow"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#5b7085" flood-opacity="0.28"/></filter>' +
    '</defs>';
  svg += '<rect width="' + W + '" height="' + H + '" fill="url(#atlasSea)"/>';
  // 经纬网
  for (let x = 0; x <= W; x += 100) svg += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '" stroke="#7fa8c4" stroke-opacity="0.16"/>';
  for (let y = 0; y <= H; y += 100) svg += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '" stroke="#7fa8c4" stroke-opacity="0.16"/>';
  // 海洋纹点
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.37) % W, y = (i * 91.71) % H;
    svg += '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="0.9" fill="#5b91b8" opacity="0.32"/>';
  }
  // v9：各势力独立版图底座（海域分隔），不再绘制整块大陆与环绕洲界
  svg += domainBasesSVG(w, 'atlas', 'atlasShadow');
  // 地形板块：海洋浅蓝，陆地白色，国界虚线
  (w.geo || []).forEach(g => {
    const d = geoBlobPath(g);
    const owner = getFaction(w, g.ownerFactionId);
    const water = isWaterGeo(g);
    const sel = selectedGeoId === g.id;
    svg += '<g class="sandbox-geo' + (sel ? ' selected' : '') + '" data-geo="' + esc(g.id) + '">' +
      '<title>' + esc(g.name + (owner ? ' · ' + owner.name : ' · 无主')) + '</title>' +
      '<path d="' + d + '" fill="' + (water ? '#bfdcf0' : '#ffffff') + '" fill-opacity="' + (water ? 0.9 : 0.96) + '" stroke="' + (water ? '#8fb9d6' : '#9ab4c8') + '" stroke-width="' + (sel ? 3 : 1.4) + '"/>';
    if (owner) svg += '<path d="' + d + '" fill="' + esc(owner.color) + '" fill-opacity="0.10" stroke="' + esc(owner.color) + '" stroke-opacity="0.95" stroke-width="2.2" stroke-dasharray="8 5"/>';
    if (water) {
      for (let i = 0; i < 3; i++) {
        const wy = (g.y || 310) - (g.ry || 60) * 0.4 + i * (g.ry || 60) * 0.4;
        svg += '<path d="M ' + ((g.x || 500) - (g.rx || 90) * 0.55).toFixed(1) + ' ' + wy.toFixed(1) + ' q ' + ((g.rx || 90) * 0.28).toFixed(1) + ' -4 ' + ((g.rx || 90) * 0.55).toFixed(1) + ' 0" fill="none" stroke="#7aa9cb" stroke-opacity="0.5" stroke-width="1"/>';
      }
    }
    if (g.type === 'mountain') svg += '<text x="' + (g.x || 500) + '" y="' + ((g.y || 310) - (g.ry || 60) * 0.35).toFixed(1) + '" text-anchor="middle" font-size="15" fill="#7d6a55" opacity="0.75">▲</text>';
    svg += '<text x="' + (g.x || 500) + '" y="' + (g.y || 310) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#b03a2e" style="paint-order:stroke;stroke:#fff;stroke-width:3px">' + esc(g.name) + '</text>';
    svg += '</g>';
  });
  // 大洲 / 大洋示意标注（按屏幕位置排布，非现实地理数据）
  const labels = [
    ['亚洲', 470, 205], ['欧洲', 250, 175], ['非洲', 205, 335], ['北美洲', 800, 190],
    ['南美洲', 835, 400], ['大洋洲', 660, 465], ['南极洲', 500, 585],
    ['北冰洋', 500, 55], ['太平洋', 650, 330], ['大西洋', 250, 250], ['印度洋', 355, 460]
  ];
  labels.forEach(([t, x, y]) => {
    svg += '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-size="' + (t.indexOf('洋') >= 0 ? 16 : 15) + '" letter-spacing="4" fill="' + (t.indexOf('洋') >= 0 ? '#3d7ea8' : '#b03a2e') + '" font-weight="600" opacity="0.78" style="paint-order:stroke;stroke:#fff;stroke-width:2px">' + esc(t) + '</text>';
  });
  // 势力都城与国名（地点固定，不随战争移动）
  w.factions.forEach(f => {
    const p = factionMapPos(w, f);
    const sel = selectedFactionId === f.id;
    svg += '<g class="sandbox-node" data-node="' + esc(f.id) + '" transform="translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')">' +
      '<circle r="8" fill="' + esc(f.color) + '" stroke="#fff" stroke-width="2"/>' +
      '<circle r="13" fill="none" stroke="' + esc(f.color) + '" stroke-width="' + (sel ? 3 : 1.6) + '" stroke-opacity="0.8"/>' +
      '<text y="-16" text-anchor="middle" font-size="13" font-weight="700" fill="#9e2b20" style="paint-order:stroke;stroke:#fff;stroke-width:3px">' + esc(f.name) + '</text>' +
      '<text y="24" text-anchor="middle" font-size="10" fill="#35506a" style="paint-order:stroke;stroke:#fff;stroke-width:2px">◆ 都城</text>' +
      '</g>';
  });
  // 城市点位
  (w.geo || []).forEach(g => (g.settlements || []).filter(s => s.type === 'city').forEach(s => {
    const a = (String(s.id).charCodeAt(String(s.id).length - 1) % 20) / 20 * Math.PI * 2;
    const x = (g.x || 500) + Math.cos(a) * (g.rx || 70) * 0.55;
    const y = (g.y || 310) + Math.sin(a) * (g.ry || 50) * 0.55;
    svg += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3" fill="#c0392b"/><text x="' + (x + 5).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" font-size="9" fill="#7d2b22">' + esc(s.name) + '</text>';
  }));
  // 标题与信息
  svg += '<text x="22" y="34" font-size="18" font-weight="700" fill="#2b3d4c" style="paint-order:stroke;stroke:#fff;stroke-width:4px">世界地图</text>';
  svg += '<text x="22" y="54" font-size="11" fill="#4d6478">' + esc(formatDate(w)) + ' · ' + esc(w.name) + ' · ' + w.factions.length + ' 个势力 · ' + (w.geo || []).length + ' 块地形</text>';
  // 图例
  const lx = 792, ly = 470;
  svg += '<g><rect x="' + lx + '" y="' + ly + '" width="190" height="126" rx="2" fill="#ffffff" fill-opacity="0.92" stroke="#7d94a6"/>' +
    '<text x="' + (lx + 12) + '" y="' + (ly + 23) + '" font-size="14" font-weight="700" fill="#2b3d4c" letter-spacing="3">图 例</text>' +
    '<line x1="' + (lx + 14) + '" y1="' + (ly + 42) + '" x2="' + (lx + 54) + '" y2="' + (ly + 42) + '" stroke="#c0392b" stroke-width="2" stroke-dasharray="8 4"/><text x="' + (lx + 64) + '" y="' + (ly + 46) + '" font-size="11" fill="#40566a">洲界</text>' +
    '<line x1="' + (lx + 14) + '" y1="' + (ly + 64) + '" x2="' + (lx + 54) + '" y2="' + (ly + 64) + '" stroke="#2b3d4c" stroke-width="1.8" stroke-dasharray="5 4"/><text x="' + (lx + 64) + '" y="' + (ly + 68) + '" font-size="11" fill="#40566a">国界</text>' +
    '<circle cx="' + (lx + 22) + '" cy="' + (ly + 86) + '" r="4" fill="#c0392b"/><text x="' + (lx + 64) + '" y="' + (ly + 90) + '" font-size="11" fill="#40566a">城市</text>' +
    '<line x1="' + (lx + 14) + '" y1="' + (ly + 108) + '" x2="' + (lx + 54) + '" y2="' + (ly + 108) + '" stroke="#7d94a6"/><text x="' + (lx + 64) + '" y="' + (ly + 112) + '" font-size="11" fill="#40566a">1 : 250 000 000</text>' +
    '<text x="' + (lx + 12) + '" y="' + (ly + 123) + '" font-size="8" fill="#7d94a6">虚构世界 · 沙盘推演示意</text></g>';
  if (w.logs.length) {
    const last = w.logs[w.logs.length - 1];
    svg += '<text x="22" y="600" font-size="11" fill="#9e2b20">第' + last.turn + '年 【' + esc(last.type) + '】' + esc(last.text.length > 46 ? last.text.slice(0, 46) + '…' : last.text) + '</text>';
  }
  svg += '</svg>';
  paintSandboxSVG(svg);
}

/* ---- v8：地图风格 B — 奇幻疆域图（羊皮纸 / 山川林海 / 城关商路） ---- */
function renderFantasyMap(w) {
  const W = 1000, H = 620;
  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
  svg += '<defs>' +
    '<linearGradient id="fantasyPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f2e6c8"/><stop offset="55%" stop-color="#e4d3ad"/><stop offset="100%" stop-color="#d8c49c"/></linearGradient>' +
    '<filter id="fantasyShadow"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#6b5537" flood-opacity="0.35"/></filter>' +
    '</defs>';
  svg += '<rect width="' + W + '" height="' + H + '" fill="url(#fantasyPaper)"/>';
  // 羊皮纸斑点 / 边框
  for (let i = 0; i < 160; i++) {
    const x = (i * 151.7) % W, y = (i * 79.3) % H;
    svg += '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="' + (0.6 + (i % 3) * 0.4).toFixed(1) + '" fill="#8c744f" opacity="0.10"/>';
  }
  svg += '<rect x="14" y="14" width="' + (W - 28) + '" height="' + (H - 28) + '" fill="none" stroke="#8a6f49" stroke-width="2"/>' +
    '<rect x="20" y="20" width="' + (W - 40) + '" height="' + (H - 40) + '" fill="none" stroke="#8a6f49" stroke-width="0.8" opacity="0.6"/>';
  svg += domainBasesSVG(w, 'fantasy', 'fantasyShadow');
  // 山脉带（地图北缘）
  for (let i = 0; i < 26; i++) {
    const mx = 80 + i * 34 + (i % 3) * 6;
    const mh = 16 + (i * 7 % 22);
    svg += '<path d="M ' + (mx - 15) + ' 82 L ' + mx + ' ' + (82 - mh) + ' L ' + (mx + 15) + ' 82 Z" fill="#9c8b73" stroke="#6b5a43" stroke-width="0.8" opacity="0.85"/>' +
      '<path d="M ' + mx + ' ' + (82 - mh) + ' L ' + mx + ' ' + (82 - mh + 7) + '" stroke="#f6f0e3" stroke-width="2"/>';
  }
  // 地区版图：势力色块 + 地形装饰 + 河流
  (w.geo || []).forEach(g => {
    const d = geoBlobPath(g);
    const owner = getFaction(w, g.ownerFactionId);
    const sel = selectedGeoId === g.id;
    const water = isWaterGeo(g);
    svg += '<g class="sandbox-geo' + (sel ? ' selected' : '') + '" data-geo="' + esc(g.id) + '">' +
      '<title>' + esc(g.name + (owner ? ' · ' + owner.name : ' · 无主')) + '</title>' +
      '<path d="' + d + '" fill="' + (water ? '#9fc5d4' : (owner ? esc(owner.color) : '#d6c39b')) + '" fill-opacity="' + (water ? 0.72 : (owner ? 0.46 : 0.5)) + '" stroke="' + (owner ? esc(owner.color) : '#8a6f49') + '" stroke-width="' + (sel ? 3.5 : 2.4) + '"/>';
    svg += terrainDecor(g);
    // 河流：从前部流向后部的蓝色曲线
    if (!water) {
      const rx = g.rx || 70, ry = g.ry || 50;
      svg += '<path d="M ' + ((g.x || 500) - rx * 0.2).toFixed(1) + ' ' + ((g.y || 310) - ry * 0.8).toFixed(1) +
        ' C ' + ((g.x || 500) + rx * 0.35).toFixed(1) + ' ' + ((g.y || 310) - ry * 0.2).toFixed(1) +
        ' ' + ((g.x || 500) - rx * 0.45).toFixed(1) + ' ' + ((g.y || 310) + ry * 0.3).toFixed(1) +
        ' ' + ((g.x || 500) + rx * 0.1).toFixed(1) + ' ' + ((g.y || 310) + ry * 0.85).toFixed(1) +
        '" fill="none" stroke="#6fa8c4" stroke-width="2.2" stroke-opacity="0.8"/>';
    }
    svg += '<text x="' + (g.x || 500) + '" y="' + (g.y || 310) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#4a3724" style="paint-order:stroke;stroke:#f5ead2;stroke-width:3px">' + esc(g.name) + '</text>';
    if (owner) svg += '<text x="' + (g.x || 500) + '" y="' + ((g.y || 310) + 16).toFixed(1) + '" text-anchor="middle" font-size="10" fill="' + esc(owner.color) + '" style="paint-order:stroke;stroke:#f5ead2;stroke-width:2px">◈ ' + esc(owner.name) + '</text>';
    svg += '</g>';
  });
  // 商路：同盟势力都城之间以白色虚线箭头相连
  for (let i = 0; i < w.factions.length; i++) {
    for (let j = i + 1; j < w.factions.length; j++) {
      const a = w.factions[i], b = w.factions[j];
      if ((w.relations[pairKey(a.id, b.id)] || 'neutral') !== 'ally') continue;
      const pa = factionMapPos(w, a), pb = factionMapPos(w, b);
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2 - 16;
      svg += '<path d="M ' + pa.x.toFixed(1) + ' ' + pa.y.toFixed(1) + ' Q ' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + pb.x.toFixed(1) + ' ' + pb.y.toFixed(1) + '" fill="none" stroke="#fff" stroke-width="1.8" stroke-dasharray="6 5" opacity="0.85"/>' +
        '<text x="' + mx.toFixed(1) + '" y="' + (my - 4).toFixed(1) + '" text-anchor="middle" font-size="9" fill="#fff" style="paint-order:stroke;stroke:#8a6f49;stroke-width:2px">商路</text>';
    }
  }
  // 主城 / 关隘：势力都城固定，山地地区标关隘
  w.factions.forEach(f => {
    const p = factionMapPos(w, f);
    const sel = selectedFactionId === f.id;
    svg += '<g class="sandbox-node" data-node="' + esc(f.id) + '" transform="translate(' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ')">' +
      '<path d="M -11 8 L -11 -4 L -6 -4 L -6 -9 L 0 -14 L 6 -9 L 6 -4 L 11 -4 L 11 8 Z" fill="#9c6b45" stroke="#4a3724" stroke-width="1.6"/>' +
      '<rect x="-2.5" y="0" width="5" height="8" fill="#4a3724"/>' +
      '<text y="23" text-anchor="middle" font-size="13" font-weight="700" fill="#6b2f22" style="paint-order:stroke;stroke:#f5ead2;stroke-width:3px">' + esc(f.name) + '</text>' +
      '<text y="36" text-anchor="middle" font-size="9" fill="#6b5537" style="paint-order:stroke;stroke:#f5ead2;stroke-width:2px">' + esc(f.name) + '主城</text>' +
      '</g>';
  });
  (w.geo || []).filter(g => g.type === 'mountain').forEach(g => {
    svg += '<text x="' + (g.x || 500) + '" y="' + ((g.y || 310) - (g.ry || 50) * 0.55).toFixed(1) + '" text-anchor="middle" font-size="16" fill="#e8b45c" style="paint-order:stroke;stroke:#5a4329;stroke-width:2px">★</text>';
  });
  // 标题匾额
  svg += '<g><rect x="34" y="30" width="320" height="48" rx="4" fill="#e8d6b0" fill-opacity="0.9" stroke="#8a6f49" stroke-width="1.5"/>' +
    '<text x="50" y="61" font-size="22" font-weight="700" fill="#5b3b22" letter-spacing="2">星瑶衍境势力疆域图</text></g>';
  svg += '<text x="34" y="94" font-size="10" fill="#6b5537">' + esc(formatDate(w)) + ' · 王国 ' + w.factions.length + ' · 地方势力 ' + (w.localPowers || []).length + '</text>';
  // 图例
  const lx = 838, ly = 452;
  svg += '<g><rect x="' + lx + '" y="' + ly + '" width="146" height="142" rx="3" fill="#efe2c3" fill-opacity="0.94" stroke="#8a6f49"/>' +
    '<text x="' + (lx + 10) + '" y="' + (ly + 18) + '" font-size="12" font-weight="700" fill="#5b3b22">图 例</text>' +
    '<path d="M ' + (lx + 10) + ' ' + (ly + 34) + ' l 5 -8 l 5 8 v7 h-10 Z" fill="#9c6b45" stroke="#4a3724"/><text x="' + (lx + 30) + '" y="' + (ly + 42) + '" font-size="10" fill="#5b3b22">主城</text>' +
    '<text x="' + (lx + 12) + '" y="' + (ly + 62) + '" font-size="13" fill="#e8b45c" style="paint-order:stroke;stroke:#5a4329;stroke-width:2px">★</text><text x="' + (lx + 30) + '" y="' + (ly + 62) + '" font-size="10" fill="#5b3b22">关隘</text>' +
    '<line x1="' + (lx + 10) + '" y1="' + (ly + 80) + '" x2="' + (lx + 28) + '" y2="' + (ly + 80) + '" stroke="#fff" stroke-width="2" stroke-dasharray="5 4" style="paint-order:stroke;stroke:#8a6f49;stroke-width:3px"/><text x="' + (lx + 34) + '" y="' + (ly + 83) + '" font-size="10" fill="#5b3b22">商路</text>' +
    '<rect x="' + (lx + 10) + '" y="' + (ly + 98) + '" width="18" height="10" fill="#7aa9e8" fill-opacity="0.5" stroke="#7aa9e8"/><text x="' + (lx + 34) + '" y="' + (ly + 107) + '" font-size="10" fill="#5b3b22">势力边界</text>' +
    '<path d="M ' + (lx + 10) + ' ' + (ly + 126) + ' l 7 -12 l 7 12 Z" fill="#9c8b73" stroke="#6b5a43"/><text x="' + (lx + 34) + '" y="' + (ly + 127) + '" font-size="10" fill="#5b3b22">山脉</text>' +
    '</g>';
  if (w.logs.length) {
    const last = w.logs[w.logs.length - 1];
    svg += '<text x="34" y="594" font-size="11" fill="#6b2f22">第' + last.turn + '年 【' + esc(last.type) + '】' + esc(last.text.length > 48 ? last.text.slice(0, 48) + '…' : last.text) + '</text>';
  }
  svg += '</svg>';
  paintSandboxSVG(svg);
}

// 势力在地图上的坐标：优先坐落地区中心，其次手动位置
// v6：附庸势力围绕宗主偏移显示，体现"大势力里有小势力"
function factionMapPos(w, f) {
  // v8：都城固定——优先使用 capitalGeoId，战场推进不会移动势力标记
  const capitalId = f.capitalGeoId || f.homeGeoId;
  const home = capitalId && (w.geo || []).find(g => g.id === capitalId);
  let base;
  if (home) base = { x: home.x || 500, y: (home.y || 310) - 4 };
  else base = (w.mapPositions || {})[f.id] || { x: 500, y: 310 };
  if (f.parentId) {
    const lord = getFaction(w, f.parentId);
    if (lord) {
      const lp = (w.mapPositions || {})[lord.id] ||
        (() => { const lg = (w.geo || []).find(g => g.id === (lord.capitalGeoId || lord.homeGeoId)); return lg ? { x: lg.x, y: lg.y - 4 } : { x: 500, y: 310 }; })();
      const sibs = (lord.vassals || []).indexOf(f.id);
      const ang = (sibs < 0 ? 0 : sibs) * 2.4 - Math.PI / 2;
      return { x: clamp(Math.round(lp.x + 46 * Math.cos(ang)), 20, 980), y: clamp(Math.round(lp.y + 36 * Math.sin(ang)), 20, 600) };
    }
  }
  return base;
}

function renderSandboxInfo() {
  const w = getWorld();
  const ids = ['sandboxInfo', 'panelSandboxInfo'];
  let html;
  // 优先显示选中的地区（习俗/律法）
  if (selectedGeoId) {
    const g = (w.geo || []).find(x => x.id === selectedGeoId);
    if (g) {
      const here = w.factions.filter(f => f_home(f, w) === g.id || factionMapPos(w, f).x === g.x);
      const gOwner = getFaction(w, g.ownerFactionId);
      const tdef = GEO_TYPES[g.type] || GEO_TYPES.continent;
      html = '<h3 style="color:' + esc(gOwner ? gOwner.color : tdef.color) + '">' + esc(g.name) + ' <span class="hint">· ' + esc(tdef.icon + ' ' + tdef.name) + '</span></h3>' +
        '<div class="info-sub">归属：' + (gOwner ? '<i class="faction-dot" style="background:' + esc(gOwner.color) + '"></i><b>' + esc(gOwner.name) + '</b>' : '<span class="hint">无主之地</span>') + ' · 人口承载 ' + fmtNum(g.capacity) + ' · 规模 ' + Number(g.scale || 1).toFixed(1) + '×</div>' +
        (g.desc ? '<div class="info-sub">' + esc(g.desc) + '</div>' : '') +
        (g.supernatural ? '<div class="info-sub" style="margin-top:8px;color:#c9a7e8"><b>✦ 超凡描述</b><br>' + esc(g.supernatural) + '</div>' : '') +
        '<div class="info-sub" style="margin-top:10px"><b>习俗</b><br>' + esc(g.customs || '未设定') + '</div>' +
        '<div class="info-sub" style="margin-top:8px"><b>律法</b><br>' + esc(g.laws || '未设定') + '</div>' +
        (function () {
          const locals = localPowerOfGeo(w, g.id);
          if (!locals.length) return '';
          return '<div class="info-sub" style="margin-top:10px"><b>地方势力（王国内部各地方）</b><br>' + locals.map(p =>
            '<div class="info-person"><i class="faction-dot" style="background:' + esc((getFaction(w, p.factionId) || {}).color || '#8fa3b8') + '"></i><b>' + esc(p.name) + '</b> · ' + esc(LOCAL_POWER_TYPES[p.type].name) + ' · 影响力 ' + p.influence + ' · 忠诚 ' + p.loyalty + '</div>'
          ).join('') + '</div>';
        })() +
        (function () {
          const ss = g.settlements || [];
          if (!ss.length) return '';
          return '<div class="info-sub" style="margin-top:10px"><b>城市 / 乡村</b><br>' + ss.map(s =>
            '<div class="info-person">' + esc(SETTLEMENT_TYPES[s.type].icon) + ' ' + esc(s.name) + ' · ' + fmtNum(s.population) + ' 人</div>'
          ).join('') + '</div>';
        })() +
        (here.length ? '<div class="info-sub" style="margin-top:10px">坐落势力<br>' + here.map(f =>
          '<div class="info-person"><i class="faction-dot" style="background:' + esc(f.color) + '"></i><b>' + esc(f.name) + '</b></div>'
        ).join('') + '</div>' : '');
    } else { selectedGeoId = null; }
  }
  if (!html && !w.factions.length) {
    html = '<div class="empty">暂无势力与地区。可在「世界设定」添加地区、「势力体系」添加势力。</div>';
  } else if (!html) {
    const f = w.factions.find(x => x.id === selectedFactionId) || w.factions[0];
    selectedFactionId = f.id;
    const symbol = esc(baseCurrency(w.culture).symbol);
    const relations = w.factions.filter(x => x.id !== f.id).map(x =>
      esc(x.name) + '：' + REL_LABEL[w.relations[pairKey(f.id, x.id)] || 'neutral']
    ).join('<br>');
    const home = f_home(f, w);
    const homeGeo = (w.geo || []).find(g => g.id === home);
    const mix = f.raceMix || {};
    const raceParts = Object.keys(mix).filter(k => mix[k] > 0).map(rid => {
      const race = w.races.find(r => r.id === rid);
      return race ? '<span class="import-tag"><i class="faction-dot" style="background:' + esc(race.color) + '"></i>' + esc(race.name) + ' ' + mix[rid] + '%</span>' : '';
    }).join('');
    const raceHTML = raceParts ? '<div class="info-sub" style="margin-top:10px">种族构成<br>' + raceParts + '</div>' : '';
    const chars = (w.characters || []).filter(c => c.factionId === f.id);
    const charHTML = chars.length
      ? '<div class="info-sub" style="margin-top:10px">人物<br>' + chars.map(c =>
          '<div class="info-person"><i class="faction-dot" style="background:' + (c.status === 'dead' ? '#555' : '#e8b45c') + '"></i>' +
          '<b>' + esc(c.name) + '</b>' + (c.title ? '「' + esc(c.title) + '」' : '') +
          ' <span class="hint">' + esc(c.origin || '') + (c.status === 'dead' ? ' · 已故' : '') + '</span></div>'
        ).join('') + '</div>'
      : '';
    const era = currentEra(w);
    const scaleDef = FACTION_SCALES[f.scale] || FACTION_SCALES.medium;
    const lord = f.parentId ? getFaction(w, f.parentId) : null;
    const vassals = (f.vassals || []).map(vid => getFaction(w, vid)).filter(Boolean);
    // 只显示可量化的三项数值
    const armyTerm = factionArmyTerm(w, f);
    const quant = QUANT_KEYS.map(key => {
      const a = ATTRS.find(x => x.key === key);
      // v15：军力按势力类型显示特异性称谓（国家=兵力，宗门=弟子，教团=信徒…）
      const label = key === 'military' ? armyTerm.unit : a.name;
      return '<div class="info-stat"><span>' + esc(label) + '</span><b title="' + fmtFull(f[key]) + '">' + (key === 'wealth' ? fmtWealth(f[key], symbol) : fmtNum(f[key])) + '</b></div>';
    }).join('');
    // v14：经济明细——国库独立于民间存款，另列年税收
    const econDetail = '<div class="info-sub" style="margin-top:6px">经济（国库制）<br>' +
      '国库 <b>' + fmtWealth(f.wealth, symbol) + '</b>（政府储备，非全民存款）<br>' +
      '民间财富 <b>' + fmtWealth(f.civilWealth || 0, symbol) + '</b>（居民储蓄，单独统计）<br>' +
      '年税收约 ' + fmtWealth(annualTax(f), symbol) + ' · 国库上限 ' + fmtWealth(treasuryCap(f), symbol) + '</div>';
    const territories = (w.geo || []).filter(g => g.ownerFactionId === f.id);
    const terrHTML = '<div class="info-sub" style="margin-top:10px">领地版图（' + territories.length + '）<br>' +
      (territories.length ? territories.map(g => {
        const td = GEO_TYPES[g.type] || GEO_TYPES.continent;
        return '<span class="import-tag"><i class="faction-dot" style="background:' + esc(g.color) + '"></i>' + esc(td.icon + g.name) + '</span>';
      }).join('') : '<span class="hint">暂无领地</span>') + '</div>';
    const hierarchyHTML = (lord || vassals.length) ? '<div class="info-sub" style="margin-top:8px">势力体系<br>' +
      (lord ? '宗主：<b>' + esc(lord.name) + '</b><br>' : '') +
      (vassals.length ? '附庸：' + vassals.map(v => esc(v.name)).join('、') : '') + '</div>' : '';
    const superHTML = f.supernatural ? '<div class="info-sub" style="margin-top:8px;color:#c9a7e8"><b>✦ 超凡描述</b><br>' + esc(f.supernatural) + '</div>' : '';
    const armyTypeHTML = '<div class="info-sub" style="margin-top:8px">武装类型：<b>' + esc(armyTerm.force) + '</b>（' + esc(armyTerm.leader) + '统领，' + esc(armyTerm.unit) + ' ' + fmtNum(f.military) + '）</div>';
    html = '<h3 style="color:' + esc(f.color) + '">' + esc(f.name) + '</h3>' +
      '<div class="info-sub"><span style="color:' + esc(scaleDef.color) + '">' + esc(scaleDef.name + '势力') + '</span> · ' + esc((REGIMES[f.regime] || REGIMES.tribal).name) + ' · ' + esc(f.traits || '无特质') + (homeGeo ? ' · 坐落：' + esc(homeGeo.name) : '') + '</div>' +
      hierarchyHTML + superHTML + armyTypeHTML +
      (f.policy ? '<div class="info-sub">方针：<span class="hint">' + esc(f.policy) + '</span></div>' : '') +
      (f.goal ? '<div class="info-sub">目标：' + esc(f.goal) + '</div>' : '') +
      (era ? '<div class="info-sub">纪元：' + esc(era.title) + '（' + esc(era.year) + '）</div>' : '') +
      quant + econDetail + terrHTML + raceHTML + charHTML +
      '<div class="info-sub" style="margin-top:10px">外交关系<br>' + (relations || '无其他势力') + '</div>';
  }
  ids.forEach(id => { const box = document.getElementById(id); if (box) box.innerHTML = html; });
}

function sandboxPoint(e, svgEl) {
  const svg = svgEl || (e.currentTarget && e.currentTarget.querySelector ? e.currentTarget.querySelector('svg') : null)
    || document.getElementById('sandbox2d').querySelector('svg');
  if (!svg || !svg.getBoundingClientRect) return { x: 500, y: 310 };
  const rect = svg.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: 500, y: 310 };
  return {
    x: (e.clientX - rect.left) / rect.width * 1000,
    y: (e.clientY - rect.top) / rect.height * 620
  };
}

// 当前所处纪元（时间线中 year <= 当前年，取最大）
function currentEra(w) {
  if (!w.timeline || !w.timeline.length) return null;
  const past = w.timeline.filter(t => (Number(t.year) || 0) <= w.turn).sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  return past[0] || null;
}

/* ---------------- 3D 诸天宇宙沙盘 ---------------- */
// 两种层级：universe（宇宙星球图）→ planet（单星球大陆板块与势力划分）
let cosmosMode = 'universe';
let activeBodyId = null;
let cosmosAnim = null;
let controlsBound = false;
let orbitState = { rotating: false, px: 0, py: 0, dist: 26, rx: -0.25, ry: 0.4, moved: 0 };

function initSandbox3D() {
  active3dHost = active3dContainerId();
  const container = document.getElementById(active3dHost);
  if (!container) return;
  const hint = msg => { const el = document.getElementById(active3dHost); if (el) el.innerHTML = '<div class="empty">' + msg + '</div>'; };
  hint('诸天宇宙引擎加载中…');
  syncCosmosBackBtn();
  if (!threeReady) {
    loadThree(ok => {
      if (!ok) { hint('3D 引擎加载失败（需联网）。你仍可使用 2D 地图与全部推演功能。'); return; }
      doInitSandbox3D();
    });
    return;
  }
  doInitSandbox3D();
}

function doInitSandbox3D() {
  const container = document.getElementById(active3dHost);
  if (!container || !container.clientWidth) return;
  if (renderer3d) { try { renderer3d.dispose(); } catch (e) {} }
  scene3d = new THREE.Scene();
  const c = getWorld().culture;
  const bg = SANDBOX_BG[c.atmosphere] || SANDBOX_BG.tense;
  scene3d.background = new THREE.Color(bg[1]);

  camera3d = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 2000);
  renderer3d = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer3d.setSize(container.clientWidth, container.clientHeight);
  renderer3d.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.innerHTML = '';
  container.appendChild(renderer3d.domCanvas || renderer3d.domElement);

  scene3d.add(new THREE.AmbientLight(0xffffff, 0.55));
  const dir = new THREE.DirectionalLight(0xffffff, 0.85);
  dir.position.set(6, 8, 10);
  scene3d.add(dir);
  const point = new THREE.PointLight(0x88bbff, 0.8, 200);
  point.position.set(0, 0, 0);
  scene3d.add(point);

  nodes3d = {}; lines3d = {};
  orbitState.dist = cosmosMode === 'universe' ? 26 : 8;
  orbitState.rx = -0.25; orbitState.ry = 0.4;
  updateCameraCosmos();

  if (cosmosMode === 'universe') buildUniverse();
  else buildPlanet(activeBodyId);

  if (!controlsBound) { addOrbitControls(); add3DInteractionListeners(); controlsBound = true; }
  startCosmosAnim();
  renderSandbox3D();
  renderCosmosInfo();
}

// 星空粒子背景
function addStarfield(count, spread) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) pos[i] = (Math.random() - 0.5) * spread;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.06, transparent: true, opacity: 0.5 });
  const stars = new THREE.Points(geo, mat);
  stars.userData.starfield = true;
  scene3d.add(stars);
  return stars;
}

/* ---------------- 3D 星球：真实立体球 + 地形起伏 + 势力版图 ---------------- */
// 确定性伪随机（同一 seed 结果一致）
function seededNoise(seed) {
  let x = seed >>> 0;
  return function () {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
// 简单值噪声（球面三维），用于地形起伏
function noise3(x, y, z, seed) {
  const s = Math.sin(x * 1.7 + y * 2.3 + z * 1.1 + seed) +
            Math.sin(x * 3.1 - y * 1.9 + z * 2.7 + seed * 1.3) * 0.5 +
            Math.sin(x * 0.9 + y * 4.1 - z * 1.5 + seed * 2.1) * 0.25;
  return s / 1.75; // 约 -1 ~ 1
}
// 生成带地形起伏的星球几何体（顶点颜色表现海洋/陆地/高山/极地）
function makeTerrainPlanet(R, seed, baseColor) {
  const geo = new THREE.SphereGeometry(R, 96, 64);
  const pos = geo.attributes.position;
  const colors = [];
  const base = new THREE.Color(baseColor);
  // v7：分层设色色带（深海→浅海→低地→丘陵→山地→雪峰），参考分层设色地形图
  const deepSea = new THREE.Color('#2a5c8a');
  const shallow  = new THREE.Color('#4a8fc4');
  const lowland  = new THREE.Color('#7fae6a');
  const hill     = new THREE.Color('#a8b96a');
  const mountain = new THREE.Color('#c19a6a');
  const snow     = new THREE.Color('#e8e4dc');
  const ice = new THREE.Color('#eef4f8');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const h = noise3(n.x * 2.4, n.y * 2.4, n.z * 2.4, seed) * 0.5 +
              noise3(n.x * 6, n.y * 6, n.z * 6, seed + 7) * 0.22;
    const elev = h; // -0.7 ~ 0.7
    const radius = R * (1 + (elev > 0 ? elev * 0.09 : elev * 0.02));
    v.copy(n).multiplyScalar(radius);
    pos.setXYZ(i, v.x, v.y, v.z);
    let col;
    if (elev < -0.28) col = deepSea.clone();
    else if (elev < -0.05) col = deepSea.clone().lerp(shallow, clamp((elev + 0.28) / 0.23, 0, 1));
    else if (elev < 0.08) col = shallow.clone().lerp(lowland, clamp((elev + 0.05) / 0.13, 0, 1));
    else if (elev < 0.18) col = lowland.clone().lerp(hill, clamp((elev - 0.08) / 0.1, 0, 1));
    else if (elev < 0.30) col = hill.clone().lerp(mountain, clamp((elev - 0.18) / 0.12, 0, 1));
    else col = mountain.clone().lerp(snow, clamp((elev - 0.30) / 0.2, 0, 1));
    // 极地冰盖
    const lat = Math.abs(n.y);
    if (lat > 0.82) col.lerp(ice, clamp((lat - 0.82) / 0.12, 0, 1));
    colors.push(col.r, col.g, col.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
// 大气辉光（略大的半透明球，背面渲染）
function makeAtmosphere(R, color) {
  const geo = new THREE.SphereGeometry(R * 1.18, 48, 32);
  const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.12, side: THREE.BackSide });
  return new THREE.Mesh(geo, mat);
}
// 云层（半透明球，缓慢自转）
function makeClouds(R, seed) {
  const geo = new THREE.SphereGeometry(R * 1.13, 48, 32);
  const mat = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, shininess: 0 });
  const m = new THREE.Mesh(geo, mat);
  m.userData.cloud = true;
  return m;
}
// 把势力版图（球面片）贴到星球上：按大陆归属势力着色
function addTerritoryPatches(group, R, continents, w) {
  const patches = [];
  continents.forEach((ct, i) => {
    const seed = Number(ct.seed) || (i + 1);
    const phiStart = (seed * 1.7) % (Math.PI * 2);
    const phiLen = 0.7 + (seed % 3) * 0.3;
    const thetaStart = 0.5 + ((seed * 0.9) % 1.8);
    const thetaLen = 0.45 + (seed % 2) * 0.3;
    const fac = getFaction(w, ct.ownerFactionId);
    const color = fac ? fac.color : ct.color;
    const geo = new THREE.SphereGeometry(R * 1.085, 40, 28, phiStart, phiLen, thetaStart, thetaLen);
    const mat = new THREE.MeshPhongMaterial({ color: color, emissive: color, emissiveIntensity: 0.35, side: THREE.DoubleSide, shininess: 30, transparent: true, opacity: 0.82 });
    const patch = new THREE.Mesh(geo, mat);
    patch.userData = { kind: 'continent', id: ct.id, factionId: ct.ownerFactionId };
    group.add(patch);
    nodes3d[ct.id] = patch;
    patches.push(patch);
    // 版图边界描线
    const edgeGeo = new THREE.SphereGeometry(R * 1.095, 40, 28, phiStart, phiLen, thetaStart, thetaLen);
    const edgeMat = new THREE.MeshBasicMaterial({ color: color, wireframe: true, transparent: true, opacity: 0.28, side: THREE.DoubleSide });
    group.add(new THREE.Mesh(edgeGeo, edgeMat));
  });
  return patches;
}

// 宇宙模式：中央恒星 + 各星球沿轨道分布（真实立体球）
function buildUniverse() {
  const w = getWorld();
  addStarfield(420, 130);
  // 中央恒星：发光球 + 日冕
  const sunGeo = new THREE.SphereGeometry(1.6, 48, 48);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const sun = new THREE.Mesh(sunGeo, sunMat);
  sun.userData = { kind: 'star' };
  scene3d.add(sun);
  const corona = makeAtmosphere(1.7, 0xffca6a);
  corona.material.opacity = 0.28;
  scene3d.add(corona);
  const glow = new THREE.PointLight(0xffd98a, 2.4, 140);
  scene3d.add(glow);

  const bodies = w.cosmos.bodies || [];
  bodies.forEach((b, i) => {
    const orbit = b.orbit || (4 + i * 1.6);
    // 轨道环
    const ringGeo = new THREE.RingGeometry(orbit - 0.025, orbit + 0.025, 128);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x6b7f9e, side: THREE.DoubleSide, transparent: true, opacity: 0.3 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    scene3d.add(ring);
    // 星球组（含地形球 + 大气 + 云 + 版图）
    const size = (b.size || 1) * 0.62;
    const seed = (b.id || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), i * 13 + 5);
    const group = new THREE.Group();
    const terrain = makeTerrainPlanet(size, seed, b.color);
    const planetMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 16, specular: 0x223344 });
    const globe = new THREE.Mesh(terrain, planetMat);
    globe.userData = { kind: 'body', id: b.id, spin: 0.004 + (i % 3) * 0.002 };
    group.add(globe);
    group.add(makeAtmosphere(size, b.color));
    group.add(makeClouds(size, seed));
    // 归属势力版图（挂在球体上，随自转）
    if ((b.continents || []).length) addTerritoryPatches(globe, size, b.continents, w);
    const ang = b.angle || (i * 1.7);
    group.position.set(Math.cos(ang) * orbit, 0, Math.sin(ang) * orbit);
    group.userData = { kind: 'bodyGroup', id: b.id, orbit: orbit, angle: ang, speed: b.speed || 0.06, baseSize: size };
    scene3d.add(group);
    nodes3d[b.id] = globe; // 射线拾取用球体
    nodes3d['__g_' + b.id] = group;
  });
}

// 星球模式：真实立体星球本体 + 大气 + 云 + 大陆板块势力版图
function buildPlanet(bodyId) {
  const w = getWorld();
  const b = (w.cosmos.bodies || []).find(x => x.id === bodyId);
  addStarfield(300, 100);
  const R = 2.6;
  const seed = (b && b.id || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 17);
  const group = new THREE.Group();
  const terrain = makeTerrainPlanet(R, seed, b ? b.color : '#5dd6c4');
  const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 20, specular: 0x334455 });
  const globe = new THREE.Mesh(terrain, mat);
  globe.userData = { kind: 'globe', spin: 0.0025 };
  group.add(globe);
  group.add(makeAtmosphere(R, b ? b.color : '#5dd6c4'));
  const clouds = makeClouds(R, seed);
  group.add(clouds);
  scene3d.add(group);
  nodes3d.__globe = globe;
  nodes3d.__clouds = clouds;
  nodes3d.__planetGroup = group;
  const continents = (b && b.continents) || [];
  addTerritoryPatches(globe, R, continents, w);
}

// 相机随旋转状态定位
function updateCameraCosmos() {
  if (!camera3d) return;
  const d = orbitState.dist;
  camera3d.position.x = d * Math.sin(orbitState.ry) * Math.cos(orbitState.rx);
  camera3d.position.y = d * Math.sin(orbitState.rx);
  camera3d.position.z = d * Math.cos(orbitState.ry) * Math.cos(orbitState.rx);
  camera3d.lookAt(0, 0, 0);
}

// 星球公转动画
function startCosmosAnim() {
  if (cosmosAnim) cancelAnimationFrame(cosmosAnim);
  const loop = () => {
    if (!renderer3d || !scene3d || !camera3d) return;
    if (cosmosMode === 'universe') {
      const w = getWorld();
      (w.cosmos.bodies || []).forEach(b => {
        const group = nodes3d['__g_' + b.id];
        const globe = nodes3d[b.id];
        if (!group || !group.userData) return;
        group.userData.angle += (group.userData.speed || 0.06) * 0.016;
        const o = group.userData.orbit || 4;
        group.position.set(Math.cos(group.userData.angle) * o, 0, Math.sin(group.userData.angle) * o);
        if (globe && globe.userData.spin) globe.rotation.y += globe.userData.spin;
      });
    } else {
      const globe = nodes3d.__globe, clouds = nodes3d.__clouds;
      if (globe && globe.userData.spin) globe.rotation.y += globe.userData.spin;
      if (clouds) clouds.rotation.y += 0.0008;
    }
    renderer3d.render(scene3d, camera3d);
    cosmosAnim = requestAnimationFrame(loop);
  };
  cosmosAnim = requestAnimationFrame(loop);
}

// 轨道控制：拖拽旋转 + 滚轮缩放（两个层级共用）
function addOrbitControls() {
  const container = document.getElementById(active3dHost);
  if (!container) return;
  container.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    orbitState.rotating = true; orbitState.moved = 0;
    orbitState.px = e.clientX; orbitState.py = e.clientY;
  });
  container.addEventListener('mousemove', e => {
    if (!orbitState.rotating) return;
    const dx = e.clientX - orbitState.px, dy = e.clientY - orbitState.py;
    orbitState.moved += Math.abs(dx) + Math.abs(dy);
    orbitState.ry += dx * 0.006;
    orbitState.rx = clamp(orbitState.rx + dy * 0.006, -1.45, 1.45);
    orbitState.px = e.clientX; orbitState.py = e.clientY;
    updateCameraCosmos();
  });
  window.addEventListener('mouseup', () => { orbitState.rotating = false; });
  container.addEventListener('wheel', e => {
    e.preventDefault();
    const min = cosmosMode === 'universe' ? 8 : 4;
    const max = cosmosMode === 'universe' ? 60 : 16;
    orbitState.dist = clamp(orbitState.dist + e.deltaY * 0.02, min, max);
    updateCameraCosmos();
  }, { passive: false });
  // 触摸旋转
  container.addEventListener('touchstart', e => {
    if (!e.touches.length) return;
    orbitState.rotating = true; orbitState.moved = 0;
    orbitState.px = e.touches[0].clientX; orbitState.py = e.touches[0].clientY;
  }, { passive: true });
  container.addEventListener('touchmove', e => {
    if (!orbitState.rotating || !e.touches.length) return;
    const dx = e.touches[0].clientX - orbitState.px, dy = e.touches[0].clientY - orbitState.py;
    orbitState.moved += Math.abs(dx) + Math.abs(dy);
    orbitState.ry += dx * 0.006;
    orbitState.rx = clamp(orbitState.rx + dy * 0.006, -1.45, 1.45);
    orbitState.px = e.touches[0].clientX; orbitState.py = e.touches[0].clientY;
    updateCameraCosmos();
  }, { passive: true });
  container.addEventListener('touchend', () => { orbitState.rotating = false; });
}

// 射线拾取：宇宙点击星球进入，星球模式点击大陆选中势力
function add3DInteractionListeners() {
  const container = document.getElementById(active3dHost);
  if (!container) return;
  const pick = (clientX, clientY) => {
    const rect = container.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera3d);
    const all = [];
    Object.values(nodes3d).forEach(n => { if (n && n.isMesh) all.push(n); });
    return raycaster.intersectObjects(all, false);
  };
  container.addEventListener('click', e => {
    if (orbitState.moved > 6) return; // 拖动不触发点击
    const hits = pick(e.clientX, e.clientY);
    if (!hits.length) return;
    const obj = hits[0].object;
    const kind = obj.userData && obj.userData.kind;
    if (kind === 'body') {
      enterPlanet(obj.userData.id);
    } else if (kind === 'continent') {
      if (obj.userData.factionId) selectedFactionId = obj.userData.factionId;
      selectedGeoId = null;
      renderCosmosInfo();
    }
  });
  container.addEventListener('touchend', e => {
    if (orbitState.moved > 8 || !e.changedTouches.length) return;
    const hits = pick(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    if (!hits.length) return;
    const obj = hits[0].object;
    if (obj.userData && obj.userData.kind === 'body') enterPlanet(obj.userData.id);
    else if (obj.userData && obj.userData.kind === 'continent') {
      if (obj.userData.factionId) selectedFactionId = obj.userData.factionId;
      renderCosmosInfo();
    }
  });
}

// 进入某星球（大陆板块视图）
function enterPlanet(bodyId) {
  const w = getWorld();
  const b = (w.cosmos.bodies || []).find(x => x.id === bodyId);
  if (!b) return;
  cosmosMode = 'planet'; activeBodyId = bodyId;
  doInitSandbox3D();
  toast('已进入星球：' + b.name);
}
// 返回宇宙视图
function exitToUniverse() {
  cosmosMode = 'universe'; activeBodyId = null;
  doInitSandbox3D();
}
function syncCosmosBackBtn() {
  const btn = document.getElementById('cosmosBackBtn');
  if (btn) btn.style.display = (sandboxView === '3d' && cosmosMode === 'planet') ? '' : 'none';
}
// 3D 信息面板：星球列表 / 大陆势力划分
function renderCosmosInfo() {
  const w = getWorld();
  const ids = ['sandboxInfo', 'panelSandboxInfo'];
  let html = '';
  if (cosmosMode === 'universe') {
    const bodies = w.cosmos.bodies || [];
    html = '<h3>诸天宇宙 <span class="hint">· ' + bodies.length + ' 个星球</span></h3>' +
      '<div class="info-sub">旋转查看，点击星球进入其大陆板块与势力划分。</div>';
    if (!bodies.length) {
      html += '<div class="empty" style="margin-top:10px">尚未设定星球。可在世界设定中添加诸天星球。</div>';
    } else {
      html += bodies.map(b => {
        const owner = getFaction(w, b.ownerFactionId);
        return '<div class="cosmos-body-row" data-body="' + esc(b.id) + '">' +
          '<i class="faction-dot" style="background:' + esc(b.color) + '"></i>' +
          '<b>' + esc(b.name) + '</b>' +
          '<span class="hint">' + (owner ? '归属：' + esc(owner.name) : '无归属') + ' · ' + (b.continents || []).length + ' 块大陆</span>' +
          '</div>';
      }).join('');
    }
  } else {
    const b = (w.cosmos.bodies || []).find(x => x.id === activeBodyId);
    if (!b) { html = '<div class="empty">星球不存在</div>'; }
    else {
      const owner = getFaction(w, b.ownerFactionId);
      html = '<h3 style="color:' + esc(b.color) + '">' + esc(b.name) + '</h3>' +
        '<div class="info-sub">' + esc(b.desc || '') + '</div>' +
        (owner ? '<div class="info-sub">归属势力：<b>' + esc(owner.name) + '</b></div>' : '<div class="info-sub">无归属势力</div>') +
        '<div class="info-sub" style="margin-top:10px">大陆板块与势力划分</div>';
      const cts = b.continents || [];
      html += cts.length ? cts.map(ct => {
        const fac = getFaction(w, ct.ownerFactionId);
        return '<div class="cosmos-continent-row">' +
          '<i class="faction-dot" style="background:' + esc(ct.color) + '"></i>' +
          '<b>' + esc(ct.name) + '</b>' +
          '<span class="hint">' + (fac ? esc(fac.name) : '无归属') + (ct.desc ? ' · ' + esc(ct.desc) : '') + '</span>' +
          '</div>';
      }).join('') : '<div class="empty">该星球尚未划分大陆板块。</div>';
    }
  }
  ids.forEach(id => { const box = document.getElementById(id); if (box) box.innerHTML = html; });
}

// 更新世界位置（3D 拖拽星球时）——诸天模式下星球位置由 orbit/angle 决定，此处保留兼容
function updateWorldPositionFrom3D(node3d) { /* noop: cosmos uses orbit data */ }

function disposeSandbox3D() {
  if (cosmosAnim) { cancelAnimationFrame(cosmosAnim); cosmosAnim = null; }
  if (renderer3d) { try { renderer3d.dispose(); } catch (e) {} renderer3d = null; }
  scene3d = null; camera3d = null; nodes3d = {}; lines3d = {};
}

function renderSandbox3D() {
  if (!scene3d || !camera3d || !renderer3d) return;
  renderer3d.render(scene3d, camera3d);
}

function updateSandbox3D() {
  if (!scene3d || !camera3d || !renderer3d) return;
  // 数据变化时重建场景（保持当前层级）
  doInitSandbox3D();
}

/* ---------------- 模态框 ---------------- */
function openModal(title, body, confirmText, onConfirm, danger) {
  const backdrop = document.getElementById('modalBackdrop');
  const modal = document.getElementById('modal');
  modal.innerHTML =
    '<h2>' + esc(title) + '</h2>' + body +
    '<div class="modal-actions">' +
    '<button class="btn btn-ghost" id="modalCancel">取消</button>' +
    '<button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" id="modalOk">' + esc(confirmText || '确定') + '</button>' +
    '</div>';
  modalConfirm = onConfirm || null;
  backdrop.hidden = false;
  document.getElementById('modalCancel').onclick = closeModal;
  document.getElementById('modalOk').onclick = function () {
    if (!modalConfirm || modalConfirm() !== false) closeModal();
  };
  const first = modal.querySelector('input, select, textarea');
  if (first) setTimeout(() => first.focus(), 30);
}
function closeModal() {
  document.getElementById('modalBackdrop').hidden = true;
  modalConfirm = null;
}

/* ---------------- v8：分级事件汇报渲染 ---------------- */
function renderReports() {
  const w = getWorld();
  const levelSel = document.getElementById('reportLevelFilter');
  const entitySel = document.getElementById('reportEntityFilter');
  const box = document.getElementById('reportList');
  if (!box) return;
  const levelRaw = levelSel ? levelSel.value : 'all';
  const level = (levelRaw === 'all' || REPORT_LEVELS[levelRaw]) ? levelRaw : 'all';
  const prevEntity = entitySel ? entitySel.value : 'all';
  const reports = Array.isArray(w.reports) ? w.reports : [];
  // 对象下拉：随层级过滤重建，保留原选择
  if (entitySel) {
    const pool = reports.filter(r => level === 'all' || r.level === level);
    const map = {};
    pool.forEach(r => { if (r.entityId) map[r.entityId] = r.entityName || r.entityId; });
    let html = '<option value="all">全部对象</option>';
    Object.keys(map).forEach(id => { html += '<option value="' + esc(id) + '">' + esc(map[id]) + '</option>'; });
    entitySel.innerHTML = html;
    entitySel.value = map[prevEntity] ? prevEntity : 'all';
  }
  const entityRaw = entitySel ? entitySel.value : 'all';
  const entity = (entityRaw && entityRaw !== 'all') ? entityRaw : 'all';
  const shown = reports.filter(r =>
    (level === 'all' || r.level === level) && (entity === 'all' || r.entityId === entity)
  ).slice().reverse().slice(0, 600); // 仅渲染最近 600 条，避免大量日报拖慢界面（数据本身全部保留）
  if (!shown.length) {
    box.innerHTML = '<div class="report-empty">暂无汇报。选择「按年 / 按月 / 按天」推演后，世界、国家、地区、城市与乡村会按各自频率自动生成汇报。</div>';
    return;
  }
  box.innerHTML = shown.map(r => {
    const lv = REPORT_LEVELS[r.level] || { name: r.level, color: '#8fa3b8' };
    const cat = REPORT_CATS[r.category] || '其他';
    return '<div class="report-item" data-level="' + esc(r.level) + '">' +
      '<div class="report-head">' +
      '<span class="report-level" style="color:' + esc(lv.color) + '">' + esc(lv.name) + '</span>' +
      '<span class="report-stamp">' + esc(r.stamp || ('第' + r.turn + '年')) + '</span>' +
      '<span class="report-title">' + esc(r.title) + '</span>' +
      (r.entityName ? '<span class="report-stamp">· ' + esc(r.entityName) + '</span>' : '') +
      '</div>' +
      '<div class="report-detail">' + esc(r.detail) + '</div>' +
      '<div class="report-chain">' +
      (r.cause ? '<span><b>前因</b> ' + esc(r.cause) + '</span>' : '') +
      '<span><b>类别</b> ' + esc(cat) + '</span>' +
      (r.impact ? '<span><b>影响</b> ' + esc(r.impact) + '</span>' : '') +
      '</div></div>';
  }).join('');
}
function syncMapStyleUI() {
  const w = getWorld();
  const style = (w.mapStyle || 'county');
  ['mapStyleSelect', 'panelMapStyleSelect'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = style;
  });
  const sub = String(w.mapSubdivision || ORGANIC.subDefault);
  ['subdivisionSelect', 'panelSubdivisionSelect'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = sub;
  });
}

/* ---------------- 渲染 ---------------- */
function renderAll() {
  renderWorldList();
  renderHeader();
  renderOverview();
  renderRules();
  renderSettings();
  renderFactions();
  renderCliques();
  renderCharacters();
  renderRaces();
  renderSystems();
  renderInstitutions();
  renderPowerhouses();
  renderCausality();
  renderChronicle();
  renderBooks();
  if (activeTab === 'reports') renderReports();
  syncMapStyleUI();
  renderHistory();
  if (sandboxView === '2d') renderSandbox2D();
  else if (sandboxView === '3d') updateSandbox3D();
}

function renderWorldList() {
  const list = document.getElementById('worldList');
  list.innerHTML = state.worlds.map(w =>
    '<button class="world-item' + (w.id === state.activeWorldId ? ' active' : '') + '" data-id="' + esc(w.id) + '">' +
    '<span class="world-item-name">' + esc(w.name) + '</span>' +
    '<span class="world-item-meta">' + esc(w.genre) + ' · 第 ' + w.turn + ' 年</span>' +
    '</button>'
  ).join('');
}

function renderHeader() {
  const w = getWorld();
  document.getElementById('worldTitle').textContent = w.name;
  document.getElementById('worldMeta').textContent =
    w.genre + (w.description ? ' · ' + w.description : '') + ' · ' + w.factions.length + ' 个势力';
}

function renderOverview() {
  const w = getWorld();
  const tb = document.getElementById('turnBadge');
  if (tb) tb.textContent = formatDate(w);

  // 空白世界引导：新建世界默认空白，引导用户进入各标签自定义
  const blankEl = document.getElementById('blankGuide');
  if (blankEl) {
    const isBlank = w.isBlank && !w.factions.length && !w.geo.length && !w.races.length;
    blankEl.style.display = isBlank ? '' : 'none';
    if (isBlank) {
      blankEl.innerHTML =
        '<div class="blank-guide-title">这是一个空白世界，开始你的创作吧</div>' +
        '<div class="blank-guide-sub">点击下面任意入口，逐步编写你的世界。内容随时可修改。</div>' +
        '<div class="blank-guide-steps">' +
        '<button class="blank-step" data-goto="settings"><b>1</b><span>世界设定</span><small>背景、货币、地区、纪年</small></button>' +
        '<button class="blank-step" data-goto="races"><b>2</b><span>种族图鉴</span><small>创建种族与人口特征</small></button>' +
        '<button class="blank-step" data-goto="systems"><b>3</b><span>体系修炼</span><small>修炼/魔法体系与境界</small></button>' +
        '<button class="blank-step" data-goto="factions"><b>4</b><span>势力体系</span><small>势力、方针、之主、坐落</small></button>' +
        '<button class="blank-step" data-goto="characters"><b>5</b><span>人物志</span><small>来历、境界、势力归属</small></button>' +
        '<button class="blank-step" data-goto="import"><b>✦</b><span>文档导入</span><small>从设定文档自动识别</small></button>' +
        '</div>';
    }
  }

  document.getElementById('envGrid').innerHTML = ENV_DEFS.map(d => {
    const v = w.env[d.key];
    const warn = (d.key === 'resources' && v < 30) || (d.key === 'harshness' && v > 70) || (d.key === 'order' && v < 30);
    return '<div class="env-cell">' +
      '<div class="env-cell-top"><span>' + esc(d.name) + '</span><span class="env-cell-value">' + v + '</span></div>' +
      '<div class="env-bar' + (warn ? ' warn' : '') + '"><i style="width:' + v + '%"></i></div>' +
      '</div>';
  }).join('');

  const culture = w.culture;
  const structure = STRUCTURES[culture.structure] || STRUCTURES.multipolar;
  const atmosphere = ATMOSPHERES[culture.atmosphere] || ATMOSPHERES.tense;
  document.getElementById('settingSummary').innerHTML =
    '<div class="summary-item"><div class="summary-key">货币</div><div class="summary-val">' +
    esc(baseCurrency(culture).name) + '（' + esc(baseCurrency(culture).symbol) + '） · 购买力 ' + baseCurrency(culture).value + ' · 通胀 ' + baseCurrency(culture).inflation + '</div></div>' +
    '<div class="summary-item"><div class="summary-key">世界格局</div><div class="summary-val">' + esc(structure.name) + '</div></div>' +
    '<div class="summary-item"><div class="summary-key">世界气氛</div><div class="summary-val">' + esc(atmosphere.name) + '</div></div>' +
    '<div class="summary-item"><div class="summary-key">社会运行逻辑</div><div class="summary-val">' + esc(LOGICS[culture.logic].name) + '</div></div>' +
    culture.notes.map(n =>
      '<div class="summary-item"><div class="summary-key">' + esc(n.key) + '</div><div class="summary-val">' + esc(n.value) + '</div></div>'
    ).join('') +
    '<div class="summary-item"><div class="summary-key">体系</div><div class="summary-val">' + ((w.systems || []).length ? (w.systems || []).map(sy => esc(sy.name)).join('、') : '未设定') + '</div></div>' +
    '<div class="summary-item"><div class="summary-key">人物</div><div class="summary-val">' + (w.characters || []).filter(c => c.status === 'alive').length + ' 位在世（共 ' + (w.characters || []).length + '）</div></div>' +
    '<div class="summary-item"><div class="summary-key">编年史</div><div class="summary-val">' + (w.chronicle || []).length + ' 条大事记</div></div>';

  const symbol = esc(culture.currency.symbol);
  const maxPop = Math.max(1, ...w.factions.map(f => Number(f.population) || 0));
  document.getElementById('factionGrid').innerHTML = w.factions.map(f => {
    const deltas = w.lastDeltas[f.id] || {};
    const terr = (w.geo || []).filter(g => g.ownerFactionId === f.id).length;
    const rows = QUANT_KEYS.map(key => {
      const a = ATTRS.find(x => x.key === key);
      const d = Number(deltas[key]) || 0;
      const deltaHTML = d === 0 ? '' :
        '<span class="delta ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '') + fmtNum(d) + '</span>';
      const val = key === 'wealth' ? fmtWealth(f[key], symbol) : fmtNum(f[key]);
      const width = clamp((Number(f[key]) / (key === 'population' ? maxPop : (key === 'wealth' ? Math.max(1, ...w.factions.map(x => x.wealth)) : Math.max(1, ...w.factions.map(x => x.military)))) * 100), 3, 100);
      return '<div class="stat-row">' +
        '<span class="stat-label">' + a.name + '</span>' +
        '<span class="stat-track"><i class="stat-fill" style="width:' + width.toFixed(1) + '%;background:' + esc(f.color) + '"></i></span>' +
        '<span class="stat-num" title="' + fmtFull(f[key]) + '">' + val + deltaHTML + '</span>' +
        '</div>';
    }).join('');
    return '<div class="faction-card">' +
      '<div class="faction-card-head">' +
      '<i class="faction-dot" style="background:' + esc(f.color) + '"></i>' +
      '<span class="faction-name">' + esc(f.name) + '</span>' +
      '<span class="faction-traits">' + esc(f.traits || '无特质') + ' · 领地 ' + terr + '</span>' +
      '</div>' + rows + '</div>';
  }).join('');

  const recent = w.logs.slice(-4).reverse();
  document.getElementById('logPreview').innerHTML = recent.length
    ? recent.map(logLineHTML).join('')
    : '<div class="empty">尚无事件。点击「推演一年」或「开始推演」。</div>';
  renderPowerhouses();
}

function logLineHTML(log) {
  return '<div class="log-line">' +
    '<span class="log-turn">第' + log.turn + '年</span>' +
    '<span class="log-type">【' + esc(log.type) + '】</span>' +
    '<span class="log-text">' + esc(log.text) + '</span>' +
    '</div>';
}

function renderRules() {
  const w = getWorld();
  document.getElementById('envSliders').innerHTML = ENV_DEFS.map(d =>
    '<div class="slider-row" data-env="' + d.key + '">' +
    '<label><span>' + esc(d.name) + '</span><span class="env-val">' + w.env[d.key] + '</span></label>' +
    '<input type="range" min="0" max="100" value="' + w.env[d.key] + '">' +
    '<div class="slider-desc">' + esc(d.desc) + '</div>' +
    '</div>'
  ).join('');

  document.getElementById('customRules').innerHTML = w.rules.length ? w.rules.map(r =>
    '<div class="rule-row" data-rid="' + esc(r.id) + '">' +
    '<input type="text" data-field="name" value="' + esc(r.name) + '" placeholder="规则名称">' +
    '<select data-field="aspect">' + Object.keys(ASPECTS).map(k =>
      '<option value="' + k + '"' + (r.aspect === k ? ' selected' : '') + '>' + ASPECTS[k] + '</option>'
    ).join('') + '</select>' +
    '<input type="number" data-field="value" min="0" max="100" value="' + r.value + '">' +
    '<button class="icon-btn" data-act="del" title="删除规则">×</button>' +
    '<input type="range" data-field="range" min="0" max="100" value="' + r.value + '">' +
    '</div>'
  ).join('') : '<div class="empty">暂无自定义规则，可在下方添加。</div>';
}

function renderSettings() {
  const w = getWorld();
  const c = w.culture;
  const cur = c.currency;

  // 世界背景
  const worldDesc = document.getElementById('worldDescription');
  if (worldDesc) worldDesc.value = w.description || '';
  const superEl = document.getElementById('worldSupernatural');
  if (superEl) superEl.value = w.culture.supernatural || '';

  // 地理区域
  const geoEditor = document.getElementById('geoEditor');
  if (geoEditor) {
    const geos = w.geo || [];
    geoEditor.innerHTML = geos.length ? geos.map(g =>
      '<div class="geo-edit-card" data-gid="' + esc(g.id) + '">' +
      '<div class="geo-edit-head">' +
      '<input type="color" data-field="color" value="' + esc(g.color) + '" title="地形颜色">' +
      '<select data-field="type" title="地形类型" style="max-width:110px">' + GEO_TYPE_KEYS.map(k => '<option value="' + k + '"' + ((g.type || 'continent') === k ? ' selected' : '') + '>' + GEO_TYPES[k].icon + ' ' + GEO_TYPES[k].name + '</option>').join('') + '</select>' +
      '<input type="text" data-field="name" value="' + esc(g.name) + '" placeholder="地形名称（大陆/海/山脉…）">' +
      '<button class="icon-btn" data-act="del" title="删除地形">×</button>' +
      '</div>' +
      '<input type="text" data-field="desc" value="' + esc(g.desc) + '" placeholder="地形描述（地貌、气候、物产…）">' +
      '<div class="geo-edit-row"><span class="geo-field-label">归属</span>' +
      '<select data-field="ownerFactionId"><option value="">无主之地</option>' + w.factions.map(f =>
        '<option value="' + esc(f.id) + '"' + (g.ownerFactionId === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select>' +
      '<span class="geo-field-label" style="margin-left:8px">承载</span>' +
      '<input type="number" min="1000" step="1000" data-field="capacity" value="' + Math.round(g.capacity) + '" title="人口承载基数"></div>' +
      '<div class="geo-edit-row"><span class="geo-field-label">大小</span>' +
      '<input type="range" min="0.4" max="2.6" step="0.1" data-field="scale" value="' + Number(g.scale || 1) + '" title="自定义地形大小">' +
      '<span class="geo-scale-val">' + Number(g.scale || 1).toFixed(1) + '×</span>' +
      '<span class="geo-field-label" style="margin-left:8px">海拔</span>' +
      '<input type="number" step="50" data-field="elevation" value="' + Math.round(g.elevation || 0) + '" title="海拔（米），决定分层设色">' +
      '<span class="geo-elev-tag" style="background:' + elevationColor(g.elevation) + '">' + elevationName(g.elevation) + '</span></div>' +
      '<div class="geo-edit-row"><span class="geo-field-label">✦超凡</span>' +
      '<input type="text" data-field="supernatural" value="' + esc(g.supernatural || '') + '" placeholder="该地的超凡力量/异象/传说"></div>' +
      '<div class="geo-edit-row"><span class="geo-field-label">习俗</span>' +
      '<input type="text" data-field="customs" value="' + esc(g.customs) + '" placeholder="当地风俗、礼仪、禁忌"></div>' +
      '<div class="geo-edit-row"><span class="geo-field-label">律法</span>' +
      '<input type="text" data-field="laws" value="' + esc(g.laws) + '" placeholder="当地法律、制度、禁令"></div>' +
      '</div>'
    ).join('') : '<div class="empty">暂无地形。点击「+ 添加地形」新增大陆、海洋、山脉、湖泊等，组成一整块大陆版图。</div>';
  }

  // 纪年 / 时间线
  const tlEditor = document.getElementById('timelineEditor');
  if (tlEditor) {
    const tls = w.timeline || [];
    tlEditor.innerHTML = tls.length ? tls.map(t =>
      '<div class="timeline-row" data-tid="' + esc(t.id) + '">' +
      '<input type="number" data-field="year" value="' + t.year + '" title="第几年">' +
      '<input type="text" data-field="title" value="' + esc(t.title) + '" placeholder="纪元名称">' +
      '<input type="text" data-field="desc" value="' + esc(t.desc) + '" placeholder="事件描述">' +
      '<button class="icon-btn" data-act="del" title="删除">×</button>' +
      '</div>'
    ).join('') : '<div class="empty">暂无纪年节点，可标记关键历史时期。</div>';
  }

  renderCurrencyEditor();
  renderCosmosEditor();

  const toneEditor = document.getElementById('worldToneEditor');
  const toneRow = (label, key, options, noteKey, noteValue) =>
    '<div class="setting-field"><label>' + label + '<select data-tone="' + key + '">' +
    Object.keys(options).map(k => '<option value="' + k + '"' + (c[key] === k ? ' selected' : '') + '>' + esc(options[k].name) + '</option>').join('') +
    '</select></label><div class="setting-desc">' + esc(options[c[key]].desc) + '</div>' +
    '<label>补充说明<input type="text" data-tone-note="' + noteKey + '" value="' + esc(noteValue) + '" placeholder="可留空"></label></div>';
  toneEditor.innerHTML =
    toneRow('世界格局', 'structure', STRUCTURES, 'structureNote', c.structureNote) +
    toneRow('世界气氛', 'atmosphere', ATMOSPHERES, 'atmosphereNote', c.atmosphereNote) +
    toneRow('社会运行逻辑', 'logic', LOGICS, 'logicNote', c.logicNote);

  document.getElementById('customNotes').innerHTML = c.notes.length ? c.notes.map(n =>
    '<div class="rule-row note-row" data-nid="' + esc(n.id) + '">' +
    '<input type="text" data-field="key" value="' + esc(n.key) + '" placeholder="设定项">' +
    '<input type="text" data-field="value" value="' + esc(n.value) + '" placeholder="内容">' +
    '<button class="icon-btn" data-act="del" title="删除设定">×</button>' +
    '</div>'
  ).join('') : '<div class="empty">暂无自由设定条目。</div>';

  renderEvolutionEditor();
}

function renderCurrencyEditor() {
  const w = getWorld();
  const list = (w.culture.currencies || []);
  const host = document.getElementById('currencyEditor');
  if (!host) return;
  host.innerHTML = list.map((c, i) =>
    '<div class="currency-card' + (c.isBase ? ' base' : '') + '" data-cid="' + esc(c.id) + '">' +
    '<div class="currency-card-head">' +
    '<span class="currency-badge">' + (c.isBase ? '基准货币' : '第 ' + (i + 1) + ' 种') + '</span>' +
    '<input type="text" data-cfield="name" value="' + esc(c.name) + '" placeholder="货币名称">' +
    '<input type="text" data-cfield="symbol" value="' + esc(c.symbol) + '" placeholder="符号" style="max-width:64px">' +
    (c.isBase ? '' : '<button class="icon-btn" data-cact="del" title="删除货币">×</button>') +
    '</div>' +
    '<div class="currency-card-row">' +
    '<label>发行地区<input type="text" data-cfield="region" value="' + esc(c.region) + '" placeholder="哪个国家/地区发行"></label>' +
    '<label>汇率（兑基准）<input type="number" step="0.01" min="0.0001" data-cfield="rate" value="' + c.rate + '" title="1 单位该货币 = rate 单位基准货币"></label>' +
    (c.isBase ? '' : '<button class="btn btn-ghost btn-small" data-cact="base" title="设为基准货币">设为基准</button>') +
    '</div>' +
    '<div class="currency-card-row">' +
    '<label>购买力 ' + c.value + '<input type="range" min="0" max="100" data-cfield="value" value="' + c.value + '"></label>' +
    '<label>通胀率 ' + c.inflation + '<input type="range" min="0" max="100" data-cfield="inflation" value="' + c.inflation + '"></label>' +
    '</div>' +
    '<div class="currency-card-row">' +
    '<label>价格指数<input type="number" step="0.1" min="1" data-cfield="priceIndex" value="' + Math.round((c.priceIndex || 100) * 10) / 10 + '" title="100 为初始币值，越高越贬值"></label>' +
    '<label>发行量<input type="number" step="10000" min="0" data-cfield="supply" value="' + Math.round(c.supply || 1000000) + '" title="货币发行总量，超发会推高通胀"></label>' +
    '</div>' +
    '</div>'
  ).join('') || '<div class="empty">暂无货币，点击「添加货币」。</div>';
  updateCurrencyPreview();
}

function updateCurrencyPreview() {
  const w = getWorld();
  const list = (w.culture.currencies || []);
  const base = baseCurrency(w.culture);
  const el = document.getElementById('currencyPreview');
  if (!el) return;
  if (!list.length) { el.textContent = '尚未设定货币。'; return; }
  const parts = list.map(c => {
    const rate = c.isBase ? 1 : c.rate;
    const convert = (1 / (rate || 1)).toFixed(2);
    const pi = Math.round((c.priceIndex || 100) * 10) / 10;
    const trend = (c.history || []).slice(-12).map(h => h.priceIndex);
    const spark = trend.length > 1 ? '<svg class="cur-spark" width="72" height="16" viewBox="0 0 72 16">' +
      (function () {
        const min = Math.min.apply(null, trend), max = Math.max.apply(null, trend);
        const span = max - min || 1;
        return '<polyline fill="none" stroke="' + (trend[trend.length - 1] >= trend[0] ? '#ef6b6b' : '#5dd6c4') + '" stroke-width="1.5" points="' +
          trend.map((v, i) => (i / (trend.length - 1) * 70 + 1).toFixed(1) + ',' + (14 - (v - min) / span * 12).toFixed(1)).join(' ') + '"/>';
      })() + '</svg>' : '';
    return '<div class="cur-preview-row">' + c.name + '（' + c.symbol + '，' + esc(c.region) + '）1 单位 ≈ ' + convert + ' ' + base.symbol +
      '，价格指数 <b>' + pi + '</b>，购买力 ' + c.value + '，年通胀 ' + c.inflation + spark + '</div>';
  });
  el.innerHTML = '<b>汇率换算与通胀（基准：' + esc(base.name + ' ' + base.symbol) + '）</b>' +
    parts.join('') +
    '<br><span class="hint">价格指数 100 为初始币值，越高越贬值；通胀会在推演中逐月累积，恶性通胀冲击民心。</span>';
}

// 诸天星球编辑器
function renderCosmosEditor() {
  const w = getWorld();
  const host = document.getElementById('cosmosEditor');
  if (!host) return;
  const bodies = (w.cosmos && w.cosmos.bodies) || [];
  const facOpts = sel => '<option value="">无归属</option>' + w.factions.map(f =>
    '<option value="' + esc(f.id) + '"' + (sel === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('');
  host.innerHTML = bodies.length ? bodies.map((b, i) =>
    '<div class="cosmos-card" data-bid="' + esc(b.id) + '">' +
    '<div class="cosmos-card-head">' +
    '<input type="color" data-bfield="color" value="' + esc(b.color) + '" title="星球颜色">' +
    '<input type="text" data-bfield="name" value="' + esc(b.name) + '" placeholder="星球名称">' +
    '<button class="icon-btn" data-bact="delBody" title="删除星球">×</button>' +
    '</div>' +
    '<div class="cosmos-card-row">' +
    '<label>归属势力<select data-bfield="ownerFactionId">' + facOpts(b.ownerFactionId) + '</select></label>' +
    '<label>大小<input type="number" step="0.1" min="0.4" max="2.4" data-bfield="size" value="' + b.size + '"></label>' +
    '<label>轨道半径<input type="number" step="0.1" min="2" max="14" data-bfield="orbit" value="' + b.orbit + '"></label>' +
    '</div>' +
    '<input type="text" data-bfield="desc" value="' + esc(b.desc) + '" placeholder="星球描述（环境、归属背景…）">' +
    '<div class="continent-title">大陆板块与势力划分 <button class="btn btn-ghost btn-small" data-bact="addContinent">+ 添加大陆</button></div>' +
    '<div class="continent-list">' + ((b.continents || []).map(ct =>
      '<div class="continent-row" data-ctid="' + esc(ct.id) + '">' +
      '<input type="color" data-ctfield="color" value="' + esc(ct.color) + '">' +
      '<input type="text" data-ctfield="name" value="' + esc(ct.name) + '" placeholder="大陆名称">' +
      '<select data-ctfield="ownerFactionId">' + facOpts(ct.ownerFactionId) + '</select>' +
      '<input type="text" data-ctfield="desc" value="' + esc(ct.desc) + '" placeholder="描述">' +
      '<button class="icon-btn" data-ctact="delContinent" title="删除大陆">×</button>' +
      '</div>').join('') || '<div class="hint">尚无大陆板块</div>') + '</div>' +
    '</div>'
  ).join('') : '<div class="empty">尚未设定星球。多星球世界观（诸天）可在此添加，3D 沙盘会显示宇宙与各星球大陆划分。</div>';
}

function raceMixHTML(w, f) {
  const mix = f.raceMix || {};
  const assigned = Object.keys(mix).filter(k => mix[k] > 0);
  const rows = assigned.map(rid => {
    const race = w.races.find(r => r.id === rid);
    if (!race) return '';
    return '<div class="race-mix-row" data-race="' + esc(rid) + '">' +
      '<span class="race-mix-name"><i class="faction-dot" style="background:' + esc(race.color) + '"></i>' + esc(race.name) + '</span>' +
      '<input type="range" min="0" max="100" value="' + mix[rid] + '" data-mix-range="' + esc(rid) + '">' +
      '<input type="number" min="0" max="100" class="mix-val" value="' + mix[rid] + '" data-mix-num="' + esc(rid) + '">' +
      '</div>';
  }).join('');
  const available = w.races.filter(r => !(mix[r.id] > 0));
  const addSel = available.length
    ? '<div class="race-mix-add"><select data-mix-add="' + esc(f.id) + '"><option value="">+ 添加种族</option>' +
      available.map(r => '<option value="' + esc(r.id) + '">' + esc(r.name) + '</option>').join('') + '</select></div>'
    : '';
  return '<div class="race-mix">' +
    '<div class="race-mix-title">种族构成（占比 %，影响属性成长）</div>' +
    (rows || '<div class="hint" style="margin-bottom:6px">尚未配置种族，将不获得种族加成</div>') +
    addSel + '</div>';
}

// 势力坐落地区（兼容未指定时按地图位置就近推断）
function f_home(f, w) {
  if (f.capitalGeoId) return f.capitalGeoId;
  if (f.homeGeoId) return f.homeGeoId;
  const p = (w.mapPositions || {})[f.id];
  if (!p) return '';
  let best = '', bestD = Infinity;
  (w.geo || []).forEach(g => {
    const d = Math.pow((p.x - (g.x || 500)), 2) + Math.pow((p.y - (g.y || 310)), 2);
    if (d < bestD) { bestD = d; best = g.id; }
  });
  return best;
}

function renderFactions() {
  const w = getWorld();
  document.getElementById('factionEditor').innerHTML = w.factions.map(f => {
    const geoOpts = (w.geo || []).map(g => '<option value="' + esc(g.id) + '"' + (f_home(f, w) === g.id ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('');
    return '<div class="faction-edit-card" data-fid="' + esc(f.id) + '">' +
    '<div class="faction-edit-head">' +
    '<input type="text" data-field="name" value="' + esc(f.name) + '" placeholder="势力名称">' +
    '<div class="swatches">' + PALETTE.map(c =>
      '<button class="swatch' + (f.color === c ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '" title="选择颜色"></button>'
    ).join('') + '</div>' +
    '<button class="icon-btn" data-act="del" title="删除势力">×</button>' +
    '</div>' +
    '<input type="text" data-field="traits" class="trait-input" value="' + esc(f.traits) + '" placeholder="特质，如：好战, 智慧, 商业">' +
    '<input type="text" data-field="goal" class="goal-input" value="' + esc(f.goal || '') + '" placeholder="势力目标 / 动机，如：统一大陆、复兴魔法">' +
    '<div class="faction-policy-row"><label>方针策略<textarea data-field="policy" rows="2" placeholder="描述该势力的施政方针与发展策略，如：以仁德安抚领民，倚仗信仰维系王权，谨慎扩张。策略会影响推演走向。">' + esc(f.policy || '') + '</textarea></label></div>' +
    '<div class="faction-quant-row">' +
    '<span class="faction-quant-title">可量化数值（实际数量，可自由填写）</span>' +
    [['population', '人口（人）'], ['wealth', '财富（' + esc(baseCurrency(w.culture).symbol) + '）'], ['military', '军力（兵）']].map(a =>
      '<label>' + a[1] + '<input type="number" min="0" step="1" data-attr="' + a[0] + '" value="' + Math.round(f[a[0]]) + '"></label>'
    ).join('') +
    '<label>坐落地区<select data-field="homeGeoId"><option value="">未指定</option>' + geoOpts + '</select></label>' +
    '<label class="capital-lock"><input type="checkbox" data-field="capitalLocked"' + (f.capitalLocked !== false ? ' checked' : '') + '> 都城地点固定</label>' +
    '</div>' +
    '<div class="territory-picker"><span class="faction-quant-title">占领地区（版图）</span>' +
    '<div class="territory-chips">' + ((w.geo || []).length ? (w.geo || []).map(g => {
      const owned = g.ownerFactionId === f.id;
      return '<label class="territory-chip' + (owned ? ' owned' : '') + '" title="点击切换归属">' +
        '<input type="checkbox" data-territory="' + esc(g.id) + '"' + (owned ? ' checked' : '') + '>' +
        '<i class="faction-dot" style="background:' + esc(g.color) + '"></i>' + esc(g.name) + '</label>';
    }).join('') : '<span class="hint">尚无地区，请先在「世界设定」添加</span>') + '</div></div>' +
    '<div class="faction-qual-hint">人口 / 财富 / 军力以实际数量计；人口归零则国家覆灭、领地释放。科技 / 影响力 / 士气不设固定数值，由方针、种族与人物态度驱动。</div>' +
    '<div class="faction-ruler-row">' +
    '<label>势力之主<select data-field="rulerId"><option value="">（推演中自动推举）</option>' + w.characters.map(c =>
      '<option value="' + esc(c.id) + '"' + (f.rulerId === c.id ? ' selected' : '') + '>' + esc(c.name) + (c.status === 'dead' ? '（已故）' : '') + '</option>').join('') + '</select></label>' +
    '<label>所属体系<select data-field="systemId"><option value="">无</option>' + (w.systems || []).map(sy =>
      '<option value="' + esc(sy.id) + '"' + (f.systemId === sy.id ? ' selected' : '') + '>' + esc(sy.name) + '</option>').join('') + '</select></label>' +
    '</div>' +
    '<div class="faction-hierarchy-row">' +
    '<label>规模等级<select data-field="scale">' + Object.keys(FACTION_SCALES).map(k =>
      '<option value="' + k + '"' + (f.scale === k ? ' selected' : '') + '>' + FACTION_SCALES[k].name + '（人口' + (FACTION_SCALES[k].max === Infinity ? '150万以上' : FACTION_SCALES[k].max + '以下') + '）</option>').join('') + '</select></label>' +
    '<label>宗主势力<select data-field="parentId"><option value="">独立势力</option>' + w.factions.filter(x => x.id !== f.id).map(x =>
      '<option value="' + esc(x.id) + '"' + (f.parentId === x.id ? ' selected' : '') + '>' + esc(x.name) + '（' + FACTION_SCALES[x.scale || 'medium'].name + '）</option>').join('') + '</select></label>' +
    '</div>' +
    '<div class="faction-policy-row"><label>✦ 超凡描述<textarea data-field="supernatural" rows="2" placeholder="该势力掌握的超凡力量、来源、代价或秘法（可留空）">' + esc(f.supernatural || '') + '</textarea></label></div>' +
    raceMixHTML(w, f) +
    '</div>';
  }).join('');

  const fs = w.factions;
  let html = '<table class="relations"><thead><tr><th>势力</th>' +
    fs.map(f => '<th>' + esc(f.name) + '</th>').join('') + '</tr></thead><tbody>';
  fs.forEach(a => {
    html += '<tr><th>' + esc(a.name) + '</th>';
    fs.forEach(b => {
      if (a.id === b.id) { html += '<td>—</td>'; return; }
      const k = pairKey(a.id, b.id);
      const cur = w.relations[k] || 'neutral';
      html += '<td><select data-pair="' + esc(k) + '">' +
        ['ally', 'neutral', 'enemy'].map(v =>
          '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' +
          ({ ally: '同盟', neutral: '中立', enemy: '敌对' }[v]) + '</option>'
        ).join('') + '</select></td>';
    });
    html += '</tr>';
  });
  html += '</tbody></table>';
  document.getElementById('relationMatrix').innerHTML = html;
}

/* ---------------- 体系 / 修炼体系 ---------------- */
function renderSystems() {
  const w = getWorld();
  const editor = document.getElementById('systemEditor');
  if (!editor) return;
  // 预设按钮
  const presets = document.getElementById('systemPresets');
  if (presets) {
    presets.innerHTML = Object.keys(SYSTEM_PRESETS).map(k =>
      '<button class="preset-chip" data-preset="' + k + '" title="创建体系：' + esc(SYSTEM_PRESETS[k].name) + '">+ ' + esc(SYSTEM_PRESETS[k].name) + '</button>'
    ).join('');
  }
  const sysList = w.systems || [];
  editor.innerHTML = sysList.length ? sysList.map(sy =>
    '<div class="system-card" data-sid="' + esc(sy.id) + '">' +
    '<div class="system-card-head">' +
    '<input type="text" data-sfield="name" value="' + esc(sy.name) + '" placeholder="体系名称">' +
    '<button class="icon-btn" data-sact="del" title="删除体系">×</button>' +
    '</div>' +
    '<input type="text" class="system-desc" data-sfield="desc" value="' + esc(sy.desc) + '" placeholder="体系描述（世界观设定）">' +
    '<div class="system-meta-row">' +
    '<label>增幅倍数<input type="number" data-sfield="multiplier" min="0.2" max="5" step="0.1" value="' + Number(sy.multiplier || 1) + '" title="境界威力增幅，1 为基准"></label>' +
    '<label>注释<input type="text" data-sfield="note" value="' + esc(sy.note || '') + '" placeholder="如：克苏鲁魔法，旧日低语"></label>' +
    '</div>' +
    ((sy.semantic && sy.semantic.length) ? '<div class="system-meta-row">识别标签：' + sy.semantic.map(t => '<span class="system-sem-tag">' + esc(t) + '</span>').join('') + '</div>' : '') +
    '<div class="realm-title">境界阶梯（由低到高，逗号分隔）</div>' +
    '<textarea class="realm-input" data-sfield="realms" rows="2" placeholder="凡人,炼气,筑基,金丹,元婴">' + esc((sy.realms || []).join('，')) + '</textarea>' +
    '<div class="realm-preview">' + (sy.realms || []).map((r, i) =>
      '<span class="realm-chip"><b>' + i + '</b>' + esc(r) + '</span>').join('') + '</div>' +
    '<div class="realm-title">各境界好处（每行一条，与上面境界一一对应；如「金丹寿五百，可移山填海」）</div>' +
    '<textarea class="realm-benefits" data-sfield="realmBenefits" rows="3" placeholder="凡人寿百，体魄强健\n金丹寿五百，可移山填海">' + esc((sy.realmBenefits || []).join('\n')) + '</textarea>' +
    '</div>'
  ).join('') : '<div class="empty">暂无体系，可从上方预设创建，或点击「新建体系」自定义。</div>';
}

/* ---------------- 体系演化倾向编辑器 ---------------- */
function renderEvolutionEditor() {
  const el = document.getElementById('evolutionEditor');
  if (!el) return;
  const w = getWorld();
  const policy = (w.evolution && w.evolution.systemPolicy) || 'auto';
  const opts = [
    { v: 'auto', n: '依设定自动', d: '由世界类型、社会逻辑与设定文本自行判断（科技世界不兴超凡）' },
    { v: 'supernatural', n: '必生超凡', d: '无论设定如何，都会演化出修炼/魔法等超凡体系' },
    { v: 'mundane', n: '绝不超凡', d: '纯世俗世界，只可能演化科技等级体系' },
    { v: 'off', n: '关闭演化', d: '世界不会自发产生或更替体系' }
  ];
  el.innerHTML = opts.map(o =>
    '<label class="evo-option' + (policy === o.v ? ' active' : '') + '">' +
    '<input type="radio" name="evoPolicy" data-evo="' + o.v + '"' + (policy === o.v ? ' checked' : '') + '>' +
    '<span><b>' + o.n + '</b><br><span class="hint">' + o.d + '</span></span></label>'
  ).join('') +
    '<div class="hint" style="margin-top:8px">当前判定：' + (worldAllowsSupernatural(w) ? '容许超凡体系' : '不兴超凡（世俗/科技世界）') +
    ' · 已演化 ' + (w.systems || []).length + ' 个体系</div>';
}

/* ---------------- 机构沿革渲染 ---------------- */
function renderInstitutions() {
  const el = document.getElementById('institutionEditor');
  if (!el) return;
  const w = getWorld();
  if (!w.factions.length) {
    el.innerHTML = '<div class="empty">暂无势力。创建势力后，可在此查看政体与行政部门；推演中政体会随事件倾覆更替。</div>';
    return;
  }
  el.innerHTML = w.factions.map(f => {
    const regime = REGIMES[f.regime] || REGIMES.tribal;
    const active = (f.bureaus || []).filter(b => b.status === 'active');
    const abolished = (f.bureaus || []).filter(b => b.status === 'abolished');
    const bureauHTML = active.length ? active.map(b => {
      const def = BUREAUS[b.key];
      const head = bureauHead(w, f, b.key);
      return '<div class="bureau-card"><div class="bureau-head"><b>' + esc(def.name) + '</b>' +
        '<span class="hint">第' + (b.foundedTurn || 0) + '年设立</span>' +
        '<button class="icon-btn" data-fid="' + esc(f.id) + '" data-bureau="' + esc(b.key) + '" data-ia="abolish" title="裁撤部门">×</button></div>' +
        '<div class="bureau-desc">' + esc(def.desc) + '</div>' +
        '<div class="bureau-head-man">主事：' + (head ? '<b>' + esc(head.name) + '</b>（' + esc(PERSON_ROLES[head.role] ? PERSON_ROLES[head.role].name : head.role) + '，第' + (head.tenureStart || 0) + '年任）' : '<span class="hint">空缺 · 可在人物志指派</span>') + '</div>' +
        '</div>';
    }).join('') : '<span class="hint">暂无行政部门</span>';
    const histHTML = (f.regimeHistory || []).slice().reverse().slice(0, 8).map(h =>
      '<div class="regime-hist"><span>第' + h.turn + '年</span> ' + esc(h.from || '立国') + ' → <b>' + esc(h.to) + '</b>' +
      (h.cause ? '<span class="hint"> · 因：' + esc(h.cause) + '</span>' : '') +
      (h.abolished && h.abolished.length ? '<div class="hint">裁撤：' + h.abolished.map(esc).join('、') + '</div>' : '') +
      (h.added && h.added.length ? '<div class="hint">新设：' + h.added.map(esc).join('、') + '</div>' : '') +
      '</div>').join('');
    return '<div class="institution-card" data-fid="' + esc(f.id) + '">' +
      '<div class="institution-head"><i class="faction-dot" style="background:' + esc(f.color) + '"></i>' +
      '<b>' + esc(f.name) + '</b>' +
      '<select data-ia="regime" data-fid="' + esc(f.id) + '" title="切换政体">' +
      REGIME_KEYS.map(k => '<option value="' + k + '"' + (f.regime === k ? ' selected' : '') + '>' + REGIMES[k].name + '</option>').join('') +
      '</select>' +
      '<button class="btn btn-small" data-ia="addBureau" data-fid="' + esc(f.id) + '">+ 设部门</button></div>' +
      '<div class="institution-desc">' + esc(regime.desc) + '（第' + (f.regimeTurn || 0) + '年确立）</div>' +
      '<div class="bureau-grid">' + bureauHTML + '</div>' +
      (abolished.length ? '<div class="hint" style="margin-top:6px">已废止：' + abolished.map(b => esc(BUREAUS[b.key].name)).join('、') + '</div>' : '') +
      '<div class="regime-history"><div class="life-events-title">政体变迁</div>' + (histHTML || '<span class="hint">尚无变迁记录</span>') + '</div>' +
      '</div>';
  }).join('');
}

/* ---------------- v7：派系谱系渲染 ---------------- */
function renderCliques() {
  const el = document.getElementById('cliqueEditor');
  if (!el) return;
  const w = getWorld();
  if (!w.factions.length) {
    el.innerHTML = '<div class="empty">暂无势力。创建势力后，可在此编辑其内部派系与家族宗门。</div>';
    return;
  }
  const personOpts = f => {
    const people = (w.characters || []).filter(c => c.status === 'alive' && c.factionId === f.id);
    return '<option value="">未指定</option>' + people.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
  };
  el.innerHTML = w.factions.map(f => {
    const ideoOpts = sel => Object.keys(CLIQUE_IDEOLOGIES).map(k =>
      '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + CLIQUE_IDEOLOGIES[k].name + '</option>').join('');
    const cliquesHTML = (f.cliques || []).map(cq => {
      const ideo = CLIQUE_IDEOLOGIES[cq.ideology] || CLIQUE_IDEOLOGIES.conservative;
      const leaderSel = personOpts(f);
      return '<div class="clique-card' + (cq.status === 'suppressed' ? ' suppressed' : '') + '" data-cqid="' + esc(cq.id) + '">' +
        '<div class="clique-head">' +
        '<span class="clique-ideo-dot" style="background:' + esc(ideo.color) + '" title="' + esc(ideo.desc) + '"></span>' +
        '<input type="text" data-cqfield="name" value="' + esc(cq.name) + '" placeholder="派系名称">' +
        '<select data-cqfield="ideology" title="理念">' + ideoOpts(cq.ideology) + '</select>' +
        '<button class="icon-btn" data-cqact="del" title="删除派系">×</button>' +
        '</div>' +
        '<div class="clique-row">' +
        '<label>影响力 <span class="clique-val" data-for="influence">' + cq.influence + '</span><input type="range" min="0" max="100" data-cqfield="influence" value="' + cq.influence + '"></label>' +
        '<label>忠诚度 <span class="clique-val" data-for="loyalty">' + cq.loyalty + '</span><input type="range" min="0" max="100" data-cqfield="loyalty" value="' + cq.loyalty + '"></label>' +
        '<label>领袖<select data-cqfield="leaderId">' + leaderSel.replace('value="' + esc(cq.leaderId) + '"', 'value="' + esc(cq.leaderId) + '" selected') + '</select></label>' +
        '</div>' +
        '<div class="clique-ideo-desc">理念：' + esc(ideo.name) + ' — ' + esc(ideo.desc) + (cq.status === 'suppressed' ? ' · <b>已被镇压</b>' : '') + '</div>' +
        '</div>';
    }).join('') || '<div class="hint">暂无派系，点击下方「+ 派系」创建。</div>';
    const orgsHTML = (f.subOrgs || []).map(o => {
      const td = SUBORG_TYPES[o.type] || SUBORG_TYPES.family;
      const leaderSel = personOpts(f);
      return '<div class="suborg-card" data-orgid="' + esc(o.id) + '">' +
        '<div class="clique-head">' +
        '<span class="clique-ideo-dot" style="background:#e8b45c">' + td.icon + '</span>' +
        '<input type="text" data-orgfield="name" value="' + esc(o.name) + '" placeholder="组织名称">' +
        '<select data-orgfield="type">' + Object.keys(SUBORG_TYPES).map(k =>
          '<option value="' + k + '"' + (o.type === k ? ' selected' : '') + '>' + SUBORG_TYPES[k].icon + ' ' + SUBORG_TYPES[k].name + '</option>').join('') + '</select>' +
        '<button class="icon-btn" data-orgact="del" title="删除组织">×</button>' +
        '</div>' +
        '<div class="clique-row">' +
        '<label>影响力 <span class="clique-val" data-for="influence">' + o.influence + '</span><input type="range" min="0" max="100" data-orgfield="influence" value="' + o.influence + '"></label>' +
        '<label>领袖<select data-orgfield="leaderId">' + leaderSel.replace('value="' + esc(o.leaderId) + '"', 'value="' + esc(o.leaderId) + '" selected') + '</select></label>' +
        '</div>' +
        '<input type="text" data-orgfield="desc" value="' + esc(o.desc) + '" placeholder="组织描述（传承、势力范围、秘法…）">' +
        '</div>';
    }).join('') || '<div class="hint">暂无家族宗门，点击下方「+ 家族/宗门」创建。</div>';
    return '<div class="faction-clique-block" data-fid="' + esc(f.id) + '">' +
      '<div class="faction-clique-title"><i class="faction-dot" style="background:' + esc(f.color) + '"></i><b>' + esc(f.name) + '</b>' +
      '<span class="hint">' + (FACTION_SCALES[f.scale] || FACTION_SCALES.medium).name + ' · ' + (REGIMES[f.regime] || REGIMES.tribal).name + ' · ' + (f.cliques || []).length + ' 派系 / ' + (f.subOrgs || []).length + ' 组织</span></div>' +
      '<div class="clique-section-title">派系（理念不同 → 内部争斗）<button class="btn btn-ghost btn-small" data-cqadd="' + esc(f.id) + '">+ 派系</button></div>' +
      '<div class="clique-list">' + cliquesHTML + '</div>' +
      '<div class="clique-section-title">家族 / 宗门 / 商会（大势力内的次级组织）<button class="btn btn-ghost btn-small" data-orgadd="' + esc(f.id) + '">+ 家族/宗门</button></div>' +
      '<div class="suborg-list">' + orgsHTML + '</div>' +
      '</div>';
  }).join('');
}

/* ---------------- v7：伟力人物渲染 ---------------- */
function renderPowerhouses() {
  const el = document.getElementById('powerhouseGrid');
  if (!el) return;
  const w = getWorld();
  const list = (w.characters || []).filter(c => c.status === 'alive' && c.systemId && realmPower(w, c) >= 0.4)
    .sort((a, b) => personMight(w, b) - personMight(w, a));
  if (!list.length) {
    el.innerHTML = '<div class="empty">当前没有高境界伟力人物。当某人修至体系高位，其伟力将影响战局、政体与世界格局。</div>';
    return;
  }
  el.innerHTML = list.slice(0, 12).map(c => {
    const f = getFaction(w, c.factionId);
    const might = personMight(w, c);
    const tier = might >= 0.9 ? '绝顶' : might >= 0.72 ? '顶尖' : '强者';
    return '<div class="powerhouse-card">' +
      '<div class="powerhouse-name">' + esc(c.name) + (c.isRuler ? ' ★' : '') + '</div>' +
      '<div class="powerhouse-line">' + esc(realmName(w, c) || '修行者') + ' · <span class="powerhouse-tier">' + tier + '</span></div>' +
      '<div class="powerhouse-line">' + esc(f ? f.name : '无主') + ' · ' + esc(PERSON_ROLES[c.role] ? PERSON_ROLES[c.role].name : '修行者') + '</div>' +
      '<div class="powerhouse-bar"><span style="width:' + Math.round(might * 100) + '%"></span></div>' +
      '<div class="powerhouse-might">伟力 ' + Math.round(might * 100) + '</div>' +
      '</div>';
  }).join('');
}

/* ---------------- 因果链渲染 ---------------- */
function renderCausality() {
  const el = document.getElementById('causalityList');
  if (!el) return;
  const w = getWorld();
  const filterEl = document.getElementById('causalityFilter');
  const filter = filterEl ? filterEl.value : 'all';
  let items = (w.causality || []).slice();
  if (filter !== 'all') items = items.filter(c => c.type === filter);
  items.sort((a, b) => b.turn - a.turn); // 最近的在前
  if (!items.length) {
    el.innerHTML = '<div class="empty">尚无因果记录。推演中的政变、机构调整、人事任免、种族与体系诞生等都会在此留下前因后果。</div>';
    return;
  }
  el.innerHTML = items.map(c => {
    const label = CAUSE_TYPES[c.type] || '其他';
    const linked = [];
    (c.factionIds || []).forEach(fid => { const f = getFaction(w, fid); if (f) linked.push('<i class="faction-dot" style="background:' + esc(f.color) + '"></i>' + esc(f.name)); });
    (c.characterIds || []).forEach(pid => { const p = (w.characters || []).find(x => x.id === pid); if (p) linked.push('<i class="faction-dot" style="background:#b98ce0"></i>' + esc(p.name)); });
    return '<div class="causality-item" data-cid="' + esc(c.id) + '">' +
      '<div class="cau-year">第 ' + c.turn + ' 年</div>' +
      '<div class="cau-body">' +
      '<span class="cau-type">' + esc(label) + '</span>' +
      '<div class="cau-row"><span class="cau-label cause">前因</span><span class="cau-text">' + esc(c.cause || '—') + '</span></div>' +
      '<div class="cau-arrow">↓</div>' +
      '<div class="cau-row"><span class="cau-label effect">后果</span><span class="cau-text">' + esc(c.effect || '—') + '</span></div>' +
      (linked.length ? '<div class="cau-linked">' + linked.join(' · ') + '</div>' : '') +
      '</div></div>';
  }).join('');
}

function renderRaces() {
  const w = getWorld();
  const editor = document.getElementById('raceEditor');
  if (!editor) return;
  editor.innerHTML = w.races.map(r =>
    '<div class="race-card" data-rid="' + esc(r.id) + '">' +
    '<div class="race-card-head">' +
    '<input type="color" class="race-color-input" data-field="color" value="' + esc(r.color) + '" title="种族颜色">' +
    '<input type="text" data-field="name" value="' + esc(r.name) + '" placeholder="种族名称">' +
    '<input type="text" data-field="traits" value="' + esc(r.traits) + '" placeholder="种族特质" style="max-width:140px">' +
    '<button class="icon-btn" data-act="del" title="删除种族">×</button>' +
    '</div>' +
    '<input type="text" class="race-card-desc" data-field="desc" value="' + esc(r.desc) + '" placeholder="种族描述（整体特征、文化）">' +
    '<input type="text" class="race-card-popdesc" data-field="popDesc" value="' + esc(r.popDesc || '') + '" placeholder="人口特征描述（特指人口：繁衍、寿命、人口分布…）">' +
    '<div class="race-bonus-grid">' + ATTRS.map(a =>
      '<label>' + a.name + '<input type="number" step="0.1" min="-3" max="3" data-bonus="' + a.key + '" value="' + (r.bonuses[a.key] || 0) + '" title="成长加成系数，-3~3"></label>'
    ).join('') + '</div>' +
    '</div>'
  ).join('') || '<div class="empty">暂无种族，点击右上角新建。</div>';

  // 自定义特质
  const traitEditor = document.getElementById('traitEditor');
  if (traitEditor) {
    const customKeys = Object.keys(w.traitDefs);
    traitEditor.innerHTML = customKeys.length ? customKeys.map(t =>
      '<span class="trait-chip" data-trait="' + esc(t) + '">' + esc(t) +
      '<button class="icon-btn" data-act="del" title="删除特质">×</button></span>'
    ).join('') : '<span class="hint">暂无自定义特质，可在下方添加。</span>';
  }

  // 自定义事件
  const eventEditor = document.getElementById('eventEditor');
  if (eventEditor) {
    eventEditor.innerHTML = (w.customEvents || []).length ? w.customEvents.map(ev =>
      '<div class="event-card" data-eid="' + esc(ev.id) + '">' +
      '<div class="event-card-head">' +
      '<input type="text" data-field="name" value="' + esc(ev.name) + '" placeholder="事件名称">' +
      '<select data-field="target"><option value="one"' + (ev.target === 'one' ? ' selected' : '') + '>单个势力</option><option value="all"' + (ev.target === 'all' ? ' selected' : '') + '>所有势力</option></select>' +
      '<label class="hint">概率 <input type="number" min="0" max="100" data-field="probability" value="' + ev.probability + '" style="width:60px">%</label>' +
      '<button class="icon-btn" data-act="del" title="删除事件">×</button>' +
      '</div>' +
      '<div class="event-card-row">' + ATTRS.map(a =>
        '<label>' + a.name + '<input type="number" min="-30" max="30" data-effect="' + a.key + '" value="' + (ev.effects[a.key] || 0) + '"></label>'
      ).join('') + '</div>' +
      '<input type="text" class="event-card-text" data-field="text" value="' + esc(ev.text) + '" placeholder="事件描述，如：某势力发现远古宝藏">' +
      '</div>'
    ).join('') : '<div class="empty">暂无自定义事件，点击右上角添加。</div>';
  }
}

/* ---------------- 人物志 ---------------- */
function renderCharacters() {
  const w = getWorld();
  const editor = document.getElementById('characterEditor');
  if (!editor) return;
  const chars = w.characters || [];
  const factionOpts = f => '<option value="' + esc(f.id) + '"' + (f.id === fId ? ' selected' : '') + '>' + esc(f.name) + '</option>';
  let fId;
  const raceOpts = r => '<option value="' + esc(r.id) + '"' + (r.id === rId ? ' selected' : '') + '>' + esc(r.name) + '</option>';
  let rId;
  const originOpts = o => '<option value="' + esc(o) + '"' + (o === oId ? ' selected' : '') + '>' + esc(o) + '</option>';
  let oId;
  const cardHTML = c => {
    fId = c.factionId; rId = c.raceId; oId = c.origin || '平民';
    const fac = getFaction(w, c.factionId);
    const overview = attitudeOverview(w, c);
    const attHTML = overview.length ? overview.map(o =>
      '<span class="att-chip ' + o.att.level + '" title="' + esc(o.att.reasons.join('、') || '无特别参考') + '">' +
      '<i class="faction-dot" style="background:' + esc(o.faction.color) + '"></i>' +
      esc(o.faction.name) + ' · ' + ATTITUDES[o.att.level].label + '</span>'
    ).join('') : '<span class="hint">暂无势力，无法评估态度</span>';
    return '<div class="character-card' + (c.status === 'dead' ? ' dead' : '') + '" data-cid="' + esc(c.id) + '">' +
      '<div class="character-head">' +
      '<div class="char-avatar" style="background:' + esc((fac || {}).color || '#8fa3b8') + '">' + esc(c.name.slice(0, 1)) + '</div>' +
      '<div class="char-identity">' +
      '<input type="text" data-field="name" value="' + esc(c.name) + '" placeholder="人物姓名" class="char-name">' +
      '<input type="text" data-field="title" value="' + esc(c.title) + '" placeholder="称号（如：晨曦之王）" class="char-title">' +
      '</div>' +
      '<button class="icon-btn" data-act="del" title="删除人物">×</button>' +
      '</div>' +
      '<div class="char-detail-row">' +
      '<label>来历<select data-field="origin">' + PERSON_ORIGINS.map(originOpts).join('') + '</select></label>' +
      '<label>身份<select data-field="role">' + Object.keys(PERSON_ROLES).map(rk =>
        '<option value="' + rk + '"' + ((c.role || 'custom') === rk ? ' selected' : '') + '>' + PERSON_ROLES[rk].name + '</option>').join('') + '</select></label>' +
      '<label>所属势力<select data-field="factionId"><option value="">无归属</option>' + w.factions.map(factionOpts).join('') + '</select></label>' +
      '<label>种族<select data-field="raceId"><option value="">未指定</option>' + w.races.map(raceOpts).join('') + '</select></label>' +
      '<label>年纪<input type="number" min="0" max="999" data-field="age" value="' + (Number(c.age) || 0) + '"></label>' +
      '<label>状态<select data-field="status"><option value="alive"' + (c.status === 'alive' ? ' selected' : '') + '>在世</option><option value="dead"' + (c.status === 'dead' ? ' selected' : '') + '>已故</option></select></label>' +
      '</div>' +
      '<div class="char-cultivation-row">' +
      '<label>体系<select data-field="systemId"><option value="">无</option>' + (w.systems || []).map(sy =>
        '<option value="' + esc(sy.id) + '"' + (c.systemId === sy.id ? ' selected' : '') + '>' + esc(sy.name) + '</option>').join('') + '</select></label>' +
      '<label>境界<select data-field="realm">' + ((() => {
        const sy = getSystem(w, c.systemId); const realms = sy ? sy.realms : ['无境界'];
        return realms.map((r, i) => '<option value="' + i + '"' + ((Number(c.realm) || 0) === i ? ' selected' : '') + '>' + esc(r) + '</option>').join('');
      })()) + '</select></label>' +
      (c.isRuler ? '<span class="ruler-badge" title="势力之主">★ 势力之主</span>' : '') +
      '</div>' +
      ((() => {
        const sy = getSystem(w, c.systemId); if (!sy) return '';
        const idx = clamp(Number(c.realm) || 0, 0, (sy.realms || []).length - 1);
        const benefit = (sy.realmBenefits || [])[idx];
        return benefit ? '<div class="realm-benefit-now">✦ ' + esc((sy.realms || [])[idx] || '当前境界') + '之益：' + esc(benefit) + '</div>' : '';
      })()) +
      '<div class="char-summary-box"><div class="char-summary-title">人物简介 <button class="btn btn-ghost btn-small" data-cact="rebuildSummary" data-cid="' + esc(c.id) + '" title="依据身份与经历重新生成简介">↻ 重写</button></div>' +
      '<div class="char-summary-text">' + esc(c.summary || buildPersonSummary(w, c)) + '</div></div>' +
      '<div class="char-life-events"><div class="life-events-title">生平事迹（前因 → 经历 → 影响）</div>' +
      ((c.events && c.events.length) ? c.events.map(ev =>
        '<div class="life-event"><span>第 ' + ev.turn + ' 年</span> ' + esc(ev.text) +
        (ev.cause ? '<div class="ev-cause">因：' + esc(ev.cause) + '</div>' : '') +
        (ev.impact ? '<div class="ev-impact">果：' + esc(ev.impact) + '</div>' : '') + '</div>').join('')
        : '<div class="hint">暂无事迹，推演中的重大经历会自动记录于此。</div>') + '</div>' +
      '<div class="char-attitude-box"><div class="char-attitude-title">各势力对该人物的态度（参考来历/势力/种族/称号/年纪）</div>' +
      '<div class="char-attitude-list">' + attHTML + '</div></div>' +
      '<textarea data-field="bio" rows="2" class="char-bio" placeholder="生平事迹 / 人物小传（不限字数）">' + esc(c.bio) + '</textarea>' +
      '</div>';
  };
  // v14：在世 / 去世分组折叠
  const alive = chars.filter(c => c.status !== 'dead');
  const dead = chars.filter(c => c.status === 'dead');
  if (!chars.length) {
    editor.innerHTML = '<div class="empty">暂无人物，点击「添加人物」创建，或在「文档导入」中自动识别。</div>';
    return;
  }
  const grp = (key, label, list, open) => {
    // 折叠组不渲染卡片内容（延迟到展开时再渲染）
    const shown = open ? list.slice(0, _charLimit) : [];
    const more = list.length > shown.length
      ? '<button class="char-more" data-char-more="' + key + '">显示更多（还有 ' + (list.length - shown.length) + ' 人）</button>' : '';
    return '<div class="char-group" data-group="' + key + '">' +
      '<button class="char-group-head" data-group-toggle="' + key + '"><span class="char-group-caret">' + (open ? '▾' : '▸') + '</span>' +
      label + ' <span class="char-group-count">' + list.length + '</span></button>' +
      '<div class="char-group-body"' + (open ? '' : ' hidden') + '>' +
      (shown.length ? shown.map(cardHTML).join('') : (open ? '<div class="empty">此分类暂无人物。</div>' : '')) + more + '</div></div>';
  };
  editor.innerHTML = grp('alive', '在世', alive, _charGroupOpen.alive !== false) +
    grp('dead', '去世', dead, _charGroupOpen.dead === true);
}

/* ---------------- 编年史 ---------------- */
// v12：典籍馆渲染
function renderBooks() {
  const w = getWorld();
  const list = document.getElementById('bookList');
  if (!list) return;
  const filterEl = document.getElementById('bookFilter');
  const filter = filterEl ? filterEl.value : 'all';
  let books = (w.books || []).slice();
  if (filter !== 'all') books = books.filter(b => b.type === filter);
  books.sort((a, b) => b.year - a.year);
  if (!books.length) {
    list.innerHTML = '<div class="empty">暂无典籍。点击「撰写典籍」为人物作传、记录史记或总结经验；推演中学者也会自行著书。</div>';
    return;
  }
  const pname = id => { const p = (w.characters || []).find(c => c.id === id); return p ? p.name : '佚名'; };
  list.innerHTML = books.map(b => {
    const author = pname(b.authorId);
    const subject = b.subjectId ? pname(b.subjectId) : '';
    const readers = (b.readers || []).map(r => pname(r.characterId) + (r.gain ? '(+' + r.gain + ')' : '')).join('、');
    const learned = (w.characters || []).filter(c => c.status !== 'dead' && !(b.readers || []).some(r => r.characterId === c.id));
    const opts = '<option value="">— 选择研读者 —</option>' + learned.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
    return '<div class="book-card book-type-' + b.type + '" data-bid="' + esc(b.id) + '">' +
      '<div class="book-top"><div class="book-icon">' + esc(BOOK_TYPES[b.type].icon) + '</div>' +
      '<div class="book-head-txt"><div class="book-title">' + esc(b.title) + '</div>' +
      '<div class="book-meta">' + BOOK_TYPES[b.type].name + ' · 第' + b.year + '年 · ' + esc(author) + ' 撰' + (subject ? ' · 记' + esc(subject) : '') + '</div></div></div>' +
      '<div class="book-content">' + esc(b.content) + '</div>' +
      '<div class="book-knowledge">' + (b.knowledge || []).map(k => '<span>' + esc(k) + '</span>').join('') + '</div>' +
      '<div class="book-readers">质量 ' + b.quality + ' · 读者：' + (readers ? esc(readers) : '尚无') + '</div>' +
      '<div class="book-controls"><select data-reader>' + opts + '</select>' +
      '<button class="btn btn-small" data-act="read">研读</button>' +
      '<button class="icon-btn" data-act="delbook" title="删除典籍">×</button></div>' +
      '</div>';
  }).join('');
}
function renderChronicle() {
  const w = getWorld();
  const list = document.getElementById('chronicleList');
  if (!list) return;
  const filterEl = document.getElementById('chronicleFilter');
  const filter = filterEl ? filterEl.value : 'all';
  let items = (w.chronicle || []).slice();
  if (filter !== 'all') items = items.filter(c => c.category === filter);
  // 年份升序，同年自动排在前面
  items.sort((a, b) => a.year - b.year);
  if (!items.length) {
    list.innerHTML = '<div class="empty">暂无历史事件。推演中的重大事件会自动记录，也可手动添加。</div>';
    return;
  }
  list.innerHTML = items.map(c => {
    const color = CAT_COLORS[c.category] || CAT_COLORS.other;
    const linked = [];
    (c.factionIds || []).forEach(fid => { const f = getFaction(w, fid); if (f) linked.push('<i class="faction-dot" style="background:' + esc(f.color) + '"></i>' + esc(f.name)); });
    (c.characterIds || []).forEach(pid => { const p = (w.characters || []).find(x => x.id === pid); if (p) linked.push('<i class="faction-dot" style="background:#b98ce0"></i>' + esc(p.name)); });
    return '<div class="chronicle-item" data-eid="' + esc(c.id) + '">' +
      '<div class="chronicle-year">第 ' + c.year + ' 年</div>' +
      '<div class="chronicle-node" style="border-color:' + color + ';background:' + color + '"></div>' +
      '<div class="chronicle-body">' +
      '<div class="chronicle-line">' +
      '<span class="chronicle-cat" style="color:' + color + ';border-color:' + color + '">' + esc(CHRONICLE_CATS[c.category] || '其他') + '</span>' +
      '<input type="text" class="chronicle-title" data-field="title" value="' + esc(c.title) + '" placeholder="事件标题">' +
      (c.auto ? '<span class="chronicle-auto" title="推演自动生成">自动</span>' : '') +
      '<button class="icon-btn" data-act="del" title="删除事件">×</button>' +
      '</div>' +
      '<textarea data-field="desc" rows="1" class="chronicle-desc" placeholder="事件描述">' + esc(c.desc) + '</textarea>' +
      (linked.length ? '<div class="chronicle-linked">' + linked.join(' · ') + '</div>' : '') +
      '</div></div>';
  }).join('');
}

function renderHistory() {
  renderChart();
  const logs = getWorld().logs.slice().reverse();
  document.getElementById('fullLog').innerHTML = logs.length
    ? logs.map(logLineHTML).join('')
    : '<div class="empty">尚无推演日志。</div>';
}

function renderChart() {
  const w = getWorld();
  const metric = document.getElementById('metricSelect').value;
  const box = document.getElementById('chart');
  const legend = document.getElementById('chartLegend');
  const hist = w.history;
  if (!hist.length) {
    box.innerHTML = '<div class="empty">尚无推演记录，先在推演台推进几年。</div>';
    legend.innerHTML = '';
    return;
  }
  const W = 800, H = 300, ml = 46, mr = 14, mt = 12, mb = 26;
  const pw = W - ml - mr, ph = H - mt - mb;
  const n = hist.length;
  const xOf = i => (n === 1 ? ml + pw / 2 : ml + (i / (n - 1)) * pw);
  const isQuant = QUANT_KEYS.indexOf(metric) >= 0;
  // 动态上限：取所有势力在该指标上的历史最大值
  let yMax = 0;
  hist.forEach(h => w.factions.forEach(f => {
    const val = h.values && h.values[f.id] ? h.values[f.id][metric] : 0;
    if ((Number(val) || 0) > yMax) yMax = Number(val);
  }));
  if (!isQuant) yMax = 100;
  if (yMax <= 0) yMax = 100;
  const yOf = v => mt + ph - (clamp(v / yMax, 0, 1)) * ph;

  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
  for (let t = 0; t <= 4; t++) {
    const v = (yMax / 4) * t, y = yOf(v);
    svg += '<line x1="' + ml + '" y1="' + y + '" x2="' + (W - mr) + '" y2="' + y + '" stroke="#273243" stroke-width="1"/>' +
      '<text x="' + (ml - 6) + '" y="' + (y + 4) + '" fill="#8b9bb0" font-size="10" text-anchor="end">' + (isQuant ? fmtNum(v) : Math.round(v)) + '</text>';
  }
  svg += '<text x="' + ml + '" y="' + (H - 6) + '" fill="#8b9bb0" font-size="10">第' + hist[0].turn + '年</text>' +
    '<text x="' + (W - mr) + '" y="' + (H - 6) + '" fill="#8b9bb0" font-size="10" text-anchor="end">第' + hist[n - 1].turn + '年</text>';

  w.factions.forEach(f => {
    const pts = hist.map((h, i) => {
      const val = h.values && h.values[f.id] ? h.values[f.id][metric] : 0;
      return xOf(i).toFixed(1) + ',' + yOf(val).toFixed(1);
    });
    svg += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + esc(f.color) + '" stroke-width="2" stroke-linejoin="round"/>';
  });
  svg += '</svg>';
  box.innerHTML = svg;
  legend.innerHTML = w.factions.map(f =>
    '<span class="legend-item"><i class="legend-dot" style="background:' + esc(f.color) + '"></i>' + esc(f.name) + '</span>'
  ).join('');
}

/* ---------------- 推演引擎 ---------------- */
// 计算某势力的种族综合加成（按人口占比加权平均）
function raceBonuses(w, f) {
  const mix = f.raceMix || {};
  const acc = {};
  ATTRS.forEach(a => { acc[a.key] = 0; });
  let total = 0;
  Object.keys(mix).forEach(rid => {
    const p = Number(mix[rid]) || 0;
    if (p <= 0) return;
    const race = (w.races || []).find(r => r.id === rid);
    if (!race) return;
    total += p;
    // 显式数值加成 + v13 语义加成（从名称/描述/特质文字解析）
    const sem = semanticOf((race.name || '') + ' ' + (race.desc || '') + ' ' + (race.traits || '') + ' ' + (race.popDesc || ''));
    ATTRS.forEach(a => { acc[a.key] += ((Number(race.bonuses[a.key]) || 0) + sem.bonuses[a.key]) * p; });
  });
  if (total > 0) ATTRS.forEach(a => { acc[a.key] = acc[a.key] / total; });
  return acc;
}
// v13：某势力是否含"诡异/克苏鲁"语义种族（用于触发专属事件）
function factionSemanticTags(w, f) {
  const tags = {};
  Object.keys(f.raceMix || {}).forEach(rid => {
    if ((Number(f.raceMix[rid]) || 0) <= 0) return;
    const race = (w.races || []).find(r => r.id === rid);
    if (!race) return;
    semanticOf((race.name || '') + ' ' + (race.desc || '') + ' ' + (race.traits || '') + ' ' + (race.popDesc || '')).tags.forEach(t => { tags[t] = true; });
  });
  return Object.keys(tags);
}

// 势力的主导种族（占比最高）
function dominantRace(w, f) {
  const mix = f.raceMix || {};
  let best = null, bestP = -1;
  Object.keys(mix).forEach(rid => {
    if ((Number(mix[rid]) || 0) > bestP) { bestP = Number(mix[rid]) || 0; best = rid; }
  });
  if (!best) return null;
  return (w.races || []).find(r => r.id === best) || null;
}

// 计算特质加成（预设 + 世界自定义），返回每年属性变化量
function traitBonuses(w, f) {
  const acc = {};
  ATTRS.forEach(a => { acc[a.key] = 0; });
  const tags = String(f.traits || '').split(/[,，、\s]+/).filter(Boolean);
  tags.forEach(tag => {
    const def = (w.traitDefs && w.traitDefs[tag]) || TRAIT_PRESETS[tag];
    if (!def) return;
    ATTRS.forEach(a => { acc[a.key] += Number(def[a.key]) || 0; });
  });
  return acc;
}

// 计算某势力对某人物的态度（定性，作为推演参考）
// 依据：所属势力、敌我关系、种族、来历、称号、年纪，以及世界的格局/运行逻辑
function attitudeOf(w, c, f) {
  let score = 0;
  const reasons = [];
  // 所属势力与敌我关系
  if (c.factionId && c.factionId === f.id) {
    score += 2; reasons.push('同阵营');
  } else if (c.factionId) {
    const rel = w.relations[pairKey(c.factionId, f.id)];
    if (rel === 'enemy') { score -= 2; reasons.push('敌对势力'); }
    else if (rel === 'ally') { score += 0.5; reasons.push('盟友势力'); }
    else { score -= 0.2; reasons.push('中立势力'); }
  }
  // 种族匹配：势力主导种族
  const dom = dominantRace(w, f);
  if (c.raceId) {
    const race = (w.races || []).find(r => r.id === c.raceId);
    if (dom && c.raceId === dom.id) { score += 0.8; reasons.push('同族'); }
    else if (race) {
      const share = Number((f.raceMix || {})[c.raceId]) || 0;
      if (share > 30) { score += 0.4; reasons.push('族裔交融'); }
    }
  }
  // 来历
  const origin = c.origin || '';
  if (/王族|贵族/.test(origin)) { score += 0.5; reasons.push('出身高贵'); }
  if (/神谕|遗迹/.test(origin)) { score += 0.3; reasons.push('神秘来历'); }
  if (/异乡|流浪|奴隶/.test(origin)) { score -= 0.5; reasons.push('外来者'); }
  // 称号
  const title = c.title || '';
  if (/王|皇|帝|神|圣|主|统帅|领袖/.test(title)) { score += 0.5; reasons.push('威名'); }
  if (/异端|叛|逆|流亡/.test(title)) { score -= 0.6; reasons.push('恶名'); }
  // 社会运行逻辑参考
  const logic = w.culture && w.culture.logic;
  if (logic === 'lineage' && /王族|贵族/.test(origin)) { score += 0.6; reasons.push('血统世袭社会敬重出身'); }
  if (logic === 'faith' && /神谕/.test(origin)) { score += 0.6; reasons.push('信仰社会敬重神谕者'); }
  if (logic === 'tech' && /学者/.test(origin)) { score += 0.6; reasons.push('技术社会敬重学者'); }
  if (logic === 'power' && /军人|统帅/.test(origin + title)) { score += 0.4; reasons.push('力量社会敬重武力'); }
  // 格局参考：群雄割据更戒备外来者
  if (w.culture && w.culture.structure === 'fragmented' && /异乡|流浪/.test(origin)) score -= 0.3;
  // 年纪：年长受敬重（部分逻辑）
  if ((Number(c.age) || 0) >= 60 && (logic === 'lineage' || logic === 'faith')) { score += 0.3; reasons.push('年高德劭'); }
  let level = 'neutral';
  if (score >= 1.5) level = 'friendly';
  else if (score <= -1.5) level = 'hostile';
  else if (score <= -0.5) level = 'wary';
  return { level: level, score: Math.round(score * 10) / 10, reasons: reasons };
}

// 势力对人物的态度总览（用于人物志展示各势力态度）
function attitudeOverview(w, c) {
  return w.factions.map(f => ({ faction: f, att: attitudeOf(w, c, f) }));
}

// 计算人物加成：由势力对在世人物的态度决定，态度越友善加成越高
// 人物不再有量化数值，身份侧重决定加成方向，态度决定加成强度
function personBonuses(w, f) {
  const acc = {};
  ATTRS.forEach(a => { acc[a.key] = 0; });
  (w.characters || []).forEach(c => {
    if (c.status !== 'alive') return;
    const att = attitudeOf(w, c, f);
    if (att.score <= 0) return; // 负面态度的人物不提供加成（甚至可能造成拖累，此处从简）
    const role = PERSON_ROLES[c.role] || PERSON_ROLES.custom;
    let weight = 0.28 * att.score;
    if (c.factionId === f.id) weight *= 1.5;
    // 境界：与该势力同体系的人物境界越高，加成越强
    if (c.systemId && c.systemId === f.systemId) weight *= (1 + realmPower(w, c) * 1.4);
    // 势力之主：对所属势力有显著领导力加成
    if (c.isRuler && c.factionId === f.id) weight *= 1.8;
    ATTRS.forEach(a => {
      const roleW = Number((role.bonus && role.bonus[a.key]) || 0);
      if (roleW <= 0) return;
      acc[a.key] += roleW * weight;
    });
  });
  ATTRS.forEach(a => { acc[a.key] = clamp(acc[a.key], -4, 4); });
  return acc;
}

// 方针策略对推演的影响：解析方针文本关键词，转化为内部属性成长修正
function policyModifiers(w, f) {
  const acc = {};
  ATTRS.forEach(a => { acc[a.key] = 0; });
  const policy = String(f.policy || '');
  if (!policy) return acc;
  POLICY_KEYWORDS.forEach(k => {
    if (k.re.test(policy)) {
      acc[k.attr] += k.amount;
      if (k.extra) Object.keys(k.extra).forEach(a => { acc[a] += k.extra[a]; });
    }
  });
  ATTRS.forEach(a => { acc[a] = clamp(acc[a], -3, 3); });
  return acc;
}

/* v15：统一设定引擎——用户录入的所有设定文本（世界观简介/自由设定条目/超凡描述/氛围与逻辑备注）
   都会被解析成推演修正，解决"设定加了却不生效"。
   每条指令 = 关键词正则 + 作用维度 + 强度。 */
const SETTING_DIRECTIVES = [
  { re: /魔法税|施法者.*税|什一税/, aspect: 'tech', amount: -0.3 },
  { re: /魔法.*(兴盛|发达|盛行|复苏)|奥术.*(繁荣|昌盛)/, aspect: 'tech', amount: 0.4 },
  { re: /科技.*(发达|领先|先进)|学术.*(繁荣|兴盛)/, aspect: 'tech', amount: 0.35 },
  { re: /巫术|梦魇|诅咒|邪神|旧日|不可名状|克苏鲁/, aspect: 'conflict', amount: 0.3 },
  { re: /诡异|诡谲|异常现象|神秘组织/, aspect: 'conflict', amount: 0.2 },
  { re: /丰饶|富庶|物产丰富|资源充沛|鱼米之乡/, aspect: 'resources', amount: 0.35 },
  { re: /贫瘠|荒芜|资源枯竭|干旱|饥荒/, aspect: 'resources', amount: -0.35 },
  { re: /人口稠密|人丁兴旺|多子多福|繁衍迅速/, aspect: 'population', amount: 0.3 },
  { re: /秩序井然|法治|太平|安定/, aspect: 'stability', amount: 0.3 },
  { re: /战乱|动荡|割据|群雄并起/, aspect: 'conflict', amount: 0.35 },
  { re: /长寿|延寿|寿元|长生/, aspect: 'population', amount: 0.15 },
  { re: /贸易繁荣|商业发达|商路畅通/, aspect: 'resources', amount: 0.25 }
];
// 汇总用户所有设定文本
function collectSettingText(w) {
  const c = w.culture || {};
  return [
    w.description, w.genre,
    c.logicNote, c.atmosphereNote, c.description, c.supernatural,
    (c.notes || []).map(n => (n.key || '') + '：' + (n.value || '')).join(' '),
    (w.rules || []).map(r => (r.name || '') + '：' + (r.desc || '')).join(' ')
  ].filter(Boolean).join(' \n ');
}
// 解析设定文本 → 推演修正（无论用户何时添加，推演都会读取）
function settingMods(w) {
  const text = collectSettingText(w);
  const mods = { resources: 0, stability: 0, tech: 0, conflict: 0, population: 0 };
  if (!text) return mods;
  SETTING_DIRECTIVES.forEach(d => {
    if (d.re.test(text)) mods[d.aspect] += d.amount;
  });
  return mods;
}
function computeMods(w) {
  const mods = { resources: 0, stability: 0, tech: 0, conflict: 0, population: 0 };
  const counts = { resources: 0, stability: 0, tech: 0, conflict: 0, population: 0 };
  // v15：先叠加用户设定文本产生的修正（默认权重 1）
  const sm = settingMods(w);
  Object.keys(sm).forEach(k => { if (sm[k]) { mods[k] += sm[k]; counts[k]++; } });
  w.rules.forEach(r => {
    // v14：自定义规则自动识别——除固定 aspect 外，从名称/描述语义推导影响
    const sem = semanticOf((r.name || '') + ' ' + (r.desc || ''));
    const strength = ((Number(r.value) || 50) - 50) / 50; // -1~1
    if (sem.tags.indexOf('wise') >= 0 || sem.tags.indexOf('arcane') >= 0) { mods.tech += sem.bonuses.tech * strength; counts.tech++; }
    if (sem.tags.indexOf('warlike') >= 0) { mods.conflict += Math.abs(sem.bonuses.military) * strength; counts.conflict++; }
    if (sem.tags.indexOf('commerce') >= 0) { mods.resources += sem.bonuses.wealth * strength; counts.resources++; }
    if (sem.tags.indexOf('fertile') >= 0) { mods.population += sem.bonuses.population * strength; counts.population++; }
    if (sem.tags.indexOf('madness') >= 0 || sem.tags.indexOf('eldritch') >= 0) { mods.conflict += 0.2 * strength; counts.conflict++; }
    if (r.aspect in mods) { mods[r.aspect] += strength; counts[r.aspect]++; }
  });
  Object.keys(mods).forEach(k => { if (counts[k]) mods[k] /= counts[k]; });
  return mods;
}

function pushLog(w, type, text) {
  w.logs.push({ id: uid('l'), turn: w.turn, type: type, text: text });
  if (w.logs.length > 600) w.logs.shift();
}

// v7：当前步进的时间占比（年=1、月=1/12、天=1/360），用于按比例缩放渐变量
let simScale = 1;
function applyDelta(f, attr, amount) {
  const amt = (Number(amount) || 0) * simScale;
  if (attr === 'military') {
    // v14：军力=士兵人数，禁用复利。amount 解释为"相对目标兵役规模的百分比增减"，
    // 目标兵役规模随人口线性增长，因此军力与人口同步、不会指数膨胀。
    const pop = Math.max(0, Number(f.population) || 0);
    const target = pop * MILITARY_RATIO.normal; // 常态兵役目标（约 6% 人口）
    const cur = Math.max(0, Number(f.military) || 0);
    // 向常态目标均值回归：amt 决定偏离方向，但越接近目标增长越慢，避免持续攀升
    const gap = target - cur;
    let next = cur + gap * 0.15 + target * (amt / 100) * 0.35;
    if (cur < target * 0.3) next += target * 0.04; // 军力过低时补充兵源
    f.military = Math.max(0, Math.round(next));
    clampMilitary(f);
  } else if (QUANT_KEYS.indexOf(attr) >= 0) {
    // 可量化属性：amount 解释为相对当前值的百分比变化（如 +3 表示增长 3%）
    const cur = Math.max(0, Number(f[attr]) || 0);
    f[attr] = Math.max(0, Math.round(cur * (1 + amt / 100)));
  } else {
    f[attr] = clamp(Math.round((f[attr] + amt) * 10) / 10, 0, 100);
  }
}
// 把实际数量映射为 0-100 的相对指数（供原本基于百分比的公式使用，以对数刻度）
function qIndex(v, ref) {
  return clamp(50 + 50 * Math.log10((Math.max(0, Number(v) || 0) + 1) / (ref + 1)), 0, 100);
}
const POP_REF = 300000, WEALTH_REF = 1000000, MIL_REF = 50000;
function popIdx(f) { return qIndex(f.population, POP_REF); }
function wealthIdx(f) { return qIndex(f.wealth, WEALTH_REF); }
function milIdx(f) { return qIndex(f.military, MIL_REF); }

// ---------- 人物生平 / 生死 / 势力之主 ----------
// 地点描述：优先任职部门所在势力之都，否则所属势力坐落地区
function placeOf(w, c) {
  const f = getFaction(w, c.factionId);
  if (!f) return '乡野';
  const home = (w.geo || []).find(g => g.id === f.homeGeoId);
  return home ? home.name : (f.name + '境内');
}
// 给人物记一笔生平事迹：支持结构化「前因→事件→影响」，并同步精炼简介
function pushLifeEvent(w, c, text, detail) {
  if (!c) return;
  c.events = c.events || [];
  const ev = {
    turn: w.turn,
    text: String(text || ''),
    cause: detail && detail.cause ? String(detail.cause) : '',
    impact: detail && detail.impact ? String(detail.impact) : ''
  };
  c.events.push(ev);
  if (c.events.length > 30) c.events.shift();
  // 生平流水：带年份，避免简单堆砌
  const line = '第' + w.turn + '年，' + ev.text;
  c.bio = c.bio ? (c.bio + ' ' + line) : line;
  if (c.bio.length > 600) c.bio = c.bio.slice(-600);
  // 每次重大经历后重算精细简介
  c.summary = buildPersonSummary(w, c);
}
// 生成精细人物简介：出身 → 身份/部门 → 修行 → 关键经历 → 当下处境
function buildPersonSummary(w, c) {
  if (!c) return '';
  const parts = [];
  const f = getFaction(w, c.factionId);
  const race = (w.races || []).find(r => r.id === c.raceId);
  const role = PERSON_ROLES[c.role] || PERSON_ROLES.custom;
  const origin = c.origin || '平民';
  const place = placeOf(w, c);
  // 1) 出身与族群
  let lead = '';
  if (c.isRuler) lead = '作为' + (f ? f.name : '一方势力') + '之主';
  else if (role.official) lead = '身为' + role.name + (f ? '（' + f.name + '）' : '');
  else lead = '身为' + role.name;
  parts.push(c.name + (c.title ? '，人称「' + c.title + '」' : '') + '，' + lead + '，出身' + origin + (race ? '，属' + race.name : '') + '。');
  // 2) 部门与任期
  if (c.bureauId && BUREAUS[c.bureauId]) {
    const b = BUREAUS[c.bureauId];
    const tenure = '第' + (Number(c.tenureStart) || 0) + '年起';
    parts.push('自' + tenure + '执掌' + b.name + '（' + b.desc + '），' + (c.status === 'alive' ? '至今仍在其位。' : '直至卸任。'));
  }
  // 3) 修行与境界
  const sy = getSystem(w, c.systemId);
  if (sy) {
    const rn = realmName(w, c);
    parts.push('修习' + sy.name + '体系' + (rn ? '，已达「' + rn + '」之境' : '') + '。');
  }
  // 4) 关键经历（取带影响或较重要的 2-3 条）
  const keyEvents = (c.events || []).filter(e => e.impact || /继任|背叛|政变|逝世|立|覆灭|遇刺|突破|揭竿|任命|倾覆/.test(e.text)).slice(-3);
  if (keyEvents.length) {
    parts.push('其要历：' + keyEvents.map(e => '第' + e.turn + '年' + e.text + (e.impact ? '（' + e.impact + '）' : '')).join('；') + '。');
  }
  // 5) 当下处境
  if (c.status === 'dead') parts.push('终于第' + (c.deathTurn || w.turn) + '年，一生功过已归尘土。');
  else parts.push('现居' + place + '，年' + (Number(c.age) || 0) + '，仍在世间沉浮。');
  return parts.join('').slice(0, 900);
}
// 人物死亡：写入传记结局，若是势力之主则触发继位
function killPerson(w, c, cause) {
  if (!c || c.status === 'dead') return;
  c.status = 'dead';
  c.deathTurn = w.turn;
  c.isRuler = false;
  const causeText = cause ? ('，' + cause) : '';
  pushLifeEvent(w, c, '于第 ' + w.turn + ' 年逝世' + causeText + '。');
  pushLog(w, '人物', c.name + '（' + (c.title || '无名') + '）逝世' + causeText + '。');
  addChronicle(w, { year: w.turn, title: c.name + '逝世', desc: c.name + '于第 ' + w.turn + ' 年离世' + causeText + '。', category: 'person', characterIds: [c.id], auto: true });
}
// v15：从境界好处描述中解析寿元加成——让"金丹寿五百"这类设定真正生效
function realmLifespanBonus(w, person) {
  const sy = getSystem(w, person && person.systemId);
  if (!sy) return 0;
  const idx = clamp(Number(person.realm) || 0, 0, (sy.realms || []).length - 1);
  const benefit = String((sy.realmBenefits || [])[idx] || '');
  if (!benefit) return 0;
  // 累积当前及之前境界的寿元描述，取最高者
  let best = 0;
  for (let i = 0; i <= idx; i++) {
    const t = String((sy.realmBenefits || [])[i] || '');
    const m = t.match(/寿(?:元)?\s*([零一二两三四五六七八九十百千万\d]+)/);
    if (!m) continue;
    const raw = m[1];
    // 中文数字解析：五百=500、两百=200、三千=3000、一万=10000
    const cnDigit = ch => ({ 零:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9 }[ch]);
    let val = 0;
    let unit = 1;
    if (/万/.test(raw)) { unit = 10000; }
    else if (/千/.test(raw)) { unit = 1000; }
    else if (/百/.test(raw)) { unit = 100; }
    const numPart = raw.replace(/[万千百]/g, '');
    let digit = parseInt(numPart, 10);
    if (isNaN(digit)) {
      digit = 0;
      if (numPart.length === 1) digit = cnDigit(numPart) || 1;
      else if (numPart.length === 2) digit = (cnDigit(numPart[0]) || 1) * 10 + (cnDigit(numPart[1]) || 0);
      else digit = cnDigit(numPart[numPart.length - 1]) || 1;
    }
    val = (digit || 1) * unit;
    if (val > best) best = val;
  }
  if (/不死|长生不老|与天地相合/.test(benefit)) best = Math.max(best, 5000);
  return Math.min(best, 20000); // 上限 2 万，避免无限寿命锁死世界
}
// 每年人物年龄增长与自然死亡（境界越高越长寿）
function agePeople(w) {
  (w.characters || []).forEach(c => {
    if (c.status !== 'alive') return;
    const race = (w.races || []).find(r => r.id === c.raceId);
    const realmLife = realmLifespanBonus(w, c);
    const lifespan = realmLife > 0 ? realmLife : (62 + realmPower(w, c) * 60 + (race && /精灵|elf|精灵/i.test(race.name) ? 60 : 0));
    const age = (Number(c.age) || 0) + 1;
    c.age = age;
    // 超过寿命后死亡概率逐年上升
    if (age > lifespan) {
      const risk = clamp((age - lifespan) / 20, 0.05, 0.9);
      if (Math.random() < risk) killPerson(w, c, '寿终');
    } else if (age > lifespan - 8 && Math.random() < 0.04) {
      killPerson(w, c, '积劳成疾');
    }
  });
}
// 势力之主继位：从本势力在世人物中按境界+年纪推举，若无则诞生一位
function ensureRuler(w, f) {
  const ruler = (w.characters || []).find(c => c.id === f.rulerId && c.status === 'alive' && c.factionId === f.id);
  if (ruler) return ruler;
  (w.characters || []).forEach(c => { if (c.factionId === f.id) c.isRuler = false; });
  const candidates = (w.characters || []).filter(c => c.status === 'alive' && c.factionId === f.id);
  let heir = null;
  if (candidates.length) {
    candidates.sort((a, b) => (realmPower(w, b) + (Number(b.age) || 0) / 200) - (realmPower(w, a) + (Number(a.age) || 0) / 200));
    heir = candidates[0];
  } else {
    heir = makeGeneratedPerson(w, f, { age: randInt(22, 40), role: 'leader', realm: randInt(1, 3) });
    w.characters.push(heir);
  }
  heir.isRuler = true;
  if (!heir.title) heir.title = '新主';
  f.rulerId = heir.id;
  pushLifeEvent(w, heir, '被推举为「' + f.name + '」之主。');
  pushLog(w, '人物', heir.name + '继任为' + f.name + '之主。');
  addChronicle(w, { year: w.turn, title: f.name + '迎立新主', desc: heir.name + '成为' + f.name + '的新任领袖。', category: 'politics', factionIds: [f.id], characterIds: [heir.id], auto: true });
  return heir;
}
// 推演中持续诞生新人物（人口越多/领地越多，诞生概率越高）
function spawnPeople(w) {
  if (!w.factions.length || (w.characters || []).length >= 240) return;
  const vitality = (w.env.resources + w.env.population) / 200;
  w.factions.forEach(f => {
    if ((Number(f.population) || 0) < 3000) return;
    const terr = (w.geo || []).filter(g => g.ownerFactionId === f.id).length;
    const chance = clamp(0.12 + terr * 0.05 + vitality * 0.12, 0, 0.6);
    if (Math.random() < chance) {
      const p = makeGeneratedPerson(w, f);
      w.characters.push(p);
      pushLifeEvent(w, p, '降生。');
    }
  });
}

// 灭国判定与新势力诞生：人口归零则势力灭亡并释放地区；无主地区可诞生新势力
function resolveExtinctionAndBirth(w) {
  // 1) 灭国：人口低于生存线（1000 人）
  const extinct = w.factions.filter(f => (Number(f.population) || 0) < 1000);
  extinct.forEach(f => {
    (w.geo || []).forEach(g => { if (g.ownerFactionId === f.id) g.ownerFactionId = ''; });
    (w.cosmos && w.cosmos.bodies || []).forEach(b => {
      if (b.ownerFactionId === f.id) b.ownerFactionId = '';
      (b.continents || []).forEach(ct => { if (ct.ownerFactionId === f.id) ct.ownerFactionId = ''; });
    });
    (w.characters || []).forEach(c => {
      if (c.factionId === f.id) {
        if (c.id === f.rulerId) pushLifeEvent(w, c, '因其国覆灭而沦为流亡之主。');
        c.factionId = ''; c.isRuler = false;
      }
    });
    Object.keys(w.relations || {}).forEach(k => { if (k.split('|').includes(f.id)) delete w.relations[k]; });
    // v6：清理附庸关系——宗主灭亡则附庸独立，附庸灭亡则从宗主名单移除
    (w.factions || []).forEach(other => {
      if (other.parentId === f.id) {
        other.parentId = '';
        pushLog(w, '外交', other.name + '因宗主' + f.name + '覆灭而获得独立。');
      }
      if (other.vassals && other.vassals.indexOf(f.id) >= 0) {
        other.vassals = other.vassals.filter(id => id !== f.id);
      }
    });
    delete w.mapPositions[f.id];
    pushLog(w, '灭国', f.name + '人口尽失，国家覆灭，其领地成为无主之地。');
    addChronicle(w, { year: w.turn, title: f.name + '灭亡', desc: f.name + '因人口枯竭而灭亡，领地陷入无主状态。', category: 'war', factionIds: [f.id], auto: true });
  });
  if (extinct.length) {
    const ids = extinct.map(f => f.id);
    w.factions = w.factions.filter(f => ids.indexOf(f.id) < 0);
    w.baseRelations = Object.assign({}, w.relations);
    if (selectedFactionId && ids.indexOf(selectedFactionId) >= 0) selectedFactionId = null;
  }

  // 2) 新势力诞生：无主陆地地形在人口压力/世界活力下有概率诞生新势力（每年最多 1 个）
  // v6：水域（海/湖）不能建国；势力数量无上限
  const freeGeos = (w.geo || []).filter(g => !g.ownerFactionId && !isWaterGeo(g));
  if (!freeGeos.length) return;
  const vitality = (w.env.resources + w.env.population) / 200 + 0.4;
  const chance = clamp(0.06 + freeGeos.length * 0.04 * vitality, 0, 0.5);
  if (Math.random() >= chance) return;
  const g = pick(freeGeos);
  const dom = dominantRaceOfGeo(w, g) || (w.races[0] || {});
  const name = genNationName(w, g.name);
  // 新生势力规模随机：地形越贫瘠越可能是微型/小型势力
  const tCapacity = GEO_TYPES[g.type] ? GEO_TYPES[g.type].capacity : 1;
  const initPop = Math.max(500, Math.round(g.capacity * (0.05 + Math.random() * 0.15)));
  const initWealth = Math.round(initPop * (0.8 + Math.random() * 1.4));
  const initMil = Math.round(initPop * (0.08 + Math.random() * 0.12));
  const newbornSys = getSystem(w, (w.systems[0] || {}).id) ? w.systems[0] : null;
  const nf = makeFaction(name, pick(PALETTE), pick(['坚韧', '适应', '好战', '商业', '机智']),
    { population: initPop, wealth: initWealth, military: initMil, tech: randInt(20, 55), influence: randInt(20, 50), morale: randInt(40, 70) },
    dom && dom.id ? { [dom.id]: 100 } : {}, { policy: '在新土上休养生息，谋求立足与发展。', goal: '巩固新生领地', homeGeoId: g.id, systemId: newbornSys ? newbornSys.id : '', foundedTurn: w.turn, newborn: true });
  nf.scale = inferScale(initPop);
  // v6：新生势力有小概率成为某大型势力的附庸（大势力内有小势力）
  const overlords = w.factions.filter(f => (f.scale === 'large' || f.scale === 'huge') && (Number(f.population) || 0) > initPop * 2);
  if (overlords.length && Math.random() < 0.35) {
    const lord = pick(overlords);
    nf.parentId = lord.id;
    lord.vassals = lord.vassals || [];
    if (lord.vassals.indexOf(nf.id) < 0) lord.vassals.push(nf.id);
    nf.policy = '作为「' + lord.name + '」的附庸，在夹缝中求存。';
  }
  // v6：超凡世界中有概率生成该势力的超凡描述
  if (worldAllowsSupernatural(w) && (w.systems || []).length && Math.random() < 0.5) nf.supernatural = genSupernaturalDesc(g.name);
  // 新生势力按社会逻辑选择初始政体与部门
  nf.regime = pickInitialRegime(w);
  nf.regimeTurn = w.turn;
  nf.bureaus = initialBureaus(nf.regime, w.turn);
  nf.regimeHistory = [{ turn: w.turn, from: '', to: nf.regime, cause: '立国建制' }];
  w.factions.push(nf);
  // 新生势力自动产生一位开国领袖人物
  const founder = makeGeneratedPerson(w, nf, { age: randInt(24, 45), role: 'leader', realm: randInt(1, 3), title: '开国者' });
  founder.isRuler = true;
  nf.rulerId = founder.id;
  pushLifeEvent(w, founder, '于第 ' + w.turn + ' 年揭竿而起，建立「' + name + '」。');
  w.characters.push(founder);
  // v7：新生势力也有派系与家族宗门
  seedCliques(w, nf); seedSubOrgs(w, nf);
  g.ownerFactionId = nf.id;
  // 与所有既有势力建立中立关系
  w.factions.forEach(other => { if (other.id !== nf.id) w.relations[pairKey(nf.id, other.id)] = 'neutral'; });
  w.baseRelations = Object.assign({}, w.relations);
  w.mapPositions[nf.id] = { x: g.x, y: g.y };
  const lord = nf.parentId ? getFaction(w, nf.parentId) : null;
  pushLog(w, '新生', g.name + '兴起' + (FACTION_SCALES[nf.scale].name) + '势力「' + name + '」（' + REGIMES[nf.regime].name + (lord ? '，臣属于' + lord.name : '') + '），人口约 ' + fmtNum(initPop) + '。');
  addChronicle(w, { year: w.turn, title: name + '兴起', desc: g.name + '诞生' + FACTION_SCALES[nf.scale].name + '势力「' + name + '」，以' + REGIMES[nf.regime].name + '建制' + (lord ? '，并臣属于' + lord.name : '') + '，开始繁衍生息。', category: 'politics', factionIds: [nf.id], auto: true });
  addCausality(w, { type: 'birth', cause: g.name + '无主且世界尚有活力', effect: '新' + FACTION_SCALES[nf.scale].name + '势力「' + name + '」诞生，定' + REGIMES[nf.regime].name + '，置' + nf.bureaus.length + ' 个行政部门' + (lord ? '，成为' + lord.name + '附庸' : ''), factionIds: [nf.id] });
}

// 地区的主导种族：归属势力种族构成，否则按世界首种族
function dominantRaceOfGeo(w, g) {
  const f = getFaction(w, g.ownerFactionId);
  if (f) return dominantRace(w, f);
  return null;
}

/* ---------------- v6：攻占领土变化 / 超凡改造地形 ---------------- */
// 攻占领土：胜方接管地区并扩张版图，败方其余领地收缩、人口财富迁移
function transferTerritory(w, winner, loser, geo, reason) {
  if (!winner || !loser || !geo) return;
  const oldOwner = geo.ownerFactionId;
  geo.ownerFactionId = winner.id;
  // v8：地方势力随领地易主，但忠诚度下降——新主需重新安抚地方
  (w.localPowers || []).filter(p => p.geoId === geo.id).forEach(p => {
    p.factionId = winner.id;
    p.loyalty = clamp(Number(p.loyalty) - randInt(8, 22), 0, 100);
    p.lastTurn = w.turn;
    p.cause = '「' + geo.name + '」易主';
  });
  (geo.settlements || []).forEach(s => { s.factionId = winner.id; });
  // v9：版图变化体现为归属易主，都城与地区坐标保持固定；版图轮廓随归属重绘
  // 人口与财富随领土转移
  const popMove = Math.max(1000, Math.round((Number(loser.population) || 0) * 0.04));
  const wealthMove = Math.max(500, Math.round((Number(loser.wealth) || 0) * 0.03));
  loser.population = Math.max(1, (Number(loser.population) || 0) - popMove);
  loser.wealth = Math.max(0, (Number(loser.wealth) || 0) - wealthMove);
  winner.population = (Number(winner.population) || 0) + popMove;
  winner.wealth = (Number(winner.wealth) || 0) + wealthMove;
  const why = reason || '边境冲突';
  pushLog(w, '冲突', winner.name + '夺取「' + geo.name + '」并纳入版图，' + loser.name + '版图收缩、人口财富随之流失。');
  addChronicle(w, { year: w.turn, title: winner.name + '夺取「' + geo.name + '」', desc: why + '中，' + winner.name + '从' + loser.name + '手中夺取「' + geo.name + '」，版图扩张；' + loser.name + '失去领土与人口。', category: 'war', factionIds: [winner.id, loser.id], auto: true });
  addCausality(w, { type: 'war', cause: why + '，' + winner.name + '战胜' + loser.name, effect: '「' + geo.name + '」易主，' + winner.name + '版图扩张、' + loser.name + '版图收缩并流失约 ' + fmtNum(popMove) + ' 人', factionIds: [winner.id, loser.id] });
  addReport(w, { level: 'region', entityId: geo.id, entityName: geo.name, category: 'war', title: '「' + geo.name + '」易主', detail: '边境军团攻入' + geo.name + '，' + winner.name + '接管地方治所，' + loser.name + '守军退守。', cause: why + '，两国在接壤边界交战', impact: '地方势力改换门庭但忠诚下降；版图、人口与财富随之转移。', factionIds: [winner.id, loser.id] });
}

// 超凡力量改造地形：依世界是否容许超凡、是否存在高境界强者/高科技而触发
function supernaturalTerrainShift(w, ctx) {
  if (!w.geo || !w.geo.length) return;
  const supernatural = worldAllowsSupernatural(w);
  const techWorld = (w.culture && w.culture.logic === 'tech') || /科幻|科技|赛博/.test(String(w.genre || ''));
  // 触发条件：诡谲气氛/高事件率 + 超凡或科技世界；科技世界用"工程改造"措辞
  const atmos = ATMOSPHERES[(w.culture && w.culture.atmosphere)] || ATMOSPHERES.tense;
  const base = (atmos.bias === 'eerie' ? 0.16 : 0.05) + ((w.env && w.env.eventRate || 50) / 100) * 0.1;
  if (Math.random() >= base) return;
  let ev;
  if (techWorld && !supernatural) {
    // 科技世界：地形改造来自工程而非超凡
    ev = pick(SUPER_TERRAIN_EVENTS.filter(e => ['plain', 'island', 'lake', 'desert'].includes(e.type)));
    ev = Object.assign({}, ev, { name: '巨型工程·' + ev.name, desc: '凭借庞大工程能力，' + ev.desc.replace(/大能|施法者|超凡力量|生命之力|地壳在/g, '工程师们以科技').replace('不时', '') });
  } else {
    if (!supernatural) return;
    // 需要有高境界人物或明确超凡描述，才更可信
    const hasMaster = (w.characters || []).some(c => c.status === 'alive' && (Number(c.realm) || 0) >= 3);
    const hasSuperDesc = !!w.culture.supernatural;
    if (!hasMaster && !hasSuperDesc) return;
    ev = pick(SUPER_TERRAIN_EVENTS);
  }
  const target = pick(w.geo);
  const oldType = target.type || 'continent';
  if (oldType === ev.type) { // 已经是该地形，改为强化描述
    target.supernatural = genSupernaturalDesc(target.name);
    return;
  }
  const tdef = GEO_TYPES[ev.type];
  target.type = ev.type;
  target.color = tdef.color;
  target.capacity = Math.max(1000, Math.round(GEO_CAPACITY_DEFAULT * tdef.capacity * (target.scale || 1)));
  if (!target.supernatural || Math.random() < 0.6) target.supernatural = ev.desc;
  pushLog(w, '异象', '【' + ev.name + '】' + target.name + '的地貌在超凡力量下剧变，化为' + tdef.name + '。');
  addChronicle(w, { year: w.turn, title: ev.name + '·' + target.name, desc: ev.desc + '「' + target.name + '」由' + (GEO_TYPES[oldType] || GEO_TYPES.continent).name + '变为' + tdef.name + '。', category: 'disaster', auto: true });
  addCausality(w, { type: 'other', cause: (techWorld && !supernatural ? '超级工程的实施' : '超凡力量苏醒 / 高境界强者出手') + '（' + ev.name + '）', effect: '「' + target.name + '」地形由' + (GEO_TYPES[oldType] || GEO_TYPES.continent).name + '变为' + tdef.name + '，人口承载与地貌改变' });
  // 地形变化可能导致驻军/人口损失
  if (target.ownerFactionId) {
    const owner = getFaction(w, target.ownerFactionId);
    if (owner && Math.random() < 0.5) {
      applyDelta(owner, 'population', -randInt(1, 5));
      applyDelta(owner, 'morale', -randInt(2, 6));
    }
  }
}

// v6：势力规模随人口动态变化 + 附庸关系演化（脱离/吞并）
function updateFactionScales(w) {
  (w.factions || []).forEach(f => {
    const before = f.scale;
    f.scale = inferScale(f.population);
    if (before !== f.scale) {
      const dir = before === 'tiny' || before === 'small' ? '壮大' : '萎缩';
      pushLog(w, '发展', f.name + '人口变化，规模由' + FACTION_SCALES[before].name + dir + '为' + FACTION_SCALES[f.scale].name + '。');
      addCausality(w, { type: 'other', cause: f.name + '人口变动至约 ' + fmtNum(f.population), effect: '规模由' + FACTION_SCALES[before].name + '变为' + FACTION_SCALES[f.scale].name, factionIds: [f.id] });
    }
  });
  // 附庸演化：弱小附庸可能脱离宗主独立；强大附庸可能吞并更弱的相邻势力
  (w.factions || []).forEach(f => {
    if (!f.parentId) return;
    const lord = getFaction(w, f.parentId);
    if (!lord) { f.parentId = ''; return; }
    const ratio = (Number(f.population) || 0) / Math.max(1, Number(lord.population) || 0);
    // 宗主衰弱或附庸壮大 → 脱离
    if ((ratio > 0.65 || (Number(lord.population) || 0) < 10000) && Math.random() < 0.25) {
      lord.vassals = (lord.vassals || []).filter(id => id !== f.id);
      f.parentId = '';
      pushLog(w, '外交', f.name + '脱离' + lord.name + '，宣布独立。');
      addChronicle(w, { year: w.turn, title: f.name + '独立', desc: f.name + '摆脱' + lord.name + '的宗主权，成为独立势力。', category: 'politics', factionIds: [f.id, lord.id], auto: true });
      addCausality(w, { type: 'war', cause: lord.name + '衰弱 / ' + f.name + '壮大', effect: f.name + '脱离宗主独立', factionIds: [f.id, lord.id] });
    }
  });
}

// 新生势力兴衰：新兴期内可能快速崛起，也可能早夭覆灭
function resolveNewbornRiseFall(w) {
  (w.factions || []).forEach(f => {
    const age = w.turn - (Number(f.foundedTurn) || 0);
    if (!f.newborn || age > NEWBORN_AGE || age < 0) return;
    // 新兴期加成：人口/财富更快成长
    if (Math.random() < 0.55) {
      applyDelta(f, 'population', randInt(3, 9));
      applyDelta(f, 'wealth', randInt(3, 8));
      applyDelta(f, 'military', randInt(2, 6));
      if (Math.random() < 0.25) pushLog(w, '新兴', '新生势力「' + f.name + '」发展迅猛，日益兴盛。');
    }
    // 早夭：人口过少且国祚尚浅时，可能迅速覆灭
    if (age >= 2 && (Number(f.population) || 0) < 5000 && Math.random() < 0.22) {
      const ruler = (w.characters || []).find(c => c.id === f.rulerId);
      if (ruler) pushLifeEvent(w, ruler, '其新立之国尚未站稳便告覆灭。');
      (w.geo || []).forEach(g => { if (g.ownerFactionId === f.id) g.ownerFactionId = ''; });
      (w.characters || []).forEach(c => { if (c.factionId === f.id) c.factionId = ''; });
      Object.keys(w.relations || {}).forEach(k => { if (k.split('|').includes(f.id)) delete w.relations[k]; });
      f.population = 0; // 交由 resolveExtinctionAndBirth 统一移除
      pushLog(w, '覆灭', '新兴势力「' + f.name + '」立足未稳便匆匆覆灭。');
      addChronicle(w, { year: w.turn, title: f.name + '早夭', desc: f.name + '兴起未久便告覆灭，其领地再度无主。', category: 'war', factionIds: [f.id], auto: true });
    }
    // 过了新兴期且站稳脚跟，转为常规势力
    if (age > NEWBORN_AGE) f.newborn = false;
  });
}

// 推演中动态诞生新地区（当某势力人口压力高、领地少时开拓新土）
// 新增地区以蜂窝平铺落位，保证与既有地区互不重叠，共同拼成整块大陆
function spawnGeo(w) {
  if ((w.geo || []).length >= 24) return;
  const crowded = (w.factions || []).find(f => {
    const terr = (w.geo || []).filter(g => g.ownerFactionId === f.id);
    const cap = terr.reduce((sum, g) => sum + (Number(g.capacity) || 0), 0);
    return (Number(f.population) || 0) > cap * 0.82 && (Number(f.population) || 0) > 100000;
  });
  if (!crowded || Math.random() > 0.14) return;
  const names = ['新垦地', '边陲新城', '拓荒谷', '远境港', '开拓岭', '移民屯', '曙光新城', '云外沃土'];
  const home = (w.geo || []).find(g => g.id === crowded.homeGeoId);
  const slot = nextContinentSlot(w, home ? home.x : 500, home ? home.y : 310);
  // v6：新开拓地形随机类型（偏向陆地），带超凡描述
  const landTypes = ['plain', 'continent', 'forest', 'mountain', 'plateau', 'island', 'desert'];
  const type = pick(landTypes);
  const tdef = GEO_TYPES[type];
  const scale = 0.8 + Math.random() * 0.5;
  const g = {
    id: uid('geo'), name: pick(names) + (w.geo.length + 1), desc: '由' + crowded.name + '开拓的新疆土。',
    type: type, scale: scale, supernatural: (worldAllowsSupernatural(w) && Math.random() < 0.4) ? genSupernaturalDesc() : '',
    customs: '', laws: '', color: tdef.color,
    ownerFactionId: crowded.id,
    x: slot.x, y: slot.y,
    rx: Math.round(slot.rx * scale), ry: Math.round(slot.ry * scale),
    capacity: Math.max(1000, Math.round(GEO_CAPACITY_DEFAULT * tdef.capacity * scale))
  };
  w.geo.push(g);
  layoutDomains(w); // 新开拓地形并入该势力版图，保持独立域连续
  pushLog(w, '开拓', crowded.name + '开拓新地形「' + g.name + '」（' + tdef.name + '），并入其独立版图。');
  addChronicle(w, { year: w.turn, title: '新地形「' + g.name + '」', desc: crowded.name + '开拓了' + tdef.name + '「' + g.name + '」，大陆版图向外延伸。', category: 'politics', factionIds: [crowded.id], auto: true });
  addCausality(w, { type: 'other', cause: crowded.name + '人口压力超过领地承载（' + fmtNum(crowded.population) + ' 人）', effect: '开拓' + tdef.name + '「' + g.name + '」，大陆版图向外延伸', factionIds: [crowded.id] });
}

// 推演中动态诞生新星球（诸天扩张：科技高度发达且世界繁荣时）
function spawnPlanet(w) {
  const cosmos = w.cosmos || { bodies: [] };
  if ((cosmos.bodies || []).length >= 12) return;
  const techFaction = (w.factions || []).find(f => (Number(f.tech) || 0) >= 80 && (Number(f.wealth) || 0) > 500000);
  if (!techFaction || Math.random() > 0.05) return;
  const names = ['新衡星', '远望星', '拓天星', '晨星', '环宇星', '归墟星', '天枢星', '流火'];
  const idx = cosmos.bodies.length;
  const body = {
    id: uid('body'), name: pick(names) + (idx + 1), color: pick(PALETTE),
    size: 0.7 + Math.random() * 0.6, orbit: 3.5 + idx * 1.6,
    angle: Math.random() * Math.PI * 2, speed: 0.04 + Math.random() * 0.04,
    ownerFactionId: techFaction.id,
    desc: '由' + techFaction.name + '发现并宣称归属的新星球。',
    continents: [{ id: uid('ct'), name: '初拓大陆', ownerFactionId: techFaction.id, desc: '新星球的主大陆', color: pick(PALETTE), seed: randInt(1, 30) }]
  };
  cosmos.bodies.push(body);
  w.cosmos = cosmos;
  pushLog(w, '诸天', techFaction.name + '发现新星球「' + body.name + '」，诸天版图扩张。');
  addChronicle(w, { year: w.turn, title: '新星球「' + body.name + '」', desc: techFaction.name + '将其纳入版图。', category: 'tech', factionIds: [techFaction.id], auto: true });
}

// 阴谋事件：背叛 / 骗局 / 计谋
function generateSchemeEvent(w, ctx) {
  const fs = w.factions || [];
  if (fs.length < 2) return;
  const type = pick(SCHEME_TYPES);
  const alive = (w.characters || []).filter(c => c.status === 'alive');
  const pairs = [];
  fs.forEach((a, i) => fs.slice(i + 1).forEach(b => pairs.push([a, b])));

  if (type === '背叛') {
    // 人物背叛：某人物投向另一势力（敌对阵营更易发生）
    const person = alive.length ? pick(alive) : null;
    const pair = pick(pairs);
    const target = person && person.factionId === pair[0].id ? pair[1] : pair[0];
    const oldF = getFaction(w, person ? person.factionId : '');
    if (person) {
      person.factionId = target.id;
      person.isRuler = false;
      pushLifeEvent(w, person, '背叛「' + (oldF ? oldF.name : '旧主') + '」，投奔「' + target.name + '」。');
      applyDelta(target, 'influence', randInt(1, 4));
      applyDelta(target, 'tech', randInt(1, 5));
      if (oldF) { applyDelta(oldF, 'morale', -randInt(2, 6)); applyDelta(oldF, 'influence', -randInt(1, 4)); }
      pushLog(w, '背叛', person.name + '背叛了' + (oldF ? oldF.name : '旧主') + '，投奔' + target.name + '。');
      addChronicle(w, { year: w.turn, title: person.name + '背叛', desc: person.name + '弃' + (oldF ? oldF.name : '旧主') + '而投' + target.name + '。', category: 'politics', factionIds: oldF ? [oldF.id, target.id] : [target.id], characterIds: [person.id], auto: true });
    }
  } else if (type === '骗局') {
    // 骗局：某势力设局骗取另一势力财富/声望
    const [a, b] = pick(pairs);
    const gain = Math.round((Number(b.wealth) || 0) * (0.03 + Math.random() * 0.06));
    b.wealth = Math.max(0, (Number(b.wealth) || 0) - gain);
    a.wealth = (Number(a.wealth) || 0) + gain;
    applyDelta(b, 'morale', -randInt(2, 5));
    pushLog(w, '骗局', a.name + '设下计策，从' + b.name + '骗取财富约 ' + fmtNum(gain) + '。');
    addChronicle(w, { year: w.turn, title: a.name + '之诈', desc: a.name + '以一场骗局从' + b.name + '攫取财富。', category: 'politics', factionIds: [a.id, b.id], auto: true });
    // 骗局暴露后关系恶化
    if (Math.random() < 0.5) {
      w.relations[pairKey(a.id, b.id)] = 'enemy';
      pushLog(w, '外交', b.name + '察觉骗局，与' + a.name + '关系破裂。');
    }
  } else {
    // 计谋：离间/策反/暗杀
    const [a, b] = pick(pairs);
    const sub = pick(['离间', '策反', '刺杀']);
    if (sub === '离间') {
      const k = pairKey(a.id, b.id);
      w.relations[k] = 'enemy';
      applyDelta(a, 'morale', -randInt(1, 4)); applyDelta(b, 'morale', -randInt(1, 4));
      pushLog(w, '计谋', '一场离间计使' + a.name + '与' + b.name + '反目成敌。');
      addChronicle(w, { year: w.turn, title: '离间之计', desc: a.name + '与' + b.name + '因离间而结怨。', category: 'politics', factionIds: [a.id, b.id], auto: true });
    } else if (sub === '策反') {
      const target = alive.filter(c => c.factionId === b.id);
      if (target.length) {
        const c = pick(target);
        c.factionId = a.id; c.isRuler = false;
        pushLifeEvent(w, c, '被' + a.name + '策反，转投其麾下。');
        applyDelta(b, 'military', -randInt(1, 5)); applyDelta(a, 'military', randInt(1, 4));
        pushLog(w, '计谋', a.name + '策反了' + b.name + '的' + c.name + '。');
        addChronicle(w, { year: w.turn, title: '策反之计', desc: c.name + '被策反至' + a.name + '。', category: 'politics', factionIds: [a.id, b.id], characterIds: [c.id], auto: true });
      }
    } else {
      // 刺杀：可能刺杀势力之主
      const victim = alive.find(c => c.isRuler && c.factionId === b.id) || (alive.length ? pick(alive) : null);
      if (victim) {
        const wasRuler = victim.isRuler && victim.factionId === b.id;
        killPerson(w, victim, '遇刺');
        applyDelta(b, 'morale', -randInt(3, 8));
        pushLog(w, '计谋', '一场刺杀行动夺去了' + victim.name + '的性命，幕后疑指' + a.name + '。');
        addChronicle(w, { year: w.turn, title: victim.name + '遇刺', desc: victim.name + '在第 ' + w.turn + ' 年遇刺身亡。', category: 'war', factionIds: [a.id, b.id], characterIds: [victim.id], auto: true });
        addCausality(w, { type: 'scheme', cause: a.name + '疑指策划刺杀', effect: victim.name + '遇刺身亡' + (wasRuler ? '，' + b.name + '权力核心震动' : ''), factionIds: [a.id, b.id], characterIds: [victim.id] });
        // 主上遇刺且政体已稳定多年 → 有机会直接引发政变
        if (wasRuler && (w.turn - (Number(b.regimeTurn) || 0)) >= 5 && Math.random() < 0.4) {
          overturnRegime(w, b, victim.name + '遇刺后权力真空引发政变');
        }
      }
    }
  }
}


function generateEvent(w, ctx) {
  if (!w.factions.length) return; // 空白世界无势力，不生成事件
  const candidates = [];
  const add = (cond, fn) => { if (cond) candidates.push(fn); };
  const all = fn => w.factions.forEach(fn);
  const one = fn => fn(pick(w.factions));

  add(ctx.rf < -0.15, () => {
    all(f => { applyDelta(f, 'wealth', -randInt(3, 8)); applyDelta(f, 'morale', -randInt(3, 7)); });
    pushLog(w, '灾变', '大范围歉收席卷诸地，所有势力财富与士气下滑。');
  });
  add(ctx.hf > 0.15 && ctx.pf > 0, () => {
    all(f => { applyDelta(f, 'population', -randInt(2, 6)); applyDelta(f, 'morale', -randInt(2, 5)); });
    pushLog(w, '灾变', '严酷环境与拥挤城邦引发疫病，人口受损。');
  });
  add(ctx.tf > 0.02, () => {
    one(f => { applyDelta(f, 'tech', randInt(7, 14)); applyDelta(f, 'influence', randInt(3, 7));
      pushLog(w, '突破', f.name + '完成一项关键技术突破，声望大增。'); });
  });
  add(ctx.info > -0.05, () => {
    one(f => { applyDelta(f, 'wealth', randInt(4, 9)); applyDelta(f, 'tech', randInt(2, 6));
      pushLog(w, '情报', f.name + '发现一处古代遗迹，获得知识与财富。'); });
  });
  add(ctx.chaos > 0.15, () => {
    one(f => { applyDelta(f, 'morale', -randInt(6, 12)); applyDelta(f, 'influence', -randInt(3, 7)); applyDelta(f, 'wealth', -randInt(2, 6));
      pushLog(w, '内乱', f.name + '爆发内部动荡，统治根基动摇。'); });
  });
  add(ctx.stab > 0.05, () => {
    const pairs = [];
    w.factions.forEach((a, i) => w.factions.slice(i + 1).forEach(b => pairs.push([a, b])));
    if (pairs.length) {
      const pair = pick(pairs);
      const k = pairKey(pair[0].id, pair[1].id);
      if ((w.relations[k] || 'neutral') !== 'ally') {
        w.relations[k] = 'ally';
        pushLog(w, '外交', pair[0].name + '与' + pair[1].name + '签署互助协定，结为同盟。');
      }
    }
  });
  add(ctx.rf > 0.15, () => {
    all(f => { applyDelta(f, 'wealth', randInt(3, 7)); applyDelta(f, 'morale', randInt(2, 5)); });
    pushLog(w, '发展', '连续丰年带来贸易繁荣，各势力财富与士气提升。');
  });
  add(ctx.cf > -0.05 && w.factions.length >= 2, () => {
    const pairs = [];
    w.factions.forEach((a, i) => w.factions.slice(i + 1).forEach(b => pairs.push([a, b])));
    const pair = pick(pairs);
    applyDelta(pair[0], 'military', -randInt(1, 4));
    applyDelta(pair[1], 'military', -randInt(1, 4));
    pushLog(w, '冲突', pair[0].name + '与' + pair[1].name + '发生边境摩擦，双方均消耗军力。');
  });
  add(true, () => {
    one(f => { applyDelta(f, 'influence', randInt(2, 6));
      pushLog(w, '情报', f.name + '遭遇一场难以解释的异象，局势出现微妙变化。'); });
  });

  // 世界气氛带来的事件倾向
  const atmosphere = ATMOSPHERES[w.culture && w.culture.atmosphere] || ATMOSPHERES.tense;
  if (atmosphere.bias === 'positive') {
    add(true, () => {
      all(f => { applyDelta(f, 'wealth', randInt(3, 7)); applyDelta(f, 'morale', randInt(2, 6)); });
      pushLog(w, '发展', '乐观情绪推动贸易与建设，各势力普遍受益。');
    });
  }
  if (atmosphere.bias === 'negative') {
    add(true, () => {
      all(f => { applyDelta(f, 'wealth', -randInt(3, 7)); applyDelta(f, 'morale', -randInt(3, 8)); });
      pushLog(w, '灾变', '悲观与匮乏相互强化，各势力财富和士气下滑。');
    });
  }
  if (atmosphere.bias === 'eerie') {
    add(true, () => {
      one(f => { applyDelta(f, 'tech', randInt(3, 8)); applyDelta(f, 'morale', -randInt(2, 5));
        pushLog(w, '情报', f.name + '记录到无法解释的低语，知识增长但人心不安。'); });
    });
  }

  // v13：诡异/克苏鲁等语义种族触发专属事件——让录入的"诡异""克苏鲁"真正参与推演
  const eerieFactions = (w.factions || []).filter(f => factionSemanticTags(w, f).some(t => t === 'eldritch' || t === 'unfamiliar' || t === 'madness'));
  if (eerieFactions.length) {
    add(0.5, () => {
      const f = pick(eerieFactions);
      const tags = factionSemanticTags(w, f);
      if (tags.indexOf('eldritch') >= 0) {
        applyDelta(f, 'tech', randInt(4, 10)); applyDelta(f, 'morale', -randInt(3, 8)); applyDelta(f, 'influence', randInt(1, 4));
        pushLog(w, '异象', '【不可名状】' + f.name + '的典籍中浮现陌生星象，学者窥见禁忌知识，民众陷入恐慌。');
        addChronicle(w, { year: w.turn, title: f.name + '触及不可名状', desc: '禁忌知识带来智慧，也侵蚀着人心。', category: 'culture', factionIds: [f.id], auto: true });
      } else if (tags.indexOf('madness') >= 0) {
        applyDelta(f, 'morale', -randInt(4, 9)); applyDelta(f, 'tech', randInt(1, 4));
        pushLog(w, '内乱', f.name + '爆发集体癫狂，秩序动摇却也催生异端新知。');
      } else {
        applyDelta(f, 'tech', randInt(2, 6)); applyDelta(f, 'influence', randInt(1, 3));
        pushLog(w, '情报', f.name + '流传起诡异传说，隐秘组织活动频繁。');
      }
    });
  }
  if (atmosphere.bias === 'chaos') {
    add(true, () => {
      one(f => { applyDelta(f, 'influence', -randInt(4, 9)); applyDelta(f, 'morale', -randInt(3, 7));
        pushLog(w, '内乱', f.name + '陷入一场荒诞的闹剧，威望受损。'); });
    });
  }

  // v14：经济战——敌对/竞争势力之间爆发贸易禁运、货币战、资源争夺
  const econPairs = [];
  w.factions.forEach((a, i) => w.factions.slice(i + 1).forEach(b => {
    const rel = w.relations[pairKey(a.id, b.id)] || 'neutral';
    if (rel === 'enemy' || rel === 'neutral') econPairs.push([a, b]);
  }));
  if (econPairs.length && Math.random() < 0.22) {
    const pair = pick(econPairs), a = pair[0], b = pair[1];
    const kind = pick(['embargo', 'currency', 'resource']);
    if (kind === 'embargo') {
      const loss = Math.round(annualTax(b) * 0.15);
      b.wealth = Math.max(0, b.wealth - loss);
      a.civilWealth = Math.round((a.civilWealth || 0) + loss * 0.3);
      pushLog(w, '外交', a.name + '对' + b.name + '实施贸易禁运，' + b.name + '国库损失约 ' + fmtNum(loss) + '。');
      addCausality(w, { type: 'economy', cause: a.name + '对' + b.name + '贸易禁运', effect: b.name + '国库收入锐减', factionIds: [a.id, b.id] });
      addChronicle(w, { year: w.turn, title: a.name + '对' + b.name + '禁运', desc: '经济战爆发，边境贸易中断。', category: 'diplomacy', factionIds: [a.id, b.id], auto: true });
    } else if (kind === 'currency') {
      const cur = (w.culture.currencies || [])[0];
      if (cur) {
        cur.inflation = clamp(Math.round((cur.inflation || 0) + randInt(2, 6)), 0, 100);
        b.wealth = Math.max(0, b.wealth - Math.round(annualTax(b) * 0.08));
        pushLog(w, '外交', a.name + '抛售' + cur.name + '引发货币战，' + b.name + '财富缩水、通胀上行。');
        addCausality(w, { type: 'economy', cause: a.name + '发动货币战', effect: cur.name + '通胀升至 ' + cur.inflation + '%', factionIds: [a.id, b.id] });
      }
    } else {
      const gain = Math.round(annualTax(a) * 0.12);
      a.wealth = Math.min(treasuryCap(a), a.wealth + gain);
      b.wealth = Math.max(0, b.wealth - Math.round(gain * 0.6));
      pushLog(w, '外交', a.name + '争夺' + b.name + '的资源产地，国库进项增加 ' + fmtNum(gain) + '。');
      addCausality(w, { type: 'economy', cause: a.name + '争夺资源产地', effect: a.name + '国库增收、' + b.name + '受损', factionIds: [a.id, b.id] });
    }
  }

  // 用户自定义事件：按各自概率触发
  (w.customEvents || []).forEach(ev => {
    if (Math.random() < ev.probability / 100) {
      add(true, () => {
        const applyTo = f => ATTRS.forEach(a => { if (ev.effects[a.key]) applyDelta(f, a.key, ev.effects[a.key]); });
        if (ev.target === 'all') w.factions.forEach(applyTo);
        else if (w.factions.length) applyTo(pick(w.factions));
        pushLog(w, '自定义', ev.text || ev.name);
      });
    }
  });

  // 特殊情境催生新种族：诡谲气氛 / 灾变 / 遗迹发现 都有机会让新族诞生
  const raceBirthChance = clamp(0.04 + (atmosphere.bias === 'eerie' ? 0.12 : 0) +
    (ctx.hf > 0.3 ? 0.08 : 0) + (ctx.tf > 0.3 ? 0.05 : 0), 0, 0.35);
  if (Math.random() < raceBirthChance) {
    add(true, () => {
      const trigger = pick(RACE_BIRTH_TRIGGERS);
      const race = spawnRace(w, trigger);
      if (race && w.factions.length) {
        // 新种族有概率被某势力吸纳，影响其种族构成
        const f = pick(w.factions);
        if (Math.random() < 0.6) {
          f.raceMix = f.raceMix || {};
          f.raceMix[race.id] = Math.min(40, (Number(f.raceMix[race.id]) || 0) + randInt(5, 15));
          addCausality(w, { type: 'race', cause: '新种族「' + race.name + '」诞生并与' + f.name + '接触', effect: f.name + '的种族构成中引入' + race.name, factionIds: [f.id] });
        }
      }
    });
  }

  pick(candidates)();
}

/* ---------------- 世界演化：设定渐变 + 体系自然生灭 ---------------- */
// 判断世界原始设定是否"容许超凡体系"：科技/技术垄断逻辑倾向无超凡
function worldAllowsSupernatural(w) {
  const policy = (w.evolution && w.evolution.systemPolicy) || 'auto';
  if (policy === 'supernatural') return true;
  if (policy === 'mundane') return false;
  // auto：根据类型、社会逻辑与设定文本综合判断
  const genre = String(w.genre || '');
  const logic = String((w.culture && w.culture.logic) || '');
  const text = String(w.description || '') + String(w.culture && w.culture.logicNote || '') + String(w.culture && w.culture.atmosphereNote || '');
  // 明确否定超凡的设定优先（如「没有魔法」「不兴超凡」）
  if (/(没有|并无|不存在|不兴|摒弃|禁绝|杜绝|无)(魔法|修仙|修真|超凡|异能|灵能|神力|法术|武道)/.test(text)) return false;
  if (/纯科技|纯科幻|硬科幻|科技世界|写实主义/.test(text)) return false;
  const sciFi = /科幻|科技|赛博|机械|未来|末日/.test(genre);
  if (sciFi) {
    // 科幻类：除非设定明确肯定超凡存在，否则视为无超凡
    const affirms = /(魔法|修仙|修真|异能|灵能|神力|武道|超凡)(与|和|并存|文明|体系|复苏|觉醒|力量|并行)/.test(text) ||
      /(魔法|修仙|异能|超凡).{0,6}(存在|盛行|复苏|觉醒|并存|复兴)/.test(text);
    if (!affirms) return false;
  }
  if (logic === 'tech' && !sciFi && !/(魔法|修仙|修真|异能|灵能|神力|武道)/.test(text)) return false;
  return true;
}
// 世界原始设定中明确提到的体系名（用于优先诞生）
function impliedSystems(w) {
  const text = String(w.description || '') + String(w.genre || '') + ' ' +
    String(w.culture && w.culture.logicNote || '') + String(w.culture && w.culture.atmosphereNote || '') + ' ' +
    (w.culture && w.culture.notes || []).map(n => n.key + n.value).join(' ');
  const found = [];
  Object.keys(SYSTEM_PRESETS).forEach(k => {
    const preset = SYSTEM_PRESETS[k];
    if (text.includes(preset.name) || (/修仙|修真|练气/.test(text) && k === 'cultivation') ||
        (/魔法|奥术|法师/.test(text) && k === 'magic') || (/武道|武侠|内功/.test(text) && k === 'martial') ||
        (/神|信仰|祭司/.test(text) && k === 'divine') || (/灵能|精神力|念力/.test(text) && k === 'psychic') ||
        (/机械|机甲|蒸汽/.test(text) && k === 'mechanic')) {
      found.push(k);
    }
  });
  return found;
}
// 依据世界观为某个新生体系取名（避免与世界已有体系重名）
function createSystemFromWorld(w, presetKey) {
  const preset = SYSTEM_PRESETS[presetKey] || SYSTEM_PRESETS.cultivation;
  const used = new Set((w.systems || []).map(s => s.name));
  let name = preset.name;
  if (used.has(name)) {
    // 同名时加限定词，体现"本土化体系"
    const qualifiers = ['古', '新', '星', '渊', '禁', '源', '真', '太古', '失落'];
    name = pick(qualifiers) + preset.name;
    let i = 2;
    while (used.has(name)) name = pick(qualifiers) + preset.name + i++;
  }
  const sy = { id: uid('sys'), name: name, desc: preset.desc, realms: preset.realms.slice(), auto: true, bornTurn: w.turn };
  w.systems = w.systems || [];
  w.systems.push(sy);
  pushLog(w, '体系', '世界本身演化出新体系「' + name + '」。');
  addChronicle(w, { year: w.turn, title: '体系「' + name + '」现世', desc: '随着世界演化，' + preset.desc + '「' + name + '」体系逐渐成型。', category: 'culture', auto: true });
  addCausality(w, { type: 'system', cause: '世界原始设定（' + (w.genre || '自定义') + '·' + ((w.culture && LOGICS[w.culture.logic] && LOGICS[w.culture.logic].name) || '') + '）长期演化', effect: '自然诞生体系「' + name + '」，含 ' + sy.realms.length + ' 重境界' });
  return sy;
}
// 世界体系演化：随年岁推移，按原始设定决定是否诞生/更替超凡体系
function evolveWorldSystems(w) {
  const ev = w.evolution = w.evolution || {};
  ev.lastSystemTurn = ev.lastSystemTurn || 0;
  // 每隔若干年才评估一次，避免每年刷屏
  if (w.turn - ev.lastSystemTurn < 6) return;
  ev.lastSystemTurn = w.turn;
  const allows = worldAllowsSupernatural(w);
  const implied = impliedSystems(w);
  const existing = (w.systems || []).map(s => s.name);
  // 1) 无超凡世界：若已有超凡体系但设定明确为科技，有机会被"科学范式"取代（标记为没落）
  if (!allows) {
    const supernatural = (w.systems || []).filter(s => !s.techSystem);
    if (supernatural.length && Math.random() < 0.25) {
      const victim = pick(supernatural);
      // 科技世界：把超凡体系替换为"科技等级"体系（境界即技术等级）
      const techSys = {
        id: uid('sys'), name: '科技等级', techSystem: true, auto: true, bornTurn: w.turn,
        desc: '以科学与技术等级划分的进阶路径，不涉超凡力量。',
        realms: ['学徒', '技工', '工程师', '专家', '首席科学家', '时代开创者']
      };
      w.systems = w.systems.filter(s => s.id !== victim.id);
      w.systems.push(techSys);
      // 原属该体系的人物/势力改挂新体系（境界按比例折算）
      const oldLen = victim.realms.length, newLen = techSys.realms.length;
      (w.characters || []).forEach(c => { if (c.systemId === victim.id) { c.systemId = techSys.id; c.realm = Math.round((Number(c.realm) / Math.max(1, oldLen - 1)) * (newLen - 1)); } });
      (w.factions || []).forEach(f => { if (f.systemId === victim.id) f.systemId = techSys.id; });
      pushLog(w, '体系', '科学范式兴起，「' + victim.name + '」体系被「科技等级」体系取代——此世界不兴超凡。');
      addChronicle(w, { year: w.turn, title: '科学范式取代「' + victim.name + '」', desc: '这是一个崇尚科技的世界，超凡体系「' + victim.name + '」逐渐被科技等级体系取代，不承认超凡力量。', category: 'tech', auto: true });
      addCausality(w, { type: 'system', cause: '世界设定为科技/无超凡，科学范式成为主流', effect: '超凡体系「' + victim.name + '」倾覆，代之以「科技等级」体系' });
    }
    return;
  }
  // 2) 容许超凡世界：若设定已暗示某体系 yet 未出现，则较高概率诞生
  const missing = implied.filter(k => !existing.includes(SYSTEM_PRESETS[k].name));
  if (missing.length && Math.random() < 0.5) createSystemFromWorld(w, pick(missing));
  // 3) 即便无明确暗示，长期演化下也可能自发诞生一个体系（低概率，最多 3 个）
  else if (!missing.length && (w.systems || []).length < 3 && Math.random() < 0.12) {
    const pool = ['cultivation', 'magic', 'martial', 'divine', 'psychic', 'mechanic'];
    createSystemFromWorld(w, pick(pool));
  }
}
/* ---------------- v7：派系内部争斗 ---------------- */
// 派系理念与势力政体/方针的契合度（-1~1），影响其影响力消长
function cliqueFit(w, f, clique) {
  const ideo = CLIQUE_IDEOLOGIES[clique.ideology] || CLIQUE_IDEOLOGIES.conservative;
  const regime = f.regime || 'tribal';
  const bias = ideo.bias || {};
  let fit = 0;
  // 政体契合
  const regimeMap = { monarchy: ['conservative', 'theocratic', 'oligarch'], empire: ['conservative', 'militarist', 'oligarch'],
    republic: ['reform', 'commerce', 'populist', 'technocrat'], theocracy: ['theocratic', 'conservative'],
    oligarchy: ['oligarch', 'commerce'], technocracy: ['technocrat', 'reform'], tribal: ['populist', 'radical'], military: ['militarist', 'expansion'] };
  if ((regimeMap[regime] || []).indexOf(clique.ideology) >= 0) fit += 0.5;
  // 方针契合（用 bias 的方向近似：科技方针利好技术官僚/革新）
  const policy = String(f.policy || '');
  if (/科技|学术|魔法|研究/.test(policy) && (clique.ideology === 'technocrat' || clique.ideology === 'reform')) fit += 0.3;
  if (/扩张|征服|军事|战争/.test(policy) && (clique.ideology === 'militarist' || clique.ideology === 'expansion')) fit += 0.3;
  if (/贸易|商业|财富/.test(policy) && clique.ideology === 'commerce') fit += 0.3;
  if (/信仰|神权|祭祀/.test(policy) && clique.ideology === 'theocratic') fit += 0.3;
  // 士气低落时激进派得势
  if ((Number(f.morale) || 0) < 35 && (clique.ideology === 'radical' || clique.ideology === 'populist')) fit += 0.3;
  return clamp(fit + (bias.influence || 0) * 0.2, -1, 1);
}
// 派系争斗：理念不同的派系竞争影响力，低忠诚+高落差会引发内斗乃至权力更迭
function evolveCliques(w, ctx) {
  (w.factions || []).forEach(f => {
    if (!f.cliques || f.cliques.length < 2) return;
    const chaos = ctx ? ctx.chaos : 0;
    const morale = Number(f.morale) || 0;
    // 影响力随理念契合度缓变，强势派系压制弱势派系
    f.cliques.forEach(c => {
      if (c.status === 'suppressed') return;
      const fit = cliqueFit(w, f, c);
      c.influence = clamp(Math.round(c.influence + fit * 2 + randInt(-2, 2)), 0, 100);
      // 忠诚度：理念不合 + 世界混乱会降低忠诚
      c.loyalty = clamp(Math.round(c.loyalty + (fit > 0 ? 1 : -1) - (chaos > 0.2 ? 1 : 0) + randInt(-1, 1)), 0, 100);
    });
    // 归一化影响力占比
    const sum = f.cliques.reduce((s, c) => s + (c.status === 'suppressed' ? 0 : c.influence), 0) || 1;
    // 内斗判定：存在低忠诚、高影响力的反对派，且世界混乱或士气低落
    const rivals = f.cliques.filter(c => c.status === 'active' && c.loyalty < 40 && c.influence / sum > 0.28);
    const coupChance = clamp(0.02 + Math.max(0, chaos) * 0.12 + (morale < 35 ? 0.08 : 0), 0, 0.3);
    if (rivals.length && Math.random() < coupChance) {
      const rival = pick(rivals);
      const ruler = (w.characters || []).find(c => c.id === f.rulerId);
      const ideo = CLIQUE_IDEOLOGIES[rival.ideology];
      const cause = '「' + rival.name + '」（' + ideo.name + '）因' + (rival.loyalty < 25 ? '忠诚度崩溃' : '长期不满') + '发难';
      // 三种结果：夺位（换之主）、政体倾覆、派系被血腥镇压
      const roll = Math.random();
      if (roll < 0.45) {
        // 派系夺位：以该派系领袖取代旧主
        const candidate = (w.characters || []).find(c => c.id === rival.leaderId && c.status === 'alive')
          || (ruler ? ruler : null);
        if (candidate && candidate.id !== f.rulerId) {
          const oldRuler = ruler;
          if (oldRuler) { oldRuler.isRuler = false; pushLifeEvent(w, oldRuler, '在派系内斗中失去权位。', { cause: cause, impact: '不再是势力之主' }); }
          candidate.isRuler = true; f.rulerId = candidate.id;
          f.morale = clamp(morale - randInt(5, 12), 0, 100);
          pushLifeEvent(w, candidate, '借「' + rival.name + '」之力夺取' + f.name + '权位。', { cause: cause, impact: '成为势力之主' });
          pushLog(w, '内斗', cause + '，' + candidate.name + '取代' + (oldRuler ? oldRuler.name : '旧主') + '执掌' + f.name + '。');
          addChronicle(w, { year: w.turn, title: f.name + '派系夺位', desc: cause + '，' + candidate.name + '上台。', category: 'politics', factionIds: [f.id], characterIds: [candidate.id], auto: true });
          addCausality(w, { type: 'succession', cause: cause, effect: candidate.name + '取代旧主成为' + f.name + '之主', factionIds: [f.id], characterIds: [candidate.id] });
        }
      } else if (roll < 0.75) {
        // 政体倾覆：理念冲突引发体制更替
        overturnRegime(w, f, cause + '，理念冲突引发政体倾覆');
        // 夺权派系成为主流
        f.cliques.forEach(c => { c.status = c.id === rival.id ? 'active' : (c.influence > 60 ? 'active' : 'suppressed'); });
        rival.influence = clamp(rival.influence + 25, 0, 100);
      } else {
        // 镇压：主流派系清算反对派
        rival.status = 'suppressed';
        rival.influence = clamp(Math.round(rival.influence * 0.4), 0, 100);
        rival.loyalty = clamp(rival.loyalty - 20, 0, 100);
        const leader = (w.characters || []).find(c => c.id === rival.leaderId && c.status === 'alive');
        if (leader && Math.random() < 0.5) {
          killPerson(w, leader, '内斗中被清算');
          pushLifeEvent(w, leader, '作为「' + rival.name + '」领袖在内斗中被清算。', { cause: cause, impact: '死于派系斗争' });
        }
        pushLog(w, '内斗', f.name + '主流派系镇压了「' + rival.name + '」（' + ideo.name + '）。');
        addChronicle(w, { year: w.turn, title: f.name + '派系清洗', desc: '「' + rival.name + '」因内斗失势遭清算。', category: 'politics', factionIds: [f.id], auto: true });
        addCausality(w, { type: 'scheme', cause: cause, effect: '「' + rival.name + '」被镇压、影响力大跌', factionIds: [f.id] });
      }
      f.cliqueTurn = w.turn;
    }
    // 家族宗门影响力随所属派系/财富缓慢变化
    (f.subOrgs || []).forEach(o => {
      o.influence = clamp(Math.round(o.influence + randInt(-2, 2) + ((Number(f.wealth) || 0) > 500000 ? 1 : 0)), 0, 100);
    });
  });
}

/* ---------------- v7：伟力影响世界格局与权力更迭 ---------------- */
// 找出"万千伟力于一身"的顶尖人物：高境界、有超凡体系、在世
function findPowerhouses(w, threshold) {
  const thr = threshold == null ? 0.72 : threshold;
  return (w.characters || []).filter(c =>
    c.status === 'alive' && c.systemId && realmPower(w, c) >= thr
  );
}
// 人物战力综合值（境界为主，身份/军力为辅，用于左右战争与政变）
function personMight(w, c) {
  const realm = realmPower(w, c);
  const roleBonus = c.role === 'hero' ? 0.12 : c.role === 'leader' ? 0.08 : 0;
  return clamp(realm + roleBonus, 0, 1.2);
}
// 伟力影响世界：绝顶强者可左右战局、逼宫夺位、开宗立派、改易山河、威慑止戈
function exertSupernaturalInfluence(w, ctx) {
  if (!worldAllowsSupernatural(w)) return; // 科技世界不兴超凡伟力
  const powerhouses = findPowerhouses(w, 0.6);
  if (!powerhouses.length) return;
  // 每年每位伟力人物有较低概率引发一次世界级影响
  powerhouses.forEach(p => {
    if (Math.random() > 0.06) return;
    const f = getFaction(w, p.factionId);
    const ev = pick(POWER_EVENTS);
    const might = personMight(w, p);
    const realm = realmName(w, p) || '高手';
    const cause = p.name + '（' + realm + '，伟力 ' + Math.round(might * 100) + '）';
    if (ev.key === 'intervene' && f) {
      // 左右战局：给所属势力大幅加成，敌对势力受挫
      const enemies = w.factions.filter(x => x.id !== f.id && w.relations[pairKey(f.id, x.id)] === 'enemy');
      applyDelta(f, 'military', randInt(8, 18));
      applyDelta(f, 'morale', randInt(6, 14));
      applyDelta(f, 'influence', randInt(5, 12));
      if (enemies.length) { const e = pick(enemies); applyDelta(e, 'military', -randInt(8, 18)); applyDelta(e, 'morale', -randInt(4, 10)); }
      pushLifeEvent(w, p, '于战场现身，一念之间扭转战局。', { cause: '绝顶伟力介入凡俗战争', impact: f.name + '军力士气大涨' });
      pushLog(w, '伟力', cause + '出手，一场大战的走向被彻底改写。');
      addChronicle(w, { year: w.turn, title: p.name + '一念定乾坤', desc: cause + '以绝顶伟力介入战局，' + f.name + '转危为安。', category: 'war', factionIds: [f.id], characterIds: [p.id], auto: true });
      addCausality(w, { type: 'war', cause: cause + '拥有可左右战局的伟力', effect: f.name + '军力士气大涨、战局逆转', factionIds: [f.id], characterIds: [p.id] });
    } else if (ev.key === 'coup' && f) {
      // 逼宫夺位：伟力人物直接取势力之主而代之
      const old = (w.characters || []).find(c => c.id === f.rulerId);
      if (old && old.id !== p.id) {
        old.isRuler = false; pushLifeEvent(w, old, '在伟力威慑下让出权位。', { cause: cause + '逼宫', impact: '失去势力之主地位' });
      }
      p.isRuler = true; f.rulerId = p.id;
      // 高境界夺位常伴随政体更替
      if (Math.random() < 0.5) overturnRegime(w, f, cause + '以伟力逼宫，旧体制崩解');
      pushLifeEvent(w, p, '以绝顶伟力逼宫，执掌' + f.name + '。', { cause: '万千伟力于一身', impact: '成为势力之主，权力更迭' });
      pushLog(w, '伟力', cause + '以力压众，夺取' + f.name + '权柄——权力因超凡而更迭。');
      addChronicle(w, { year: w.turn, title: p.name + '以力夺位', desc: cause + '凭伟力推翻旧主，执掌' + f.name + '。', category: 'politics', factionIds: [f.id], characterIds: [p.id], auto: true });
      addCausality(w, { type: 'succession', cause: cause + '集万千伟力于一身，不甘居人下', effect: p.name + '夺取' + f.name + '权位' + (Math.random() < 0.5 ? '并引发政体更替' : ''), factionIds: [f.id], characterIds: [p.id] });
    } else if (ev.key === 'found' && f) {
      // 开宗立派：大能脱离旧势力，在无主陆地建立新势力
      const free = (w.geo || []).find(g => !g.ownerFactionId && !isWaterGeo(g));
      if (free) {
        const name = pick(NATION_PREFIX) + pick(['宗', '门', '道统', '教团', '圣殿', '仙朝']) + pick(NATION_FORM);
        const initPop = Math.max(800, Math.round(free.capacity * 0.06));
        const nf = makeFaction(name, pick(PALETTE), '超凡,传承', { population: initPop, wealth: initPop * 2, military: Math.round(initPop * 0.1), tech: 60, influence: 40, morale: 65 }, f.raceMix ? Object.assign({}, f.raceMix) : {}, { policy: '由' + p.name + '以伟力开创的超凡道统。', goal: '传道立宗', homeGeoId: free.id, systemId: p.systemId, supernatural: genSupernaturalDesc(free.name), foundedTurn: w.turn, newborn: true });
        nf.scale = inferScale(initPop); nf.regime = pickInitialRegime(w); nf.regimeTurn = w.turn;
        nf.bureaus = initialBureaus(nf.regime, w.turn); nf.regimeHistory = [{ turn: w.turn, from: '', to: nf.regime, cause: '伟力开宗' }];
        p.factionId = nf.id; p.isRuler = true; nf.rulerId = p.id;
        seedCliques(w, nf); seedSubOrgs(w, nf);
        w.factions.push(nf); w.characters.push(p);
        free.ownerFactionId = nf.id; w.mapPositions[nf.id] = { x: free.x, y: free.y };
        w.factions.forEach(o => { if (o.id !== nf.id) w.relations[pairKey(nf.id, o.id)] = 'neutral'; });
        pushLifeEvent(w, p, '脱离' + f.name + '，于「' + free.name + '」开宗立派，创立' + name + '。', { cause: '伟力足以自立', impact: '开创新势力' });
        pushLog(w, '伟力', cause + '脱离' + f.name + '，于「' + free.name + '」开创' + name + '。');
        addChronicle(w, { year: w.turn, title: name + '开宗', desc: cause + '以伟力开辟道统，新的超凡势力诞生。', category: 'politics', factionIds: [f.id, nf.id], characterIds: [p.id], auto: true });
        addCausality(w, { type: 'birth', cause: cause + '集万千伟力，不甘屈居人下', effect: '脱离' + f.name + '，创立' + name, factionIds: [f.id, nf.id], characterIds: [p.id] });
      }
    } else if (ev.key === 'terraform') {
      // 改易山河：调用地形改造
      supernaturalTerrainShift(w, Object.assign({}, ctx || {}, { forcePerson: p }));
    } else if (ev.key === 'deter' && w.factions.length >= 2) {
      // 威慑止戈：敌对势力关系暂缓，士气受威压
      const pair = [];
      w.factions.forEach((a, i) => w.factions.slice(i + 1).forEach(b => { if (w.relations[pairKey(a.id, b.id)] === 'enemy') pair.push([a, b]); }));
      if (pair.length) {
        const [a, b] = pick(pair);
        w.relations[pairKey(a.id, b.id)] = 'neutral';
        applyDelta(a, 'morale', -randInt(3, 7)); applyDelta(b, 'morale', -randInt(3, 7));
        pushLog(w, '伟力', cause + '威压四方，' + a.name + '与' + b.name + '的战事为之停歇。');
        addCausality(w, { type: 'diplomacy', cause: cause + '展现压倒性伟力', effect: a.name + '与' + b.name + '由敌对转中立、士气受挫', factionIds: [a.id, b.id], characterIds: [p.id] });
      }
    } else if (ev.key === 'ascend') {
      // 突破异动：所属势力声望大涨，世界格局震动
      if (f) {
        applyDelta(f, 'influence', randInt(8, 16)); applyDelta(f, 'morale', randInt(5, 12));
        if (Math.random() < 0.4) p.realm = clamp(Number(p.realm) + 1, 0, 20);
      }
      pushLifeEvent(w, p, '突破之际异象横空，天地为之震动。', { cause: '境界突破', impact: '声望大涨、境界提升' });
      pushLog(w, '伟力', cause + '突破之际异象横空，世界格局随之震动。');
      addChronicle(w, { year: w.turn, title: p.name + '突破异象', desc: cause + '突破引发天地异象。', category: 'culture', factionIds: f ? [f.id] : [], characterIds: [p.id], auto: true });
      addCausality(w, { type: 'system', cause: cause + '境界突破引发异象', effect: f ? f.name + '声望大涨' : '世界震动', characterIds: [p.id] });
    }
  });
}

/* ---------------- 官员机构演化：政体倾覆 / 部门增减 / 人事任免 ---------------- */
// 任命一名官员到某部门（作为人物加入人物志）
function appointOfficial(w, f, bureauKey, reason) {
  const def = BUREAUS[bureauKey];
  if (!def || !f) return null;
  const fName = f.name;
  const p = makeGeneratedPerson(w, f, {
    title: def.name + '主事',
    role: def.role,
    bureauId: bureauKey,
    tenureStart: w.turn,
    origin: pick(['贵族', '平民', '学者', '商贾', '军人', '神谕者']),
    bio: '受命执掌「' + def.name + '」，' + (reason || '因其才幹获任') + '。'
  });
  w.characters.push(p);
  pushLifeEvent(w, p, '受任为' + fName + '「' + def.name + '」主事。', { cause: reason || '机构需要', impact: '进入' + fName + '行政体系' });
  addCausality(w, { type: 'official', cause: reason || '行政机构需要', effect: p.name + '出任' + fName + '「' + def.name + '」主事', factionIds: [f.id], characterIds: [p.id] });
  return p;
}
// 政体倾覆：某势力的权力组织结构被事件推翻，换成另一体系，部门随之增减、人事更替
function overturnRegime(w, f, cause) {
  const oldKey = f.regime;
  const oldName = REGIMES[oldKey] ? REGIMES[oldKey].name : oldKey;
  const candidates = REGIME_KEYS.filter(k => k !== oldKey);
  // 倾向：混乱/战败更易走向军管或部族，安定富足走向共和/官僚
  const newKey = pick(candidates);
  const newName = REGIMES[newKey].name;
  const oldBureaus = (f.bureaus || []).filter(b => b.status === 'active');
  const newKeys = REGIMES[newKey].bureaus;
  // 部门变动：消失的部门标记废止，新增的部门设立
  const abolished = oldBureaus.filter(b => newKeys.indexOf(b.key) < 0);
  const existingKeys = oldBureaus.map(b => b.key);
  const added = newKeys.filter(k => existingKeys.indexOf(k) < 0);
  // 旧部门主事：或被清算，或转而待命
  abolished.forEach(b => {
    const head = bureauHead(w, f, b.key);
    if (head) {
      if (Math.random() < 0.5) {
        killPerson(w, head, '政变中失势');
        pushLifeEvent(w, head, '因' + oldName + '倾覆，所掌「' + BUREAUS[b.key].name + '」被裁撤。', { cause: cause, impact: '部门裁撤，本人遇害' });
      } else {
        head.bureauId = ''; head.tenureEnd = w.turn;
        pushLifeEvent(w, head, '因' + oldName + '倾覆去职，赋闲待命。', { cause: cause, impact: '失去「' + BUREAUS[b.key].name + '」职位' });
      }
    }
    b.status = 'abolished';
    b.abolishedTurn = w.turn;
  });
  // 应用新部门
  f.bureaus = (f.bureaus || []).map(b => {
    if (newKeys.indexOf(b.key) >= 0 && b.status === 'abolished') return { key: b.key, foundedTurn: w.turn, status: 'active' };
    return b;
  });
  added.forEach(k => {
    if (!f.bureaus.some(b => b.key === k)) f.bureaus.push({ key: k, foundedTurn: w.turn, status: 'active' });
  });
  // 新部门任命官员
  added.forEach(k => {
    if (Math.random() < 0.85) appointOfficial(w, f, k, newName + '新设「' + BUREAUS[k].name + '」');
  });
  // 更新政体
  f.regime = newKey;
  f.regimeTurn = w.turn;
  f.regimeHistory = f.regimeHistory || [];
  const hist = { turn: w.turn, from: oldName, to: newName, cause: cause, abolished: abolished.map(b => BUREAUS[b.key].name), added: added.map(k => BUREAUS[k].name) };
  f.regimeHistory.push(hist);
  const detail = '因「' + cause + '」，' + f.name + '的' + oldName + '倾覆，改行' + newName + '。' +
    (abolished.length ? '裁撤' + abolished.map(b => BUREAUS[b.key].name).join('、') + '；' : '') +
    (added.length ? '新设' + added.map(k => BUREAUS[k].name).join('、') + '。' : '部门大体沿袭。');
  pushLog(w, '政变', detail);
  addChronicle(w, { year: w.turn, title: f.name + '政体倾覆', desc: detail, category: 'politics', factionIds: [f.id], auto: true });
  addCausality(w, { type: 'regime', cause: cause, effect: f.name + '由' + oldName + '倾覆为' + newName + '，' + (abolished.length ? '裁撤' + abolished.length + ' 部' : '') + (added.length ? '新增' + added.length + ' 部' : ''), factionIds: [f.id] });
  // 势力之主及要人的传记留痕
  const ruler = (w.characters || []).find(c => c.id === f.rulerId);
  if (ruler) pushLifeEvent(w, ruler, '治下发生政体倾覆，' + oldName + '改为' + newName + '。', { cause: cause, impact: '统治权威受冲击' });
}
// 机构随时间的自然演化：新增部门、裁撤冗署、政体在重大危机下倾覆
function evolveInstitutions(w, ctx) {
  (w.factions || []).forEach(f => {
    f.bureaus = f.bureaus || [];
    const active = f.bureaus.filter(b => b.status === 'active');
    // 1) 人口/财富壮大后，有机会增设新部门（含任命官员）
    const missing = BUREAU_KEYS.filter(k => !active.some(b => b.key === k));
    const prosperous = (Number(f.population) || 0) > 80000 && (Number(f.wealth) || 0) > 120000;
    if (prosperous && missing.length && Math.random() < 0.05) {
      const k = pick(missing);
      f.bureaus.push({ key: k, foundedTurn: w.turn, status: 'active' });
      if (Math.random() < 0.8) appointOfficial(w, f, k, f.name + '事务日繁，需专设机构');
      pushLog(w, '机构', f.name + '新设「' + BUREAUS[k].name + '」部门。');
      addChronicle(w, { year: w.turn, title: f.name + '增设「' + BUREAUS[k].name + '」', desc: BUREAUS[k].desc + '。因政务增长而新设。', category: 'politics', factionIds: [f.id], auto: true });
      addCausality(w, { type: 'bureau', cause: f.name + '人口达' + fmtNum(f.population) + '、财富达' + fmtWealth(f.wealth, baseCurrency(w.culture).symbol) + '，政务繁杂', effect: '新设「' + BUREAUS[k].name + '」部门', factionIds: [f.id] });
    }
    // 2) 承平日久 + 低士气 + 高混乱，政体可能在某事件后倾覆
    const regimeAge = w.turn - (Number(f.regimeTurn) || 0);
    const crisis = ctx && (ctx.chaos > 0.25 || (Number(f.morale) || 0) < 30);
    if (regimeAge >= 8 && crisis && Math.random() < 0.035) {
      const cause = (Number(f.morale) || 0) < 30 ? '民心离散、士气崩溃引发' : '持续动荡与统治危机引发';
      overturnRegime(w, f, cause + '政变');
    }
  });
}

// 世界设定渐变：环境基调随时间缓慢漂移，并由重大事件推动格局/气氛/逻辑转变
function evolveWorldSetting(w, ctx) {
  const env = w.env;
  // 缓慢随机漂移（每年 ±1），保持在大方向附近
  const drift = (v) => clamp(Math.round(v + (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.3 ? 1 : 0)), 0, 100);
  if (Math.random() < 0.5) env.resources = drift(env.resources);
  if (Math.random() < 0.4) env.information = drift(env.information);
  // 长期高压/丰收会改变气氛
  if (ctx && ctx.chaos > 0.5 && Math.random() < 0.06 && w.culture.atmosphere !== 'grim') {
    const from = ATMOSPHERES[w.culture.atmosphere] ? ATMOSPHERES[w.culture.atmosphere].name : '';
    w.culture.atmosphere = 'grim';
    pushLog(w, '演化', '长年动荡使世界气氛由「' + from + '」转为「肃杀」。');
    addChronicle(w, { year: w.turn, title: '世风转为肃杀', desc: '持续的冲突与不安改变了世界的气氛。', category: 'culture', auto: true });
    addCausality(w, { type: 'other', cause: '长期高冲突、低秩序（混乱指数 ' + ctx.chaos.toFixed(2) + '）', effect: '世界气氛转为「肃杀」' });
  }
  if (ctx && ctx.rf > 0.5 && Math.random() < 0.05 && w.culture.atmosphere !== 'hopeful') {
    const from = ATMOSPHERES[w.culture.atmosphere] ? ATMOSPHERES[w.culture.atmosphere].name : '';
    w.culture.atmosphere = 'hopeful';
    pushLog(w, '演化', '连年丰足使世界气氛由「' + from + '」转为「希望」。');
    addCausality(w, { type: 'other', cause: '长期资源丰足（资源指数 ' + ctx.rf.toFixed(2) + '）', effect: '世界气氛转为「希望」' });
  }
}

/* ---------------- v7：货币膨胀引擎 ---------------- */
// 每种货币独立演化：通胀率随发行量/经济漂移，价格指数累积上涨，购买力下降
function evolveCurrencies(w) {
  const list = (w.culture && w.culture.currencies) || [];
  list.forEach(c => {
    // 发行量随人口与经济缓慢增长；超发会推高通胀，但通胀率会向温和中枢回归（避免失控）
    const overIssue = clamp((Number(c.supply) || 0) / 5000000 - 0.5, -0.5, 3);
    const current = Number(c.inflation) || 0;
    const meanRevert = current > 25 ? -1 : current < 8 ? 1 : 0; // 通胀向温和中枢（8~25）回归
    const drift = randInt(-1, 1) + meanRevert + (overIssue > 0.8 ? 1 : 0);
    c.inflation = clamp(Math.round(current + drift), 0, 100);
    // 价格指数：按通胀率的温和比例上涨（通胀 20 → 每年约 +2.4% 物价）
    const rate = (Number(c.inflation) || 0) / 100 * 0.12;
    c.priceIndex = Math.max(1, Math.round((Number(c.priceIndex) || 100) * (1 + rate) * 10) / 10);
    // 购买力与价格指数反向（对数尺度，避免快速归零）
    c.value = clamp(Math.round(100 - Math.log10(Math.max(1, c.priceIndex / 100)) * 45), 0, 100);
    c.supply = Math.max(0, Math.round((Number(c.supply) || 0) * (1 + (Number(c.inflation) || 0) / 100 * 0.03)));
    c.history = c.history || [];
    c.history.push({ turn: w.turn, priceIndex: Math.round(c.priceIndex * 10) / 10, inflation: c.inflation });
    if (c.history.length > 60) c.history.shift();
    // 恶性通胀事件（价格指数翻倍且通胀高）
    if (c.priceIndex >= 200 && c.inflation >= 60 && Math.random() < 0.12) {
      pushLog(w, '通胀', c.name + '价格指数已达 ' + Math.round(c.priceIndex) + '，恶性通胀动摇市场信心。');
      addChronicle(w, { year: w.turn, title: c.name + '恶性通胀', desc: c.name + '物价指数突破 ' + Math.round(c.priceIndex) + '，通胀率 ' + c.inflation + '%。', category: 'politics', auto: true });
      addCausality(w, { type: 'other', cause: c.name + '长期超发、通胀率 ' + c.inflation + '%', effect: '价格指数升至 ' + Math.round(c.priceIndex) + '，购买力跌至 ' + c.value });
    }
  });
}

/* ---- v8：分级汇报生成（世界按年 / 国家按月·日 / 地区城市乡村按日） ---- */
function recentLogText(w, n) {
  const logs = (w.logs || []).slice(-Math.max(1, n || 6));
  return logs.length ? logs.map(l => '【' + l.type + '】' + l.text).join('；') : '本期内无重大记事。';
}
function evolveLocalPowersDaily(w, ctx) {
  const morale = (w.factions || []).reduce((s, f) => s + (Number(f.morale) || 0), 0) / Math.max(1, w.factions.length);
  (w.localPowers || []).forEach(p => {
    if (p.status === 'defunct') return;
    const f = getFaction(w, p.factionId);
    const gm = f ? (Number(f.morale) || 50) : 50;
    p.influence = clamp(Math.round((Number(p.influence) || 20) + randInt(-2, 2)), 0, 100);
    p.loyalty = clamp(Math.round((Number(p.loyalty) || 50) + (gm - 50) / 40 + randInt(-1, 1)), 0, 100);
    p.population = Math.max(100, Math.round((Number(p.population) || 1000) * (1 + (randInt(-2, 3) / 1000))));
    p.military = Math.max(0, Math.round((Number(p.military) || 100) * (1 + (randInt(-2, 3) / 1000))));
    p.lastTurn = w.turn;
    // 低忠诚 + 高影响力：地方势力可能举兵自立（极小概率按日触发）
    if (p.loyalty < 35 && p.influence > 60 && Math.random() < 0.002) {
      const g = (w.geo || []).find(x => x.id === p.geoId);
      const old = f;
      p.loyalty = randInt(20, 40);
      p.status = 'active';
      pushLog(w, '内乱', (g ? g.name : '地方') + '的' + p.name + '举兵自立，脱离' + (old ? old.name : '旧主') + '节制。');
      addCausality(w, { type: 'regime', cause: p.name + '长期忠诚低下且影响力膨胀（' + p.influence + '）', effect: '「' + (g ? g.name : '地方') + '」的地方势力举兵自立', factionIds: old ? [old.id] : [] });
      addReport(w, { level: 'region', entityId: p.geoId, entityName: g ? g.name : '地方', category: 'politics', title: p.name + '举兵自立', detail: '地方势力' + p.name + '因长期不满而脱离旧主。', cause: '忠诚 ' + p.loyalty + '、影响力 ' + p.influence, impact: '王国内部出现割据势力，地方局势恶化。', factionIds: old ? [old.id] : [] });
    }
  });
}
function recordTieredReports(w, ctx) {
  const unit = ctx.unit;
  const crossYear = !!ctx.crossYear;
  const crossMonth = !!ctx.crossMonth;
  const daily = unit === 'day' || crossMonth || crossYear;
  const lastLogs = recentLogText(w, 8);

  // 世界层级：每年一份总报
  if (crossYear) {
    const warCount = (w.logs || []).filter(l => l.turn === w.turn && l.type === '冲突').length;
    const terrCount = (w.geo || []).filter(g => g.ownerFactionId).length;
    addReport(w, {
      level: 'world', category: 'politics', title: '第' + w.turn + '年 · 世界局势总报',
      detail: '共 ' + w.factions.length + ' 个势力、' + (w.geo || []).length + ' 块地形，其中 ' + terrCount + ' 块有归属；本年边境冲突 ' + warCount + ' 起。' + lastLogs,
      cause: '上一年格局、环境规则与各国方针共同作用',
      impact: '版图、势力强弱与地方势力忠诚在本年度发生累积变化。'
    });
  }

  // 国家层级：每月一份月报
  if (crossMonth || unit === 'month') {
    w.factions.forEach(f => {
      const d = (w.lastDeltas || {})[f.id] || {};
      const terr = (w.geo || []).filter(g => g.ownerFactionId === f.id).length;
      const locals = (w.localPowers || []).filter(p => p.factionId === f.id && p.status !== 'defunct');
      const avgLoy = locals.length ? Math.round(locals.reduce((s, p) => s + Number(p.loyalty || 0), 0) / locals.length) : 0;
      addReport(w, {
        level: 'nation', entityId: f.id, entityName: f.name, category: 'diplomacy',
        title: f.name + ' · ' + w.month + '月国情月报',
        detail: '领地 ' + terr + ' 块，人口 ' + fmtNum(f.population) + '（' + (d.population >= 0 ? '+' : '') + (d.population || 0) + '），军力 ' + fmtNum(f.military) + '，财富 ' + fmtNum(f.wealth) + '；地方势力 ' + locals.length + ' 个，平均忠诚 ' + avgLoy + '。' + lastLogs,
        cause: '本月方针执行、贸易/战争与领地产出',
        impact: '国力相对变化将影响下月外交与边境攻守。',
        factionIds: [f.id]
      });
    });
  }

  // 国家 / 地区 / 城市 / 乡村层级：按日汇报
  if (daily) {
    if (unit === 'day') evolveLocalPowersDaily(w, ctx);
    w.factions.forEach(f => {
      const d = (w.lastDeltas || {})[f.id] || {};
      addReport(w, {
        level: 'nation', entityId: f.id, entityName: f.name, category: 'other',
        title: f.name + ' · ' + reportStamp(w) + '日报',
        detail: '都城固定于「' + ((w.geo || []).find(g => g.id === (f.capitalGeoId || f.homeGeoId)) || {}).name + '」；人口 ' + fmtNum(f.population) + '、军力 ' + fmtNum(f.military) + '、士气 ' + Math.round(f.morale) + '；当日人口' + (d.population >= 0 ? '增' : '减') + Math.abs(d.population || 0).toFixed(1) + '。',
        cause: '当日环境、政策与边境态势',
        impact: '为月度国情与世界年总报累积依据。',
        factionIds: [f.id]
      });
    });
    (w.geo || []).forEach(g => {
      const owner = getFaction(w, g.ownerFactionId);
      const locals = localPowerOfGeo(w, g.id);
      const avgLoy = locals.length ? Math.round(locals.reduce((s, p) => s + Number(p.loyalty || 0), 0) / locals.length) : 0;
      addReport(w, {
        level: 'region', entityId: g.id, entityName: g.name, category: 'other',
        title: g.name + ' · 地区日报',
        detail: '归属：' + (owner ? owner.name : '无主') + '；地形：' + (GEO_TYPES[g.type] || GEO_TYPES.continent).name + '；地方势力 ' + locals.length + ' 个（平均忠诚 ' + avgLoy + '）；聚落 ' + (g.settlements || []).length + ' 处。',
        cause: '当地地形、归属与地方势力博弈',
        impact: '边境地区的地方忠诚决定开城或死守。',
        factionIds: owner ? [owner.id] : []
      });
      (g.settlements || []).forEach(s => {
        const lp = (w.localPowers || []).find(p => p.id === s.localPowerId);
        const sf = getFaction(w, s.factionId);
        addReport(w, {
          level: s.type, entityId: s.id, entityName: s.name, category: 'economy',
          title: s.name + ' · ' + (SETTLEMENT_TYPES[s.type] || SETTLEMENT_TYPES.village).name + '日报',
          detail: '人口 ' + fmtNum(s.population) + '，辖属 ' + (sf ? sf.name : '无主') + '，地方势力 ' + (lp ? lp.name : '无') + '。市集、赋税与治安按日运转。',
          cause: '地区归属 ' + (owner ? owner.name : '无主') + '，地方势力 ' + (lp ? lp.name : '无') + ' 治理',
          impact: '聚落产出汇入地区与王国，是国力的基层来源。',
          factionIds: sf ? [sf.id] : []
        });
      });
    });
  }
  w.reportCursor = { turn: w.turn, month: w.month, day: w.day };
}

function simulateStep(w, opts) {
  opts = opts || {};
  const unit = TIME_UNITS[opts.unit] ? opts.unit : (w.timeUnit || 'year');
  const scale = unit === 'year' ? 1 : unit === 'month' ? 1 / 12 : 1 / 360;
  simScale = scale;
  const prevDate = { turn: Number(w.turn) || 0, month: Number(w.month) || 1, day: Number(w.day) || 1 };
  // 推进日历：年/月/天；crossYear 表示本次是否跨年（年度大事件只在跨年时执行）
  let crossYear = false;
  if (unit === 'year') {
    w.turn += 1; w.month = 1; w.day = 1; crossYear = true;
  } else if (unit === 'month') {
    w.day = 1; w.month += 1;
    if (w.month > 12) { w.month = 1; w.turn += 1; crossYear = true; }
  } else {
    w.day += 1;
    if (w.day > 30) { w.day = 1; w.month += 1; }
    if (w.month > 12) { w.month = 1; w.turn += 1; }
    crossYear = (w.month === 1 && w.day === 1);
  }
  const env = w.env;
  const mods = computeMods(w);
  const rf = (env.resources + mods.resources * 30 - 50) / 50;
  const stab = (env.order + mods.stability * 30 - 50) / 50;
  const chaos = -stab;
  const tf = (env.tech + mods.tech * 30 - 50) / 50;
  const cf = ((100 - env.order) + mods.conflict * 30 - 50) / 50;
  const pf = (env.population + mods.population * 30 - 50) / 50;
  const hf = (env.harshness - 50) / 50;
  const info = (env.information - 50) / 50;

  const culture = w.culture || defaultCulture();
  const cur = culture.currency;
  const cv = (cur.value - 50) / 50;
  const structure = STRUCTURES[culture.structure] || STRUCTURES.multipolar;
  const atmosphere = ATMOSPHERES[culture.atmosphere] || ATMOSPHERES.tense;
  const logic = LOGICS[culture.logic] || LOGICS.power;
  const weights = logic.weights;

  const beforeAll = {};
  w.factions.forEach(f => {
    beforeAll[f.id] = {};
    ATTRS.forEach(a => { beforeAll[f.id][a.key] = f[a.key]; });
  });

  // 领地规模带来的产出加成（占领地区越多，人口承载与财富产出越高）
  const territoryBonus = f => {
    const n = (w.geo || []).filter(g => g.ownerFactionId === f.id).length;
    return n > 0 ? 1 + Math.min(n - 1, 6) * 0.12 : 0.7; // 无领地者增长受限
  };
  // v14：领地人口承载上限——所有领地 capacity 之和；人口软上限为承载的 1.35 倍。
  // 人口接近上限时增长受抑制（并由开拓逻辑向外延伸），杜绝人口无限复利膨胀。
  const landCapacity = f => {
    const total = (w.geo || []).reduce((s, g) => s + (g.ownerFactionId === f.id ? (Number(g.capacity) || 0) : 0), 0);
    return total > 0 ? total : GEO_CAPACITY_DEFAULT; // 无领地者给一个基础承载，避免除零
  };
  const capPopulation = f => Math.max(200, Math.round(landCapacity(f) * 1.35));

  w.factions.forEach(f => {
    const rb = raceBonuses(w, f);
    const tb = traitBonuses(w, f);
    const pb = personBonuses(w, f);
    const pm = policyModifiers(w, f);
    const gm = key => 1 + (rb[key] || 0) * 0.12;
    const tbScale = territoryBonus(f);
    const mIdx = milIdx(f), wIdx = wealthIdx(f), pIdx = popIdx(f);

    // 人口：按当前人口的比例增减（年增长率，受领地承载约束）
    const popCap = capPopulation(f);
    const popLoad = clamp((Number(f.population) || 0) / popCap, 0, 1.6);
    const crowdDrag = popLoad > 0.75 ? (popLoad - 0.75) * 28 : 0; // 接近承载时增长显著衰减
    applyDelta(f, 'population', ((rf * 1.6 + f.morale / 45 - pf * 2 - hf * 2 - crowdDrag - (pIdx > 88 ? (pIdx - 88) * 0.4 : 0) + randInt(-1, 2)) * gm('population') + tb.population + pb.population + pm.population) * tbScale);
    // 硬上限：人口不得超过承载 1.35 倍（多出的人口由开拓新地形消化）
    if ((Number(f.population) || 0) > popCap) f.population = popCap;
    clampMilitary(f); // 人口变化后同步约束军力
    clampTreasury(f); // v14：人口变化后同步约束国库（超额转民间）
    // 财富：按当前财富的比例增减，军力规模形成军费负担
    applyDelta(f, 'wealth', ((rf * 3.2 + tf * 1.2 + info * 0.8 - pf * 1.6 - mIdx / 24 + randInt(-2, 2)) * gm('wealth') + tb.wealth + pb.wealth + pm.wealth) * tbScale);
    applyDelta(f, 'tech', (tf * 2.2 + wIdx / 45 + info * 1.2 - 1 + randInt(-1, 2) + logic.tech) * gm('tech') + tb.tech + pb.tech + pm.tech);
    applyDelta(f, 'morale', (rf * 2 - hf * 2 + stab * 1.5 - pf * 0.8 + randInt(-2, 2)) * gm('morale') + tb.morale + pb.morale + pm.morale + atmosphere.morale + logic.morale + structure.morale);
    applyDelta(f, 'military', (wIdx / 35 - 1.2 + tf * 0.5 + randInt(-1, 1)) * gm('military') + tb.military + pb.military + pm.military);
    applyDelta(f, 'influence',
      ((wIdx / 55 * weights.wealth * (1 + cv * 0.4) +
       mIdx / 55 * weights.military +
       f.tech / 45 * weights.tech +
       f.morale / 55 * weights.morale +
       pIdx / 60 * weights.population) * 0.8 - 1.4 + randInt(-1, 1)) * gm('influence') + tb.influence + pb.influence + pm.influence);
  });

  // 货币通胀与格局修正（v7：所有货币独立演化价格指数；通胀侵蚀按当前时间粒度缩放）
  if (crossYear) evolveCurrencies(w);
  const erosion = ((cur.inflation || 0) / 100) * 1.6;
  w.factions.forEach(f => {
    applyDelta(f, 'wealth', -erosion + structure.wealth);
    clampTreasury(f); // v14：财富变动后再次约束国库，超额转民间
    if (cur.inflation > 60) applyDelta(f, 'morale', -0.6);
  });
  if (structure.leader && w.factions.length) {
    const leader = w.factions.reduce((a, b) => (b.influence > a.influence ? b : a), w.factions[0]);
    applyDelta(leader, 'influence', structure.leader);
  }
  if (cur.inflation > 60 && Math.random() < 0.25 * scale) {
    pushLog(w, '情报', cur.name + '持续贬值，市场信心受挫，各势力财富被通胀侵蚀。');
  }

  // 外交与冲突（数量级用相对指数计算战力）
  for (let i = 0; i < w.factions.length; i++) {
    for (let j = i + 1; j < w.factions.length; j++) {
      const a = w.factions[i], b = w.factions[j];
      const k = pairKey(a.id, b.id);
      const rel = w.relations[k] || 'neutral';
      if (rel === 'ally') {
        const trade = 1.1 + structure.diplomacy * 2;
        applyDelta(a, 'wealth', trade); applyDelta(b, 'wealth', trade);
        applyDelta(a, 'morale', 0.5); applyDelta(b, 'morale', 0.5);
      } else if (rel === 'enemy') {
        // v8：只有接壤边界才会开战；隔海/隔国没有共同边界时仅维持敌对外交
        const borders = borderGeoPairs(w, a, b);
        if (!borders.length) {
          if (Math.random() < 0.02 * scale) {
            pushLog(w, '外交', a.name + '与' + b.name + '虽为敌国，但领土并不接壤，未能爆发地面战争。');
          }
          continue;
        }
        const prob = clamp(
          0.10 + Math.max(0, chaos) * 0.32 + Math.max(0, cf) * 0.18
          + (traitHas(a, '好战') || traitHas(b, '好战') ? 0.12 : 0) - (env.order / 100) * 0.1
          + structure.conflict + atmosphere.conflict + logic.conflict,
          0, 0.9
        );
        if (Math.random() < prob * scale) {
          const powerA = milIdx(a) * 0.6 + a.tech * 0.25 + a.morale * 0.15 + Math.random() * 10;
          const powerB = milIdx(b) * 0.6 + b.tech * 0.25 + b.morale * 0.15 + Math.random() * 10;
          const winner = powerA >= powerB ? a : b;
          const loser = powerA >= powerB ? b : a;
          // 在真实接壤的一对地区上交战：胜方从败方相邻的边界地区推进
          const front = pick(borders);
          const targetGeo = front[0].ownerFactionId === loser.id ? front[0] : front[1];
          const defendGeo = front[0].ownerFactionId === winner.id ? front[0] : front[1];
          const localDef = localPowerOfGeo(w, targetGeo.id);
          const weakGate = localDef.some(p => p.loyalty < 45) && Math.random() < 0.3;
          applyDelta(winner, 'influence', randInt(3, 7));
          applyDelta(winner, 'wealth', randInt(2, 5));
          applyDelta(winner, 'morale', 2);
          applyDelta(loser, 'military', -randInt(8, 20));
          applyDelta(loser, 'population', -randInt(3, 9));
          applyDelta(loser, 'morale', -randInt(5, 10));
          applyDelta(loser, 'wealth', -randInt(2, 6));
          const detail = weakGate ? '地方势力开城迎敌' : '边境军团正面交锋';
          if (Math.random() < (weakGate ? 0.62 : 0.35)) {
            transferTerritory(w, winner, loser, targetGeo, '「' + defendGeo.name + '」—「' + targetGeo.name + '」边界战');
          } else {
            pushLog(w, '冲突', winner.name + '自「' + defendGeo.name + '」出击，在「' + targetGeo.name + '」边境击退' + loser.name + '（' + detail + '）。');
            addReport(w, { level: 'region', entityId: targetGeo.id, entityName: targetGeo.name, category: 'war', title: '边境交锋：' + targetGeo.name, detail: winner.name + '军自' + defendGeo.name + '方向进攻，' + loser.name + '守军据边界抵抗。', cause: '两国接壤边界长期敌对，' + detail, impact: loser.name + '损失军力与人口，边境局势更趋紧张。', factionIds: [winner.id, loser.id] });
          }
        }
      }
      // 关系漂移
      if (Math.random() < (0.025 + Math.max(0, chaos) * 0.06 + structure.diplomacy * 0.02) * scale) {
        const next = pick(['ally', 'neutral', 'enemy']);
        if (next !== rel) {
          w.relations[k] = next;
          pushLog(w, '外交', a.name + '与' + b.name + '的关系变为' + ({ ally: '同盟', neutral: '中立', enemy: '敌对' }[next]) + '。');
        }
      }
    }
  }

  // 随机事件（含背叛/骗局/计谋阴谋）——概率按时间粒度缩放
  if (Math.random() < (0.15 + (env.eventRate / 100) * 0.7) * scale) {
    generateEvent(w, { rf, stab, chaos, tf, cf, pf, hf, info });
  }
  // 阴谋事件：背叛 / 骗局 / 计谋（乱世与紧张气氛更高发）
  const schemeChance = clamp(0.08 + Math.max(0, chaos) * 0.18 + (atmosphere.bias === 'eerie' || atmosphere.bias === 'chaos' ? 0.12 : 0), 0, 0.5);
  if (Math.random() < schemeChance * scale) generateSchemeEvent(w, { rf, stab, chaos, tf, cf, pf, hf, info });

  // ---- 年度大事件：仅在跨年时执行，且此时 simScale 归一为 1（年度事件不被小粒度缩放）----
  if (crossYear) {
    const prevScale = simScale; simScale = 1;
    // 新生势力兴衰（新兴期崛起或早夭）
    resolveNewbornRiseFall(w);
    // 灭国与新势力诞生
    resolveExtinctionAndBirth(w);
    // 确保每个势力都有在世之主（人物死亡/背叛后继位）
    w.factions.forEach(f => ensureRuler(w, f));
    // 人物年龄增长与自然死亡（含境界影响寿命）
    agePeople(w);
    // 推演中持续诞生新人物
    spawnPeople(w);
    // 动态开拓新地区 / 发现新星球
    spawnGeo(w);
    spawnPlanet(w);
    // v6：势力规模随人口变化 + 附庸脱离/吞并演化
    updateFactionScales(w);
    // v7：派系内部争斗（理念冲突 / 内斗 / 夺位 / 政体倾覆）
    evolveCliques(w, { rf, stab, chaos, tf, cf, pf, hf, info });
    // 官员机构演化（政体倾覆 / 部门增减 / 人事任免）
    evolveInstitutions(w, { rf, stab, chaos, tf, cf, pf, hf, info });
    // 世界设定渐变 + 体系自然生灭（依原始设定，科技世界不兴超凡）
    evolveWorldSetting(w, { rf, stab, chaos, tf, cf, pf, hf, info });
    evolveWorldSystems(w);
    // v6：超凡力量（科技世界则为巨型工程）改造地形，山川湖海随之变迁
    supernaturalTerrainShift(w, { rf, stab, chaos, tf, cf, pf, hf, info });
    // v7：万千伟力于一身者影响世界格局与权力更迭
    exertSupernaturalInfluence(w, { rf, stab, chaos, tf, cf, pf, hf, info });
    simScale = prevScale;
  }

  w.lastDeltas = {};
  w.factions.forEach(f => {
    const delta = {};
    ATTRS.forEach(a => { delta[a.key] = f[a.key] - (beforeAll[f.id] ? beforeAll[f.id][a.key] : f[a.key]); });
    w.lastDeltas[f.id] = delta;
  });

  // 趋势历史按年记录（跨年时），避免按天/月推进刷屏
  if (crossYear) {
    const values = {};
    w.factions.forEach(f => {
      values[f.id] = {};
      ATTRS.forEach(a => { values[f.id][a.key] = f[a.key]; });
    });
    w.history.push({ turn: w.turn, values: values });
    if (w.history.length > 300) w.history.shift();
    // v12：跨年时有学识的角色可能把人物生平/时局/修行心得写成典籍
    maybeAutoWriteBooks(w, { crossYear: true });
    // v13：角色在推演中主动研读典籍，知识得以流转
    maybeAutoReadBooks(w, { crossYear: true });
  }

  const chronicleMap = { '冲突': 'war', '外交': 'diplomacy', '突破': 'tech', '灾变': 'disaster', '内乱': 'politics', '发展': 'politics', '人物': 'person', '灭国': 'war', '新生': 'politics', '背叛': 'politics', '骗局': 'politics', '计谋': 'politics', '新兴': 'politics', '覆灭': 'war', '开拓': 'politics', '诸天': 'tech', '异象': 'disaster', '设定': 'culture' };
  w.logs.filter(l => l.turn === w.turn && chronicleMap[l.type]).forEach(l => {
    addChronicle(w, {
      year: w.turn, title: l.text.length > 18 ? l.text.slice(0, 18) + '…' : l.text,
      desc: l.text, category: chronicleMap[l.type], auto: true
    });
  });

  // v8：分级事件汇报——世界按年、国家按月/日、地区城市乡村按日
  recordTieredReports(w, {
    unit: unit,
    crossYear: crossYear,
    crossMonth: prevDate.turn !== w.turn || prevDate.month !== w.month
  });
  // v14：步骤末统一约束——任何事件/经济战造成的国库超额与军力超限在此收口
  w.factions.forEach(f => { clampMilitary(f); clampTreasury(f); });
}
/* ---------------- 自动推演控制 ---------------- */
function tickMs() {
  const speed = Number(document.getElementById('speedSelect').value) || 1;
  return Math.max(80, Math.round(1000 / speed));
}
let _liveTick = 0;
function renderLive() {
  // 自动推演时只刷新必要面板，避免打断正在进行的规则/势力编辑
  _liveTick++;
  renderWorldList();
  renderHeader();
  renderOverview();
  renderHistory();
  // v15：重面板降频——人物志卡片多、HTML 大，推演时每 5 步才重绘一次
  if (activeTab === 'characters' && (_liveTick % 5 === 0 || !isPlaying)) renderCharacters();
  if (activeTab === 'factionsInner') renderCliques();
  if (activeTab === 'chronicle') renderChronicle();
  if (activeTab === 'books') renderBooks();
  if (activeTab === 'reports') renderReports();
  if (activeTab === 'causality') renderCausality();
  if (activeTab === 'institutions') renderInstitutions();
  if (sandboxView === '2d') renderSandbox2D();
  else if (sandboxView === '3d') updateSandbox3D();
}
// v7：按当前世界的时间单位推进一步（年/月/天）
function advanceOneStep(w) {
  const target = w || getWorld();
  simulateStep(target, { unit: target.timeUnit || 'year' });
  saveState({ throttle: true }); // 自动推演节流写盘，避免每步全量序列化
  renderLive();
}
// 兼容旧调用：推演一步（按世界当前单位）
function advanceOneYear() { advanceOneStep(getWorld()); }
// 连续推演 N 步（按世界当前单位）
function advanceNSteps(n) {
  const w = getWorld();
  for (let i = 0; i < n; i++) simulateStep(w, { unit: w.timeUnit || 'year' });
  saveState();
  renderLive();
}
function updatePlayButton() {
  const btn = document.getElementById('playBtn');
  if (!btn) return;
  btn.textContent = isPlaying ? '暂停推演' : '开始推演';
  btn.classList.toggle('btn-primary', !isPlaying);
}
function restartPlayTimer() {
  if (playTimer) clearInterval(playTimer);
  playTimer = setInterval(() => advanceOneStep(getWorld()), tickMs());
}
function startPlay() {
  if (isPlaying) return;
  isPlaying = true;
  updatePlayButton();
  restartPlayTimer();
}
function stopPlay() {
  isPlaying = false;
  if (playTimer) clearInterval(playTimer);
  playTimer = null;
  saveState(); // 暂停时强制落盘，补上节流期间跳过的最新进度
  updatePlayButton();
}

/* ---------------- 文档导入 · 智能识别 ---------------- */
const ATTR_ALIASES = {
  population: ['人口', '人口数', '人口规模', '人口总量', '居民', '人丁', 'population', 'pop'],
  wealth: ['财富', '财力', '金钱', '资产', '经济', '财政', '黄金', ' Treasury', 'wealth', 'gold', 'coin', 'money'],
  military: ['军力', '军事', '兵力', '武力', '军队', '战力', '军备', '武装', '战斗力', 'military', 'army', 'force'],
  tech: ['科技', '技术', '魔法', '学术', '研究', '文明', '工艺', 'knowledge', 'tech', 'technology', 'magic'],
  influence: ['影响力', '声望', '威望', '影响', '地位', '名望', 'influence', 'renown', 'prestige'],
  morale: ['士气', '民心', '忠诚', '凝聚力', '意志', 'morale', 'spirit', 'loyalty']
};

// 自然语言程度词 → 数值（用于"科技发达""军力强悍"这类描述）
const DEGREE_WORDS = {
 极高: 92, 极强: 92, 顶尖: 90, 登峰造极: 95, 卓越: 85, 发达: 82, 昌盛: 82, 强悍: 85,
 强大: 80, 雄厚: 82, 繁荣: 80, 领先: 82, 兴旺: 80, 高超: 82, 精湛: 80, 先进: 84,
 众多: 78, 稠密: 76, 鼎盛: 88, 庞大: 80, 充沛: 78, 充足: 75, 高涨: 82, 昂扬: 84,
 较高: 70, 良好: 68, 不错: 65, 尚可: 58, 中等: 55, 一般: 50, 普通: 50, 平庸: 45,
 低下: 32, 落后: 30, 薄弱: 30, 衰弱: 28, 匮乏: 25, 贫瘠: 25, 贫穷: 25, 贫困: 25,
 稀少: 30, 低迷: 30, 低落: 30, 涣散: 25, 崩溃: 12, 毁灭: 10, 空虚: 20, 衰败: 25, 荒芜: 20
};
// 程度修饰前缀
const DEGREE_PREFIX = { 非常: 1.15, 极其: 1.2, 极为: 1.2, 十分: 1.12, 相当: 1.08, 略: 0.85, 稍: 0.85, 较为: 0.95, 有点: 0.8 };

// 从描述性文字推断某属性的大致数值
function inferAttrFromDescription(text, attrKey) {
  const aliases = ATTR_ALIASES[attrKey];
  let best = null;
  // 模式：属性词 + 程度词，如"科技发达""军力强悍""经济繁荣"
  for (const alias of aliases) {
    const idx = text.indexOf(alias);
    if (idx < 0) continue;
    const after = text.slice(idx + alias.length, idx + alias.length + 6);
    for (const word of Object.keys(DEGREE_WORDS)) {
      if (after.indexOf(word) >= 0) {
        let v = DEGREE_WORDS[word];
        const before = text.slice(Math.max(0, idx - 3), idx);
        for (const p of Object.keys(DEGREE_PREFIX)) if (before.indexOf(p) >= 0) v *= DEGREE_PREFIX[p];
        if (best === null || Math.abs(v - 50) > Math.abs(best - 50)) best = v;
      }
    }
  }
  return best === null ? null : clamp(Math.round(best), 0, 100);
}
const STRUCTURE_ALIASES = {
  unipolar: ['单极', '霸权', '一超'], bipolar: ['两极', '双极'], multipolar: ['多极', '多极均衡'],
  fragmented: ['割据', '群雄', '分裂', '诸侯'], federation: ['联邦', '共治'], empire: ['帝国', '帝制']
};
const ATMOSPHERE_ALIASES = {
  hopeful: ['希望', '乐观'], tense: ['紧张', '猜忌'], grim: ['肃杀', '严酷'],
  eerie: ['诡谲', '神秘', '诡异'], absurd: ['荒诞', '无序'], desolate: ['荒芜', '衰败', '末世']
};
const LOGIC_ALIASES = {
  power: ['力量', '武力至上', '强权'], wealth: ['财富至上', '金钱'], faith: ['信仰', '宗教'],
  tech: ['技术', '科技垄断', '知识'], lineage: ['血统', '世袭', '贵族'], law: ['法治', '秩序'], survival: ['弱肉强食', '丛林']
};
const REL_ALIASES = {
  ally: ['同盟', '盟友', '结盟', '联盟', '友好', ' allies', 'ally'],
  enemy: ['敌对', '敌人', '敌视', '开战', '战争', 'enemy', 'war'],
  neutral: ['中立', 'neutral']
};

let importDraft = null; // 当前待导入的识别草案

// 中文数字转阿拉伯数字（简易，支持 0-100）
// 解析实际数量：支持 120万 / 1.2亿 / 3000 / 十二万 / 三十五万
function parseQuantityNum(s) {
  s = String(s).trim();
  let unit = 1;
  let core = s;
  if (/万$/.test(core)) { unit = 1e4; core = core.slice(0, -1); }
  else if (/亿$/.test(core)) { unit = 1e8; core = core.slice(0, -1); }
  else if (/千$/.test(core)) { unit = 1e3; core = core.slice(0, -1); }
  let v;
  if (/^\d+(?:\.\d+)?$/.test(core)) v = parseFloat(core);
  else if (/[零〇一二两三四五六七八九十百千万]/.test(core)) {
    // 中文数字 + 万/亿
    let cu = 1;
    if (/万$/.test(core)) { cu = 1e4; core = core.slice(0, -1); }
    else if (/亿$/.test(core)) { cu = 1e8; core = core.slice(0, -1); }
    const cn = cnNumToInt(core);
    v = cn !== null ? cn * cu : null;
  } else v = null;
  if (v === null || isNaN(v)) return null;
  return Math.max(0, Math.round(v * unit));
}
function cnNumToInt(s) {
  const map = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  s = String(s).trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (s === '十') return 10;
  if (s === '百') return 100;
  let m = s.match(/^十([一二三四五六七八九])$/);
  if (m) return 10 + map[m[1]];
  m = s.match(/^([二三四五六七八九])十([一二三四五六七八九])?$/);
  if (m) return map[m[1]] * 10 + (m[2] ? map[m[2]] : 0);
  if (map[s] !== undefined) return map[s];
  return null;
}

// 从一段文本中提取所有属性值（数字 + 描述推断）
function extractAttrs(text, allowInfer) {
  const result = {};
  ATTRS.forEach(a => {
    const aliases = ATTR_ALIASES[a.key].slice().sort((x, y) => y.length - x.length);
    const isQuant = QUANT_KEYS.indexOf(a.key) >= 0;
    // 可量化属性支持单位：人口120万 / 财富1.2亿 / 军力3万；定性属性：科技82 / 士气为60
    const numPat = isQuant
      ? '(\\d+(?:\\.\\d+)?[万千亿]?|[零〇一二两三四五六七八九十百千万亿]+)'
      : '(\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十百]+)';
    const re = new RegExp('(' + aliases.join('|') + ')\\s*(?:是|为|约|达|有|等于)?\\s*[:：=]?\\s*' + numPat, 'i');
    const m = text.match(re);
    if (m) {
      let v = isQuant ? parseQuantityNum(m[2]) : (/^\d/.test(m[2]) ? parseFloat(m[2]) : cnNumToInt(m[2]));
      if (v !== null && !isNaN(v)) {
        result[a.key] = isQuant ? Math.max(0, Math.round(v)) : clamp(Math.round(v), 0, 100);
        return;
      }
    }
    if (allowInfer) {
      const inferred = inferAttrFromDescription(text, a.key);
      if (inferred !== null) {
        if (isQuant) {
          // 定性推断转为合理的默认数量级
          const base = { population: 300000, wealth: 600000, military: 50000 }[a.key];
          result[a.key] = Math.round(base * (0.5 + inferred / 100));
        } else result[a.key] = inferred;
      }
    }
  });
  return result;
}

// 匹配别名返回标准 key
function matchAlias(text, map) {
  const lower = String(text || '');
  for (const key of Object.keys(map)) {
    if (map[key].some(alias => lower.includes(alias))) return key;
  }
  return null;
}

// 解析单个人物行：支持"人物 X（称号，身份）：能力... "或"X，称号，身份，能力..."
function parsePersonLine(rawLine, factions, races) {
  let s = rawLine.replace(/^\s*[-*•·\d.、)）]+\s*/, '').trim();
  if (!s) return null;
  // 必须带人物标识，避免误判势力行
  const hasMarker = /^(人物|角色|角色设定|主角|人物志|英雄|领袖|将领|NPC)\s*[:：]?/.test(s);
  if (!hasMarker) return null;
  s = s.replace(/^(人物|角色|角色设定|主角|人物志|英雄|领袖|将领|NPC)\s*[:：]?\s*/, '').trim();
  // 括号内容：称号 / 身份 / 势力 / 种族
  let title = '', role = 'custom', factionId = '', raceId = '', factionName = '', raceName = '';
  const paren = s.match(/[（(]([^）)]+)[）)]/);
  if (paren) {
    const inner = paren[1];
    const parts = inner.split(/[,，、/／]+/).map(x => x.trim()).filter(Boolean);
    parts.forEach(p => {
      const roleKey = Object.keys(PERSON_ROLES).find(k => PERSON_ROLES[k].name === p || p.includes(PERSON_ROLES[k].name));
      const fMatch = factions.find(x => x.name === p || (x.name && x.name.includes(p)) || (p && p.includes(x.name)));
      const rMatch = races.find(x => x.name === p || (p && p.includes(x.name)));
      if (roleKey) role = roleKey;
      else if (fMatch) factionName = fMatch.name;
      else if (rMatch) raceName = rMatch.name;
      else if (/称号|称作|人称/.test(p)) title = p.replace(/^(称号|称作|人称)\s*[:：]?/, '').trim();
      else if (!title) title = p;
    });
  }
  // 名称：冒号前或首个词
  let name = '';
  const colon = s.search(/[:：]/);
  if (colon > 0 && colon <= 16) name = s.slice(0, colon).trim();
  else {
    const wm = s.match(/^([\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z0-9_\-·]{0,15})/);
    name = wm ? wm[1] : '';
  }
  name = name.replace(/[（(].*$/, '').trim();
  if (!name || name.length > 16 || name.length < 1) return null;

  // 定性字段：来历（origin）与年纪（age）
  let origin = PERSON_ORIGINS.find(o => s.includes(o)) || '';
  const ageM = s.match(/(?:年纪|年龄|年仅|享年)?\s*(\d{1,3})\s*岁/);
  const age = ageM ? clamp(Number(ageM[1]), 0, 500) : 0;
  // 关联势力 / 种族（按名称模糊匹配，括号未识别时从整行兜底）
  if (!factionName) {
    const f = factions.find(x => s.includes(x.name));
    if (f) factionName = f.name;
  }
  if (!raceName) {
    const r = races.find(x => s.includes(x.name));
    if (r) raceName = r.name;
  }
  // 体系与境界
  let systemName = '', realmNameRaw = '';
  const sysm = s.match(/体系\s*[:：]?\s*([\u4e00-\u9fa5A-Za-z]{1,10})/);
  if (sysm) systemName = sysm[1].trim();
  const realm = s.match(/境界\s*[:：]?\s*([\u4e00-\u9fa5A-Za-z]{1,10})/);
  if (realm) realmNameRaw = realm[1].trim();
  // 特质
  let traits = '';
  const tm = s.match(/特质\s*[:：]?\s*([^，,；;（）()]+)/);
  if (tm) traits = tm[1].trim();
  // 生平：破折号后或描述句
  let bio = '';
  const bm = s.match(/(?:——|--|-|生平|简介)\s*[:：]?\s*([^。]+)/);
  if (bm) bio = bm[1].trim();
  return {
    name: name, title: title, origin: origin, age: age, factionName: factionName, raceName: raceName,
    traits: traits, bio: bio, systemName: systemName, realmName: realmNameRaw
  };
}

// 解析单个历史事件行：支持"第N年 标题：描述"或"N年，标题"或"年份：事件（类别）"
function parseChronicleLine(rawLine) {
  const s = rawLine.replace(/^\s*[-*•·]+\s*/, '').trim();
  if (!s || s.length < 3) return null;
  // 必须含明确年份标记：第N年 / N年 / 年份：
  const ym = s.match(/^(?:第\s*)?(\d{1,4})\s*年\s*[:：,，]?\s*(.+)$/);
  if (!ym) return null;
  const year = Number(ym[1]);
  let rest = ym[2].trim();
  if (!rest) return null;
  // 类别：[战争] 或 （科技） 前缀
  let category = 'other';
  const catM = rest.match(/^[\[【（(]([^\]】）)]+)[ \]】）)]/);
  if (catM) {
    const key = Object.keys(CHRONICLE_CATS).find(k => CHRONICLE_CATS[k] === catM[1] || k === catM[1]);
    if (key) category = key;
    rest = rest.replace(/^[\[【（(][^\]】）)]+[ \]】）)]\s*/, '').trim();
  }
  // 标题与描述：冒号切分
  let title = rest, desc = '';
  const cm = rest.match(/^([^：:，,]{2,24})\s*[:：]\s*(.+)$/);
  if (cm) { title = cm[1].trim(); desc = cm[2].trim(); }
  else if (rest.length > 24) { title = rest.slice(0, 20) + '…'; desc = rest; }
  return { year: year, title: title, desc: desc, category: category };
}

// 解析单个势力行（数字 / 中文数字 / 自然语言描述均可）
function parseFactionLine(rawLine, races) {
  let s = rawLine.replace(/^\s*[-*•·\d.、)）]+\s*/, '').trim();
  if (!s) return null;
  // 排除设定类行（世界格局/气氛/货币/规则等）
  if (/^(世界格局|世界气氛|社会逻辑|货币|类型|简介|种族|规则|法则|定律|设定|世界名称|世界名|书名|背景|地理|纪元|时间线|综述|概述)\s*[:：]/.test(s)) return null;
  // 排除人物行（由 parsePersonLine 处理）：人物后可为冒号或空格+姓名
  if (/^(人物|角色|角色设定|主角|人物志|英雄|领袖|将领|NPC)\s*[:：]?\s/.test(s)) return null;
  // 排除国际关系行
  if (/(与|和|跟).*(结盟|同盟|敌对|敌视|开战|中立|交好|联盟)/.test(s)) return null;

  // 提取数值/推断属性
  const extracted = extractAttrs(s, true);
  if (!Object.keys(extracted).length) return null;
  const numericCount = Object.keys(extractAttrs(s, false)).length;

  // 提取括号内容：可能是特质或种族
  let traits = '';
  let goal = '';
  const paren = s.match(/[（(]([^）)]+)[）)]/g) || [];
  paren.forEach(p => {
    const inner = p.replace(/^[（(]|[）)]$/g, '').trim();
    if (/种族/.test(inner)) return; // 种族括号单独处理
    if (/目标|旨在|企图|谋求|意图|志向/.test(inner)) goal = inner.replace(/^(目标|旨在|企图|谋求|意图|志向)\s*[:：]?/, '').trim();
    else if (!traits) traits = inner;
  });
  // "目标：/目标是/旨在/企图 xxx" 行内表达（括号外）
  if (!goal) {
    const goalM = s.match(/(?:目标|志向|意图)\s*(?:是|为|[:：])?\s*([^，,；;。（）()]+)/)
      || s.match(/(?:旨在|企图|谋求|致力于)\s*([^，,；;。（）()]+)/);
    if (goalM) goal = goalM[1].trim();
  }

  // 提取名称：优先"势力 X"，其次冒号前，其次"X 是/作为"
  let name = '';
  let m = s.match(/^(?:势力|阵营|国家|组织|派系)\s*[:：]?\s*([^:：，,（(]+)/);
  if (m) name = m[1].trim();
  else {
    const colon = s.search(/[:：]/);
    // 冒号前若是纯设定词则跳过
    if (colon > 1 && colon < 16 && !/^(世界|类型|简介|货币|种族|规则|背景|地理|纪元)/.test(s.slice(0, colon))) name = s.slice(0, colon).trim();
    else {
      const wm = s.match(/^([\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z0-9_\-]{1,19})/);
      name = wm ? wm[1] : '';
    }
  }
  name = name.replace(/^(势力|阵营|国家|组织|派系|名称|name)\s*[:：]?\s*/i, '').replace(/[（(].*$/, '').trim();
  name = name.replace(/(是|作为|乃|拥有|据点|位于)\s*.*$/, '').trim();
  if (!name || name.length > 24 || name.length < 2) name = '未命名势力';

  const stats = {};
  ATTRS.forEach(a => { stats[a.key] = 50; });
  Object.assign(stats, extracted);

  // 从行内识别种族（含"种族：X"括号）
  const raceMix = {};
  const raceParen = s.match(/种族\s*[:：]?\s*([^）)]+)[）)]?/);
  races.forEach(r => {
    if (s.includes(r.name) && /种族/.test(s)) raceMix[r.id] = Math.round(100 / Math.max(1, races.length));
  });
  if (raceParen) {
    races.forEach(r => { if (raceParen[1].includes(r.name)) raceMix[r.id] = Math.round(100 / Math.max(1, (raceParen[1].match(/[、,，/]/g)||[]).length + 1)); });
  }

  // 方针策略：从"方针/策略/施政/主张"提取
  let policy = '';
  const polM = s.match(/(?:方针|策略|施政|主张|国策|路线)\s*(?:是|为|[:：])?\s*([^，,。；;（（）)]{3,60})/);
  if (polM) policy = polM[1].trim();
  return {
    name, traits, goal, policy, stats, raceMix, color: pick(PALETTE),
    inferred: numericCount === 0 // 标记为"推断"，供预览提示
  };
}

// 从文本识别世界草案
function parseTextDocument(text, fileName) {
  const lines = text.split(/\r?\n/);
  const draft = {
    name: '', genre: '自定义', description: '', currency: null,
    structure: null, atmosphere: null, logic: null, supernatural: '', notes: [],
    races: [], factions: [], rules: [], relations: [], geo: [], timeline: [],
    characters: [], chronicle: [], systems: [], source: 'text'
  };

  // 世界名称：明确字段 > # 标题 > 首个短标题行 > 文件名
  const nameM = text.match(/(?:世界名称|世界名|设定名称|书名|世界)\s*[:：]\s*([^\n，,]+)/);
  const titleM = text.match(/^#\s+(.+)$/m);
  const firstLine = lines.map(l => l.trim()).find(l => l && l.length <= 20 && !/^(这|那是|在|故事|简介|背景|世界|货币|种族|规则|地理|类型|势力|第\d)/.test(l));
  const rawName = nameM ? nameM[1] : (titleM ? titleM[1] : (firstLine || fileName || ''));
  draft.name = String(rawName).replace(/\.[^.]+$/, '').trim() || '导入的世界';

  // 类型
  const genre = GENRES.find(g => text.includes(g));
  if (genre) draft.genre = genre;

  // v6：超凡描述（力量来源/规则/代价）：匹配"超凡/魔法来源/力量体系/超凡设定"等行
  const superM = text.match(/(?:超凡描述|超凡设定|力量体系|魔法来源|超凡力量|修炼体系设定|力量来源|异能来源)\s*[:：]\s*([^\n]{2,300})/);
  if (superM && superM[1].trim().length > 1) draft.supernatural = superM[1].trim();

  // 货币：货币 X（符号），通胀 N，购买力 M，发行地区 Y，汇率 Z；支持逐行多货币
  const curM = text.match(/货币\s*[:：]?\s*([\u4e00-\u9fa5A-Za-z]{1,8})/);
  if (curM) {
    const cur = { name: curM[1], symbol: curM[1].slice(0, 1), value: 60, inflation: 20, region: '', rate: 1 };
    const sym = text.match(/[（(]\s*([^\u4e00-\u9fa5A-Za-z0-9]{1,2}|[A-Za-z]{1,3})\s*[）)]/);
    if (sym) cur.symbol = sym[1].trim();
    const inf = text.match(/通胀\s*[:：]?\s*(\d+)/);
    if (inf) cur.inflation = clamp(Number(inf[1]), 0, 100);
    const val = text.match(/购买力\s*[:：]?\s*(\d+)/);
    if (val) cur.value = clamp(Number(val[1]), 0, 100);
    const reg = text.match(/发行地区|发行地|流通于|通行于|所属(?:地区|国家)\s*[:：]?\s*([^\n，,。；;]{1,16})/);
    if (reg && reg[1]) cur.region = reg[1].trim();
    const rate = text.match(/汇率\s*[:：]?\s*([\d.]+)/);
    if (rate) cur.rate = Math.max(0.0001, Number(rate[1]) || 1);
    draft.currency = cur;
  }
  // 逐行多货币：形如「星币（★）：发行 银河，汇率 1.2，购买力 65，通胀 20」
  lines.forEach(line => {
    const cm = line.match(/^\s*(?:货币|币种)\s*[:：]?\s*([\u4e00-\u9fa5A-Za-z]{1,10})\s*[（(]([^）)]{1,4})[）)]/);
    if (cm) {
      const c = { name: cm[1], symbol: cm[2], value: 60, inflation: 20, region: '', rate: 1, isBase: false };
      const reg = line.match(/(?:发行|流通|通行|所属)\s*[:：]?\s*([^\n，,。；;]{1,16})/);
      if (reg) c.region = reg[1].trim();
      const rt = line.match(/汇率\s*[:：]?\s*([\d.]+)/); if (rt) c.rate = Math.max(0.0001, Number(rt[1]) || 1);
      const vl = line.match(/购买力\s*[:：]?\s*(\d+)/); if (vl) c.value = clamp(Number(vl[1]), 0, 100);
      const inf = line.match(/通胀\s*[:：]?\s*(\d+)/); if (inf) c.inflation = clamp(Number(inf[1]), 0, 100);
      draft.currencies = draft.currencies || [];
      draft.currencies.push(c);
    }
  });

  // 格局 / 气氛 / 逻辑
  draft.structure = matchAlias(text, STRUCTURE_ALIASES);
  draft.atmosphere = matchAlias(text, ATMOSPHERE_ALIASES);
  draft.logic = matchAlias(text, LOGIC_ALIASES);

  // 种族：从"种族：A、B、C"或"种族有 A B C"提取（含预设识别与别名）
  const raceLine = text.match(/种[族裔]\s*(?:有|包括|包含|分为|主要由|：|:)\s*([^\n。；;]+)/);
  if (raceLine) {
    const parts = raceLine[1].split(/[、,，\s/／和及与]+/).filter(Boolean);
    const known = Object.values(RACE_PRESETS);
    parts.forEach(p => {
      const found = known.find(r => r.name === p || p.includes(r.name) || r.name.includes(p));
      if (found) draft.races.push(Object.assign({}, found, { id: found.key, bonuses: Object.assign({}, found.bonuses) }));
      else if (p.length <= 8) draft.races.push({ id: uid('race'), name: p, desc: '', popDesc: '', color: pick(PALETTE), traits: '', bonuses: {} });
    });
  }
  // 种族人口描述：形如「人类 人口：繁衍迅速，遍布大陆」或「精灵 人口特征：长寿且稀少」
  lines.forEach(line => {
    const pm = line.match(/([\u4e00-\u9fa5A-Za-z]{2,8})\s*(?:人口特征|人口描述|人口)\s*[:：]\s*([^\n。；;]{2,60})/);
    if (!pm) return;
    let race = draft.races.find(r => r.name === pm[1] || pm[1].includes(r.name) || r.name.includes(pm[1]));
    if (!race) { race = { id: uid('race'), name: pm[1], desc: '', popDesc: '', color: pick(PALETTE), traits: '', bonuses: {} }; draft.races.push(race); }
    race.popDesc = pm[2].trim();
  });

  // 体系（修炼体系）：预设识别 + 自定义「体系 X：境界1、境界2...」
  Object.keys(SYSTEM_PRESETS).forEach(k => {
    const preset = SYSTEM_PRESETS[k];
    if (text.includes(preset.name) || new RegExp('(?:修炼|修行|体系).{0,6}' + preset.name).test(text)) {
      if (!draft.systems.some(sy => sy.name === preset.name)) {
        draft.systems.push({ id: 'sys_' + k, name: preset.name, desc: preset.desc, realms: preset.realms.slice() });
      }
    }
  });
  lines.forEach(line => {
    const sm = line.match(/^\s*(?:体系|修炼体系|境界体系)\s*[:：]?\s*([\u4e00-\u9fa5A-Za-z]{1,10})\s*[:：]\s*([^\n。；;]{2,120})/);
    if (!sm) return;
    const name = sm[1].trim();
    const realms = sm[2].split(/[、,，\s/／>→]+/).map(x => x.trim()).filter(Boolean);
    if (!draft.systems.some(sy => sy.name === name)) {
      draft.systems.push({ id: uid('sys'), name: name, desc: '', realms: realms.length ? realms : ['凡人', '入门', '精通', '大师', '宗师'] });
    }
  });

  // 势力：逐行解析
  lines.forEach(line => {
    const f = parseFactionLine(line, draft.races);
    if (f) draft.factions.push(f);
  });

  // 人物：逐行解析（人物行不会被势力行识别，因为无势力标识/属性）
  lines.forEach(line => {
    const p = parsePersonLine(line, draft.factions, draft.races);
    if (p) draft.characters.push(p);
  });

  // 历史事件：从带年份的行提取
  lines.forEach(line => {
    const ev = parseChronicleLine(line);
    if (ev) {
      draft.chronicle.push({ id: uid('ch'), year: ev.year, title: ev.title, desc: ev.desc, category: ev.category, factionIds: [], characterIds: [], auto: false });
    }
  });

  // 规则：包含"规则/法则/定律/设定"的行（支持多规则用分号/顿号分隔）
  lines.forEach(line => {
    const m = line.match(/(?:规则|法则|定律|设定)\s*[:：]?\s*(.+)/);
    if (m && m[1].trim().length > 1) {
      const aspectKeys = Object.keys(ASPECTS);
      // 按 ";" / "；" 拆分多条规则
      const chunks = m[1].split(/[;；]/).map(x => x.trim()).filter(x => x.length > 1);
      chunks.forEach(chunk => {
        const aspect = matchAlias(chunk, {
          resources: ['资源', '富足'], stability: ['稳定', '秩序'], tech: ['科技', '魔法'],
          conflict: ['冲突', '战争'], population: ['人口']
        }) || pick(aspectKeys);
        draft.rules.push({ id: uid('r'), name: chunk.slice(0, 16), aspect: aspect, value: 60, desc: chunk });
      });
    }
  });

  // 关系：A 与 B 结盟/敌对（支持"相互敌视""长期交战""对峙"）
  const relWord = '(结盟|同盟|敌对|敌视|开战|交战|中立|交好|联盟|对峙|宣战|成为盟友|互相敌对)';
  const relRe = new RegExp('([\\u4e00-\\u9fa5A-Za-z]{2,10})\\s*(?:与|和|跟|同|对)\\s*([\\u4e00-\\u9fa5A-Za-z]{2,10})\\s*' + relWord, 'g');
  let rm;
  while ((rm = relRe.exec(text))) {
    const rel = matchAlias(rm[3], REL_ALIASES) || 'neutral';
    draft.relations.push({ a: rm[1], b: rm[2], rel: rel });
  }

  // 地理：从行首"地理：/区域：/地点："提取（必须同行有冒号，避免误匹配正文中的"大陆"）
  const geoLine = text.match(/^\s*(?:地理|区域|地点|重要城市|地理区域)\s*[:：]\s*([^\n。；;]+)/m);
  if (geoLine) {
    geoLine[1].split(/[、,，/／]+/).filter(Boolean).forEach(p => {
      if (p.trim().length <= 14) draft.geo.push({ id: uid('geo'), name: p.trim(), desc: '', customs: '', laws: '', color: pick(PALETTE) });
    });
  }
  // 逐行地区定义：形如「曙光平原：肥沃谷地，习俗 敬奉光明，律法 王权至上」
  lines.forEach(line => {
    const gm = line.match(/^\s*(?:地区|区域|地点)?\s*([\u4e00-\u9fa5A-Za-z]{2,10})\s*[:：]\s*([^\n]{2,120})$/);
    if (!gm) return;
    const gname = gm[1], rest = gm[2];
    if (/^(世界|类型|货币|种族|种裔|规则|法则|定律|设定|简介|背景|概述|世界观|地理|纪元|纪年|时间线|势力|人物|角色)/.test(gname)) return;
    if (!/(习俗|律法|法律|风俗|禁忌|制度)/.test(rest)) return;
    let g = draft.geo.find(x => x.name === gname || gname.includes(x.name) || x.name.includes(gname));
    if (!g) { g = { id: uid('geo'), name: gname, desc: '', customs: '', laws: '', color: pick(PALETTE) }; draft.geo.push(g); }
    const cu = rest.match(/(?:习俗|风俗|禁忌)\s*[:：]?\s*([^，,；;律法法律]+)/);
    const lw = rest.match(/(?:律法|法律|制度)\s*[:：]?\s*([^，,。；;]+)/);
    if (cu) g.customs = cu[1].trim();
    if (lw) g.laws = lw[1].trim();
    if (!g.desc) g.desc = rest.split(/[，,；;]/)[0].trim();
  });

  // 纪年：从"纪元/纪年/时间线：第N年 XXX"提取
  const tlRe = /(?:第\s*)?(\d+)\s*年\s*[:：]?\s*([^\n，,。；;]{2,16})/g;
  let tm2;
  while ((tm2 = tlRe.exec(text)) && draft.timeline.length < 20) {
    draft.timeline.push({ id: uid('tl'), year: Number(tm2[1]), title: tm2[2].trim(), desc: '' });
  }

  // 简介：描述性段落（合并所有非结构化描述句，过滤标题/设定行）
  const descParts = lines.filter(l => {
    const t = l.trim();
    if (t.length < 8 || t.length > 160) return false;
    if (/^(世界名称|世界名|设定名称|书名|类型|货币|种族|种裔|规则|法则|定律|设定|地理|区域|纪元|纪年|时间线|简介|背景)\s*[:：]/.test(t)) return false;
    if (parseFactionLine(t, draft.races)) return false;
    if (parsePersonLine(t, draft.factions, draft.races)) return false;
    if (parseChronicleLine(t)) return false;
    if (/(与|和|跟).*(结盟|同盟|敌对|敌视|开战|交战|中立|交好|联盟|对峙)/.test(t)) return false;
    if (/^[#\-*\d•·]/.test(t)) return false;
    return true;
  }).map(t => t.trim());
  // 显式"简介/背景："字段优先
  const explicitDesc = text.match(/(?:简介|背景|概述|世界观)\s*[:：]\s*([^\n]+)/);
  draft.description = explicitDesc ? explicitDesc[1].trim() : descParts.join(' ').slice(0, 300);

  return draft;
}

// 从结构化 JSON 识别
function parseJsonDocument(data, fileName) {
  const draft = {
    name: '', genre: '自定义', description: '', currency: null,
    structure: null, atmosphere: null, logic: null, supernatural: '', notes: [],
    races: [], factions: [], rules: [], relations: [], geo: [], timeline: [],
    characters: [], chronicle: [], systems: [], source: 'json'
  };
  // 本应用导出格式
  let world = null;
  if (Array.isArray(data.worlds) && data.worlds.length) world = data.worlds[0];
  else if (data.factions || data.culture || data.env) world = data;
  else if (Array.isArray(data)) world = { factions: data };

  if (world) {
    draft.name = world.name || (fileName || '导入世界').replace(/\.[^.]+$/, '');
    draft.genre = world.genre || '自定义';
    draft.description = world.description || '';
    if (world.culture) {
      if (world.culture.currency) draft.currency = Object.assign({ value: 60, inflation: 20, symbol: 'G' }, world.culture.currency);
      draft.structure = world.culture.structure || null;
      draft.atmosphere = world.culture.atmosphere || null;
      draft.logic = world.culture.logic || null;
      draft.supernatural = world.culture.supernatural || '';
      draft.notes = (world.culture.notes || []).map(n => ({ key: n.key, value: n.value }));
    }
    if (Array.isArray(world.races)) draft.races = world.races.map(r => Object.assign({}, r));
    if (Array.isArray(world.systems)) draft.systems = world.systems.map(sy => Object.assign({}, sy));
    if (Array.isArray(world.geo)) draft.geo = world.geo.map(g => Object.assign({}, g));
    if (Array.isArray(world.timeline)) draft.timeline = world.timeline.map(t => Object.assign({}, t));
    if (Array.isArray(world.characters)) draft.characters = world.characters.map(c => Object.assign({}, c));
    if (Array.isArray(world.chronicle)) draft.chronicle = world.chronicle.map(c => Object.assign({}, c));
    if (Array.isArray(world.factions)) {
      draft.factions = world.factions.map(f => {
        const stats = {};
        ATTRS.forEach(a => { stats[a.key] = Number(f[a.key]) || (f.base ? Number(f.base[a.key]) : 50) || 50; });
        return { name: f.name || '未命名势力', traits: f.traits || '', goal: f.goal || '', stats: stats, raceMix: f.raceMix || {}, color: f.color || pick(PALETTE), systemId: f.systemId || '', rulerId: f.rulerId || '', policy: f.policy || '' };
      });
    }
    if (Array.isArray(world.rules)) draft.rules = world.rules.map(r => ({ id: uid('r'), name: r.name, aspect: r.aspect || 'resources', value: r.value || 60, desc: r.desc || '' }));
    if (world.relations) {
      Object.keys(world.relations).forEach(k => {
        const parts = k.split('|');
        if (parts.length === 2) draft.relations.push({ a: parts[0], b: parts[1], rel: world.relations[k] });
      });
    }
  } else {
    // 通用 JSON：在任意层级找 factions 数组
    const findFactions = obj => {
      if (!obj || typeof obj !== 'object') return null;
      if (Array.isArray(obj.factions)) return obj.factions;
      for (const k of Object.keys(obj)) {
        const found = findFactions(obj[k]);
        if (found) return found;
      }
      return null;
    };
    const fs = findFactions(data);
    if (fs) {
      draft.name = data.name || data.title || (fileName || '导入世界').replace(/\.[^.]+$/, '');
      draft.factions = fs.map(f => {
        const stats = {};
        ATTRS.forEach(a => { stats[a.key] = Number(f[a.key]) || Number(f[a.name]) || 50; });
        return { name: f.name || f.title || '未命名势力', traits: f.traits || '', stats: stats, raceMix: {}, color: f.color || pick(PALETTE) };
      });
    }
  }
  return draft;
}

// 主解析入口
function parseDocument(text, fileName) {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return parseJsonDocument(JSON.parse(trimmed), fileName);
    }
  } catch (e) { /* 非合法 JSON，按文本解析 */ }
  return parseTextDocument(text, fileName);
}

// 将草案转换为完整世界
function draftToWorld(draft) {
  const w = createWorld(draft.name || '导入的世界', draft.genre || '自定义', draft.description || '');
  // 货币体系：优先多货币列表，否则单货币
  if (draft.currencies && draft.currencies.length) {
    w.culture.currencies = draft.currencies.map((c, i) => Object.assign({ id: uid('cur'), region: '', rate: 1, value: 60, inflation: 20, isBase: i === 0 }, c));
  } else if (draft.currency) {
    Object.assign(w.culture.currencies[0], draft.currency, { isBase: true });
  }
  w.culture.currency = baseCurrency(w.culture);
  if (draft.structure) w.culture.structure = draft.structure;
  if (draft.atmosphere) w.culture.atmosphere = draft.atmosphere;
  if (draft.logic) w.culture.logic = draft.logic;
  if (draft.supernatural) w.culture.supernatural = draft.supernatural;
  if (draft.notes && draft.notes.length) w.culture.notes = draft.notes.map(n => ({ id: uid('n'), key: n.key, value: n.value }));
  if (draft.races && draft.races.length) w.races = draft.races;
  if (draft.systems && draft.systems.length) w.systems = draft.systems;
  if (draft.geo && draft.geo.length) w.geo = draft.geo.map(g => Object.assign({ id: uid('geo'), color: pick(PALETTE) }, g));
  if (draft.timeline && draft.timeline.length) w.timeline = draft.timeline.map(t => Object.assign({ id: uid('tl') }, t));

  if (draft.factions && draft.factions.length) {
    // v6 bug 修复：人口为 0 的"势力"不成立，直接过滤掉
    const validDraft = draft.factions.filter(f => (Number(f.stats && f.stats.population) || 0) > 0);
    if (validDraft.length < draft.factions.length && typeof pushLog === 'function') {
      pushLog(w, '设定', '文档中有 ' + (draft.factions.length - validDraft.length) + ' 个条目因人口为 0 未成立为势力。');
    }
    w.factions = validDraft.map(f => {
      let mix = f.raceMix || {};
      // 若势力未指定种族，则按世界种族库平均分配，使种族加成生效
      if (!Object.keys(mix).length && w.races.length) {
        mix = {};
        const share = Math.floor(100 / w.races.length);
        w.races.forEach(r => { mix[r.id] = share; });
      }
      const faction = makeFaction(f.name, f.color || pick(PALETTE), f.traits || '', f.stats, mix);
      faction.goal = f.goal || '';
      faction.policy = f.policy || '';
      faction.systemId = f.systemId || '';
      return faction;
    });
    w.relations = makeRelations(w.factions);
    w.baseRelations = Object.assign({}, w.relations);
    // 应用识别到的关系
    draft.relations.forEach(rel => {
      const a = w.factions.find(f => f.name === rel.a || f.name.includes(rel.a) || rel.a.includes(f.name));
      const b = w.factions.find(f => f.name === rel.b || f.name.includes(rel.b) || rel.b.includes(f.name));
      if (a && b && a.id !== b.id) w.relations[pairKey(a.id, b.id)] = rel.rel;
    });
    w.baseRelations = Object.assign({}, w.relations);
    w.mapPositions = layoutPositions(w.factions);
    // 版图分配：有 homeGeoId 的地区归对应势力；否则按势力顺序把地区轮流分配
    w.geo.forEach((g, gi) => {
      g.ownerFactionId = String(g.ownerFactionId || '');
      g.capacity = Math.max(1000, Math.round(Number(g.capacity) || GEO_CAPACITY_DEFAULT));
      if (!g.ownerFactionId && w.factions.length) {
        const owner = w.factions[gi % w.factions.length];
        g.ownerFactionId = owner.id;
        owner.homeGeoId = owner.homeGeoId || g.id;
        w.mapPositions[owner.id] = { x: g.x, y: g.y };
      }
    });
  }
  // 人物：解析势力/种族名称引用为 id
  if (draft.characters && draft.characters.length) {
    const resolveSystem = key => {
      if (!key) return '';
      const sy = w.systems.find(x => x.id === key || x.name === key || (x.name && x.name.includes(key)) || (key && key.includes(x.name)));
      return sy ? sy.id : '';
    };
    const resolveRealm = (key, syid) => {
      if (!key) return 0;
      const sy = getSystem(w, syid);
      if (!sy) return 0;
      const idx = sy.realms.findIndex(r => r === key || r.includes(key) || key.includes(r));
      return idx >= 0 ? idx : 0;
    };
    const resolveFaction = key => {
      if (!key) return '';
      const f = w.factions.find(x => x.id === key || x.name === key || (x.name && x.name.includes(key)) || (key && key.includes(x.name)));
      return f ? f.id : '';
    };
    const resolveRace = key => {
      if (!key) return '';
      const r = w.races.find(x => x.id === key || x.name === key || x.name.includes(key));
      return r ? r.id : '';
    };
    w.characters = draft.characters.map(c => {
      const syid = resolveSystem(c.systemId || c.systemName);
      return makePerson(c.name || '未命名人物', {
        title: c.title || '',
        origin: PERSON_ORIGINS.includes(c.origin) ? c.origin : '平民',
        age: Number(c.age) || 0,
        factionId: resolveFaction(c.factionId || c.factionName),
        raceId: resolveRace(c.raceId || c.raceName),
        status: c.status === 'dead' ? 'dead' : 'alive',
        bio: c.bio || '',
        role: PERSON_ROLES[c.role] ? c.role : 'custom',
        systemId: syid,
        realm: resolveRealm(c.realmName || c.realm, syid),
        events: Array.isArray(c.events) ? c.events : []
      });
    });
    // 势力之主：导入人物中标记为领袖/第一位的，绑定到所属势力
    w.factions.forEach(f => {
      if (f.rulerId) return;
      const leader = w.characters.find(c => c.factionId === f.id && (c.role === 'leader' || c.isRuler)) || w.characters.find(c => c.factionId === f.id);
      if (leader) { leader.isRuler = true; f.rulerId = leader.id; }
    });
  }
  // 编年史：解析关联势力/人物名称
  if (draft.chronicle && draft.chronicle.length) {
    w.chronicle = draft.chronicle.map(c => {
      const fids = (c.factionIds || []).map(key => {
        const f = w.factions.find(x => x.id === key || x.name === key || (x.name && x.name.includes(key)));
        return f ? f.id : null;
      }).filter(Boolean);
      const pids = (c.characterIds || []).map(key => {
        const p = w.characters.find(x => x.id === key || x.name === key);
        return p ? p.id : null;
      }).filter(Boolean);
      return { id: uid('ch'), year: Number(c.year) || 0, title: c.title || '', desc: c.desc || '', category: CHRONICLE_CATS[c.category] ? c.category : 'other', factionIds: fids, characterIds: pids, auto: false };
    });
    w.chronicle.sort((a, b) => a.year - b.year);
  }
  if (draft.rules && draft.rules.length) w.rules = draft.rules;
  return normalizeWorld(w);
}

// 渲染识别预览
function renderImportPreview(draft) {
  const card = document.getElementById('importPreviewCard');
  const box = document.getElementById('importPreview');
  const summary = document.getElementById('importPreviewSummary');
  if (!card || !draft) return;
  card.style.display = '';
  const inferredCount = draft.factions.filter(f => f.inferred).length;
  const totalItems = draft.factions.length + draft.races.length + draft.rules.length + draft.geo.length + draft.timeline.length +
    (draft.characters ? draft.characters.length : 0) + (draft.chronicle ? draft.chronicle.length : 0);
  summary.textContent = '来源：' + (draft.source === 'json' ? '结构化文档' : '文本文档') +
    ' · 共识别 ' + totalItems + ' 项' + (inferredCount ? '（' + inferredCount + ' 个势力属性由描述推断，建议核对）' : '');

  let html = '<div class="import-section-title">基础信息</div>';
  html += '<div class="import-kv"><span class="k">世界名称</span><span>' + esc(draft.name) + '</span></div>';
  html += '<div class="import-kv"><span class="k">类型</span><span>' + esc(draft.genre) + '</span></div>';
  if (draft.description) html += '<div class="import-kv"><span class="k">简介</span><span>' + esc(draft.description) + '</span></div>';
  if (draft.currency) html += '<div class="import-kv"><span class="k">货币</span><span>' + esc(draft.currency.name) + '（' + esc(draft.currency.symbol) + '）通胀 ' + draft.currency.inflation + '</span></div>';
  const tone = [draft.structure && STRUCTURES[draft.structure] && STRUCTURES[draft.structure].name,
    draft.atmosphere && ATMOSPHERES[draft.atmosphere] && ATMOSPHERES[draft.atmosphere].name,
    draft.logic && LOGICS[draft.logic] && LOGICS[draft.logic].name].filter(Boolean).join(' · ');
  if (tone) html += '<div class="import-kv"><span class="k">世界气质</span><span>' + esc(tone) + '</span></div>';

  html += '<div class="import-section-title">种族（' + draft.races.length + '）</div>';
  html += draft.races.length ? draft.races.map(r => '<span class="import-tag"><i class="faction-dot" style="background:' + esc(r.color) + '"></i>' + esc(r.name) + '</span>').join('') : '<span class="hint">未识别到种族</span>';

  html += '<div class="import-section-title">势力（' + draft.factions.length + '）</div>';
  html += draft.factions.length ? draft.factions.map(f =>
    '<div class="import-faction-card"><div class="name" style="color:' + esc(f.color) + '">' + esc(f.name) + (f.traits ? ' <span class="hint">[' + esc(f.traits) + ']</span>' : '') + (f.inferred ? ' <span class="hint" style="color:var(--accent-2)">[描述推断]</span>' : '') + '</div>' +
    (f.goal ? '<div class="hint">目标：' + esc(f.goal) + '</div>' : '') +
    QUANT_KEYS.map(k => { const a = ATTRS.find(x => x.key === k); return a.name + ' ' + fmtNum(f.stats[k]); }).join(' · ') + '</div>'
  ).join('') : '<span class="hint">未识别到势力，请检查文本格式</span>';

  html += '<div class="import-section-title">规则（' + draft.rules.length + '）· 关系（' + draft.relations.length + '）</div>';
  html += draft.rules.map(r => '<span class="import-tag">' + esc(r.name) + ' [' + ASPECTS[r.aspect] + ']</span>').join('');
  html += draft.relations.map(r => '<span class="import-tag">' + esc(r.a) + '—' + esc(r.b) + ' ' + ({ ally: '同盟', enemy: '敌对', neutral: '中立' }[r.rel]) + '</span>').join('');

  if (draft.geo.length) {
    html += '<div class="import-section-title">地理区域（' + draft.geo.length + '）</div>';
    html += draft.geo.map(g => '<span class="import-tag">' + esc(g.name) + '</span>').join('');
  }
  if (draft.timeline.length) {
    html += '<div class="import-section-title">纪年（' + draft.timeline.length + '）</div>';
    html += draft.timeline.map(t => '<span class="import-tag">第' + t.year + '年 · ' + esc(t.title) + '</span>').join('');
  }

  if (draft.characters && draft.characters.length) {
    html += '<div class="import-section-title">人物（' + draft.characters.length + '）</div>';
    html += draft.characters.map(c =>
      '<div class="import-faction-card"><div class="name">' + esc(c.name) +
      (c.title ? ' <span class="hint">「' + esc(c.title) + '」</span>' : '') +
      ' <span class="hint">[' + esc(c.origin || '平民') + ']</span></div>' +
      (c.factionName ? '<div class="hint">所属：' + esc(c.factionName) + '</div>' : '') +
      (c.title ? '' : '') +
      '</div>'
    ).join('');
  }
  if (draft.chronicle && draft.chronicle.length) {
    html += '<div class="import-section-title">历史事件（' + draft.chronicle.length + '）</div>';
    html += draft.chronicle.map(c =>
      '<span class="import-tag">第' + c.year + '年 · ' + esc(c.title) + ' [' + esc(CHRONICLE_CATS[c.category]) + ']</span>'
    ).join('');
  }
  box.innerHTML = html;
}

const SAMPLE_DOC = `# 星海遗迹时代
世界名称：星海遗迹
类型：科幻
简介：银河边缘的废弃殖民星重新点亮，各大势力围绕古代遗迹展开博弈。
货币：星币（★），通胀 22，购买力 65
世界格局：多极均衡；世界气氛：诡谲；社会逻辑：技术垄断
种族：人类、机械、精灵、元素

地理：核心星域、边境殖民带、遗迹禁区

规则：遗迹复苏 科技增益；边境紧张 冲突加剧

势力 地球联合（目标：重建星际秩序）：人口72 财富68 军力64 科技80 影响力70 士气66
势力 机械同盟（工艺,智慧）：人口45 财富60 军力70 科技92 影响力58 士气60（种族：机械）
势力 星辉议会（魔法,智慧）：人口50 财富55 军力40 科技88 影响力62 士气70（种族：精灵）
势力 荒原游骑（好战,坚韧）：人口58 财富42 军力82 科技35 影响力45 士气64

地球联合 与 机械同盟 敌对
地球联合 与 星辉议会 结盟
机械同盟 与 荒原游骑 中立

人物 艾伦·统帅（领袖，地球联合）：影响力88 军力72 士气80 —— 主张重建秩序的地球联合最高执政官
人物 零号（领袖，机械同盟）：科技96 影响力70 —— 机械同盟的集体意识化身
人物 塞拉菲娜（学者，星辉议会）：科技90 影响力64 —— 首位破译遗迹星文的精灵学者

第50年 遗迹首次点亮：核心星域的古代遗迹重新发光，技术交流激增
第120年 [战争] 星域联盟解体：机械同盟与荒原游骑爆发全面冲突
第135年 [科技] 曲率引擎突破：星辉议会公布跨星域航行技术`;

/* ---------------- 事件绑定 ---------------- */
document.getElementById('worldList').addEventListener('click', e => {
  stopPlay();
  const btn = e.target.closest('.world-item');
  if (!btn) return;
  state.activeWorldId = btn.dataset.id;
  saveState();
  renderAll();
});

document.getElementById('newWorldBtn').addEventListener('click', () => {
  const body =
    '<div class="modal-field">世界名称<input type="text" id="nwName" value="新世界"></div>' +
    '<div class="modal-field">世界类型<select id="nwGenre">' + GENRES.map(g => '<option>' + g + '</option>').join('') + '</select></div>' +
    '<div class="modal-field">简介<textarea id="nwDesc" rows="3" placeholder="一句话描述这个世界"></textarea></div>';
  openModal('新建世界', body, '创建', () => {
    const name = document.getElementById('nwName').value.trim();
    if (!name) { toast('请输入世界名称'); return false; }
    const w = createWorld(name, document.getElementById('nwGenre').value, document.getElementById('nwDesc').value.trim());
    normalizeWorld(w);
    state.worlds.push(w);
    state.activeWorldId = w.id;
    saveState();
    renderAll();
    toast('世界已创建');
  });
});

document.getElementById('renameBtn').addEventListener('click', () => {
  const w = getWorld();
  openModal('重命名世界',
    '<div class="modal-field">世界名称<input type="text" id="rnName" value="' + esc(w.name) + '"></div>' +
    '<div class="modal-field">简介<textarea id="rnDesc" rows="3">' + esc(w.description) + '</textarea></div>',
    '保存', () => {
      const name = document.getElementById('rnName').value.trim();
      if (!name) { toast('请输入世界名称'); return false; }
      w.name = name;
      w.description = document.getElementById('rnDesc').value.trim();
      saveState(); renderAll();
    });
});

document.getElementById('deleteWorldBtn').addEventListener('click', () => {
  const w = getWorld();
  if (state.worlds.length === 1) { toast('至少保留一个世界'); return; }
  openModal('删除世界', '<p>确定删除「' + esc(w.name) + '」及其全部推演记录？此操作不可恢复。</p>',
    '确认删除', () => {
      stopPlay();
      state.worlds = state.worlds.filter(x => x.id !== w.id);
      state.activeWorldId = state.worlds[0].id;
      saveState(); renderAll(); toast('世界已删除');
    }, true);
});

document.getElementById('tabs').addEventListener('click', e => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  activeTab = tab.dataset.tab;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + activeTab));
  document.getElementById('app').classList.remove('sidebar-open');
  renderAll();
});

const stepBtn = document.getElementById('stepBtn');
if (stepBtn) stepBtn.addEventListener('click', () => {
  const w = getWorld();
  simulateStep(w, { unit: w.timeUnit || 'year' }); saveState(); renderAll();
});
const step10Btn = document.getElementById('step10Btn');
if (step10Btn) step10Btn.addEventListener('click', () => {
  const w = getWorld();
  const unit = w.timeUnit || 'year';
  for (let i = 0; i < 10; i++) simulateStep(w, { unit: unit });
  saveState(); renderAll(); toast('已连续推演 10 ' + (TIME_UNITS[unit] || TIME_UNITS.year).name);
});
document.getElementById('playBtn').addEventListener('click', () => {
  if (isPlaying) stopPlay(); else startPlay();
});
document.getElementById('speedSelect').addEventListener('change', () => {
  if (isPlaying) restartPlayTimer();
});
document.getElementById('resetSimBtn').addEventListener('click', () => {
  const w = getWorld();
  openModal('重置推演', '<p>将年数、属性与日志恢复到配置基线？环境与规则设置会保留。</p>',
    '重置', () => {
      stopPlay();
      w.turn = 0; w.month = 1; w.day = 1; w.history = []; w.logs = []; w.lastDeltas = {};
      w.relations = Object.assign({}, w.baseRelations);
      w.factions.forEach(f => ATTRS.forEach(a => { f[a.key] = f.base[a.key]; }));
      saveState(); renderAll(); toast('推演已重置');
    }, true);
});

// 货币体系：多货币编辑 / 删除 / 设基准
document.getElementById('currencyEditor').addEventListener('input', e => {
  const cid = e.target.closest('.currency-card') && e.target.closest('.currency-card').dataset.cid;
  if (!cid || !e.target.dataset.cfield) return;
  const w = getWorld();
  const cur = (w.culture.currencies || []).find(c => c.id === cid);
  if (!cur) return;
  const field = e.target.dataset.cfield;
  if (field === 'rate') cur.rate = Math.max(0.0001, Number(e.target.value) || 1);
  else if (field === 'priceIndex') cur.priceIndex = Math.max(1, Number(e.target.value) || 100);
  else if (field === 'supply') cur.supply = Math.max(0, Math.round(Number(e.target.value) || 0));
  else if (field === 'value' || field === 'inflation') {
    cur[field] = clamp(Number(e.target.value) || 0, 0, 100);
    e.target.previousSibling && (e.target.previousSibling.nodeType === 3) && (e.target.previousSibling.textContent = ' ' + field + ' ' + cur[field] + ' ');
  } else cur[field] = e.target.value;
  if (cur.isBase) w.culture.currency = cur;
  saveState();
  updateCurrencyPreview();
  renderOverview();
});
document.getElementById('currencyEditor').addEventListener('click', e => {
  const cardEl = e.target.closest('.currency-card');
  if (!cardEl) return;
  const cid = cardEl.dataset.cid;
  const w = getWorld();
  const act = e.target.dataset.cact;
  if (act === 'del') {
    w.culture.currencies = (w.culture.currencies || []).filter(c => c.id !== cid);
    if (!w.culture.currencies.some(c => c.isBase) && w.culture.currencies.length) w.culture.currencies[0].isBase = true;
    w.culture.currency = baseCurrency(w.culture);
    saveState(); renderCurrencyEditor(); renderOverview(); toast('货币已删除');
  } else if (act === 'base') {
    (w.culture.currencies || []).forEach(c => { c.isBase = (c.id === cid); });
    w.culture.currency = baseCurrency(w.culture);
    saveState(); renderCurrencyEditor(); renderOverview(); toast('已设为基准货币');
  }
});
document.getElementById('addCurrencyBtn').addEventListener('click', () => {
  const w = getWorld();
  w.culture.currencies = w.culture.currencies || [];
  w.culture.currencies.push({ id: uid('cur'), name: '新货币', symbol: '¤', region: '', rate: 1, value: 60, inflation: 20, isBase: false });
  saveState(); renderCurrencyEditor(); toast('货币已添加');
});

// 世界格局 / 气氛 / 社会逻辑
document.getElementById('worldToneEditor').addEventListener('change', e => {
  if (e.target.dataset.tone) {
    getWorld().culture[e.target.dataset.tone] = e.target.value;
    saveState(); renderSettings(); renderOverview();
  }
});
document.getElementById('worldToneEditor').addEventListener('input', e => {
  if (e.target.dataset.toneNote) {
    getWorld().culture[e.target.dataset.toneNote] = e.target.value;
    saveState(); renderOverview();
  }
});

// 自由设定条目
document.getElementById('noteForm').addEventListener('submit', e => {
  e.preventDefault();
  const key = document.getElementById('noteKey').value.trim();
  const value = document.getElementById('noteValue').value.trim();
  if (!key || !value) { toast('请填写设定项与内容'); return; }
  getWorld().culture.notes.push({ id: uid('n'), key: key, value: value });
  e.target.reset();
  saveState(); renderSettings(); renderOverview(); toast('设定已添加');
});
document.getElementById('customNotes').addEventListener('input', e => {
  const row = e.target.closest('.note-row');
  if (!row) return;
  const note = getWorld().culture.notes.find(n => n.id === row.dataset.nid);
  if (!note) return;
  note[e.target.dataset.field] = e.target.value;
  saveState(); renderOverview();
});
document.getElementById('customNotes').addEventListener('click', e => {
  if (e.target.dataset.act !== 'del') return;
  const row = e.target.closest('.note-row');
  if (!row) return;
  const notes = getWorld().culture.notes;
  const idx = notes.findIndex(n => n.id === row.dataset.nid);
  if (idx >= 0) {
    notes.splice(idx, 1);
    saveState(); renderSettings(); renderOverview(); toast('设定已删除');
  }
});

// 环境滑块：拖动即时更新数值，松手后写盘（避免拖动过程频繁序列化）
document.getElementById('envSliders').addEventListener('input', e => {
  if (e.target.type !== 'range') return;
  const row = e.target.closest('.slider-row');
  if (!row) return;
  const key = row.dataset.env;
  const env = getWorld().env;
  if (!key || !(key in env)) return;
  env[key] = Number(e.target.value);
  const valEl = row.querySelector('.env-val');
  if (valEl) valEl.textContent = env[key];
});
document.getElementById('envSliders').addEventListener('change', () => { saveState(); });

// 自定义规则：表单新增（此前该监听器缺失，导致“添加规则”无反应）
document.getElementById('ruleForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('ruleName').value.trim();
  if (!name) { toast('请填写规则名称'); return; }
  const aspect = document.getElementById('ruleAspect').value;
  const value = Number(document.getElementById('ruleValue').value);
  getWorld().rules.push({ id: uid('r'), name: name, aspect: ASPECTS[aspect] ? aspect : 'resources', value: isNaN(value) ? 50 : value });
  e.target.reset();
  saveState(); renderRules(); toast('规则已添加');
});
// 自定义规则：编辑 name / aspect / value / range（value 与 range 双向同步）
document.getElementById('customRules').addEventListener('input', e => {
  const row = e.target.closest('.rule-row');
  if (!row) return;
  const r = getWorld().rules.find(x => x.id === row.dataset.rid);
  if (!r) return;
  const field = e.target.dataset.field;
  if (field === 'value' || field === 'range') {
    r.value = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    const other = row.querySelector('input[data-field="' + (field === 'value' ? 'range' : 'value') + '"]');
    if (other) other.value = r.value;
  } else if (field) {
    r[field] = e.target.value;
  }
  saveState();
});
document.getElementById('customRules').addEventListener('change', e => {
  const row = e.target.closest('.rule-row');
  if (!row) return;
  const r = getWorld().rules.find(x => x.id === row.dataset.rid);
  if (!r) return;
  if (e.target.dataset.field === 'aspect') r.aspect = e.target.value;
  saveState(); renderOverview();
});
document.getElementById('customRules').addEventListener('click', e => {
  if (e.target.dataset.act !== 'del') return;
  const row = e.target.closest('.rule-row');
  if (!row) return;
  const rules = getWorld().rules;
  const idx = rules.findIndex(x => x.id === row.dataset.rid);
  if (idx >= 0) {
    rules.splice(idx, 1);
    saveState(); renderRules(); toast('规则已删除');
  }
});

// 侧栏抽屉（窄屏）
document.getElementById('menuBtn').addEventListener('click', () => {
  document.getElementById('app').classList.toggle('sidebar-open');
});
document.getElementById('sidebarScrim').addEventListener('click', () => {
  document.getElementById('app').classList.remove('sidebar-open');
});
document.getElementById('sidebarCloseBtn').addEventListener('click', () => {
  document.getElementById('app').classList.remove('sidebar-open');
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  document.getElementById('app').classList.remove('sidebar-open');
  if (document.getElementById('sandboxPanel').classList.contains('active')) toggleSandbox(false);
  if (!document.getElementById('modalBackdrop').hidden) closeModal();
});

// v8：地图风格切换（内嵌与浮层两个选择器同步）
['mapStyleSelect', 'panelMapStyleSelect'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    const w = getWorld();
    w.mapStyle = MAP_STYLES[el.value] ? el.value : 'county';
    saveState(); syncMapStyleUI(); renderSandbox2D();
  });
});

// v11：版图细分密度切换（仅视觉，不改数据模型与推演）
['subdivisionSelect', 'panelSubdivisionSelect'].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('change', () => {
    const w = getWorld();
    w.mapSubdivision = [1, 3, 5, 8].includes(Number(el.value)) ? Number(el.value) : ORGANIC.subDefault;
    saveState(); syncMapStyleUI(); renderSandbox2D();
  });
});

// v8：分级汇报筛选与清空
const reportLevelFilter = document.getElementById('reportLevelFilter');
if (reportLevelFilter) reportLevelFilter.addEventListener('change', renderReports);
const reportEntityFilter = document.getElementById('reportEntityFilter');
if (reportEntityFilter) reportEntityFilter.addEventListener('change', renderReports);
const reseedLocalBtn = document.getElementById('reseedLocalBtn');
if (reseedLocalBtn) reseedLocalBtn.addEventListener('click', () => {
  openModal('重划地方势力', '<p>将按当前地区与归属重新生成地方势力和城市/乡村（不影响王国本身）。继续？</p>', '重划', () => {
    const w = getWorld();
    w.localPowers = [];
    (w.geo || []).forEach(g => { g.settlements = []; seedLocalPowers(w, g); });
    saveState(); renderAll(); toast('地方势力已按地区重新划分');
  }, true);
});
const clearReportsBtn = document.getElementById('clearReportsBtn');
if (clearReportsBtn) clearReportsBtn.addEventListener('click', () => {
  openModal('清空事件汇报', '<p>确定清空当前世界的全部分级汇报？编年史与因果链不受影响。</p>', '清空', () => {
    const w = getWorld();
    w.reports = [];
    w.reportCursor = { turn: w.turn, month: w.month, day: w.day };
    saveState(); renderReports(); toast('汇报已清空');
  }, true);
});

// 横竖屏切换：优先调用 Android 原生，网页端回退到全屏 API
document.getElementById('rotateBtn').addEventListener('click', () => {
  if (window.AndroidBridge && window.AndroidBridge.toggleOrientation) {
    window.AndroidBridge.toggleOrientation();
    toast('已切换屏幕方向');
  } else if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
    toast('已全屏，可旋转设备切换横竖屏');
  } else {
    document.exitFullscreen && document.exitFullscreen();
  }
});

// 全屏沙盘
document.getElementById('fullscreenBtn').addEventListener('click', () => {
  const app = document.getElementById('app');
  const on = !app.classList.contains('fullscreen-sandbox');
  app.classList.toggle('fullscreen-sandbox', on);
  if (on) toggleSandbox(true);
  else toggleSandbox(false);
});

// 展开面板（沙盘视图标签页内）
document.getElementById('openPanelBtn').addEventListener('click', () => {
  toggleSandbox(true);
});

// 沙盘相关事件监听
document.getElementById('showSandboxBtn').addEventListener('click', () => {
  toggleSandbox(true);
  document.getElementById('app').classList.remove('sidebar-open');
});

document.getElementById('sandboxClose').addEventListener('click', () => {
  toggleSandbox(false);
});

document.querySelectorAll('.sandbox-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    switchSandboxView(tab.dataset.view);
  });
});

document.getElementById('sandboxPanel').addEventListener('click', (e) => {
  if (e.target.id === 'sandboxPanel') {
    toggleSandbox(false);
  }
});

// 2D沙盘交互（鼠标 + 触摸，兼容内嵌与浮层容器）
function pointerXY(e) {
  if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  if (e.changedTouches && e.changedTouches.length) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  return { x: e.clientX, y: e.clientY };
}
function svgPoint(e, svg) {
  const rect = svg.getBoundingClientRect();
  const pt = pointerXY(e);
  return {
    x: clamp((pt.x - rect.left) / rect.width * 1000, 40, 960),
    y: clamp((pt.y - rect.top) / rect.height * 620, 40, 580)
  };
}
function dragStart(e) { /* v10：固定版图，禁止拖动改位 */ }
function dragMove(e) { /* v10：固定版图，禁止拖动改位 */ }
function dragEnd() { /* v10：固定版图，禁止拖动改位 */ }
let dragSvg = null;
document.addEventListener('mousedown', dragStart);
document.addEventListener('mousemove', dragMove, { passive: false });
document.addEventListener('mouseup', dragEnd);
document.addEventListener('touchstart', dragStart, { passive: true });
document.addEventListener('touchmove', dragMove, { passive: false });
document.addEventListener('touchend', dragEnd);

// v10：固定版图开关不再提供移动能力，按钮仅作状态提示
function toggleDomainDrag() {
  toast('版图为固定郡县布局，位置不可移动');
}
['domainDragBtn', 'panelDomainDragBtn'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', () => toggleDomainDrag());
});

// 点击节点选中
['sandbox2d', 'panelSandbox2d'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', (e) => {
    if (sandboxView !== '2d') return;
    const node = e.target.closest && e.target.closest('.sandbox-node');
    const geo = e.target.closest && e.target.closest('.sandbox-geo');
    if (node) { selectedFactionId = node.dataset.node; selectedGeoId = null; }
    else if (geo) { selectedGeoId = geo.dataset.geo; }
    else return;
    renderSandboxInfo();
    renderSandbox2D();
  });
});

// v10：版图固定，重置/整理均只重算无缝郡县剖分，不改变可拖动位置
function resetSandboxLayout() {
  const w = getWorld();
  invalidateTessellation();
  tessellationOf(w);
  syncCapitalPositions(w);
  saveState();
  if (sandboxView === '2d') renderSandbox2D();
  else if (sandboxView === '3d') updateSandbox3D();
  toast('已按固定算法重绘整块大陆与郡县边界');
}
function syncCapitalPositions(w) {
  (w.factions || []).forEach(f => {
    const home = (w.geo || []).find(g => g.id === (f.capitalGeoId || f.homeGeoId));
    if (home) w.mapPositions[f.id] = { x: home.x, y: home.y - 4 };
  });
}
['resetLayoutBtn', 'resetLayoutBtn2'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', resetSandboxLayout);
});
const reflowBtn = document.getElementById('reflowContinentBtn');
if (reflowBtn) reflowBtn.addEventListener('click', resetSandboxLayout);

// 3D 画布尺寸重算（窗口 resize / 缩放切换共用）
function resize3D() {
  if (sandboxView !== '3d' || !camera3d || !renderer3d) return;
  const container = document.getElementById(active3dHost);
  if (container && container.clientWidth) {
    camera3d.aspect = container.clientWidth / container.clientHeight;
    camera3d.updateProjectionMatrix();
    renderer3d.setSize(container.clientWidth, container.clientHeight);
    renderSandbox3D();
  }
}

// 窗口大小改变时重新渲染3D沙盘
window.addEventListener('resize', () => {
  resize3D();
  syncPanelOffset();
});

/* ---------------- 种族 / 特质 / 事件 事件绑定 ---------------- */
// 种族编辑
document.getElementById('raceEditor').addEventListener('input', e => {
  const card = e.target.closest('.race-card');
  if (!card) return;
  const race = getWorld().races.find(r => r.id === card.dataset.rid);
  if (!race) return;
  if (e.target.dataset.field) race[e.target.dataset.field] = e.target.value;
  else if (e.target.dataset.bonus) race.bonuses[e.target.dataset.bonus] = Number(e.target.value) || 0;
  saveState();
  renderFactions(); // 刷新势力中的种族名
  if (sandboxView === '2d') renderSandbox2D();
});
document.getElementById('raceEditor').addEventListener('click', e => {
  if (e.target.dataset.act !== 'del') return;
  const card = e.target.closest('.race-card');
  if (!card) return;
  const w = getWorld();
  w.races = w.races.filter(r => r.id !== card.dataset.rid);
  w.factions.forEach(f => { delete f.raceMix[card.dataset.rid]; });
  saveState(); renderRaces(); renderFactions();
  if (sandboxView === '2d') renderSandbox2D();
  toast('种族已删除');
});
document.getElementById('addRaceBtn').addEventListener('click', () => {
  const w = getWorld();
  const bonuses = {}; ATTRS.forEach(a => { bonuses[a.key] = 0; });
  w.races.push({ id: uid('race'), name: '新种族', desc: '', popDesc: '', color: pick(PALETTE), traits: '', bonuses: bonuses });
  saveState(); renderRaces(); renderFactions();
});

// 自定义特质
document.getElementById('traitForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = document.getElementById('traitName').value.trim();
  if (!name) { toast('请输入特质名称'); return; }
  const w = getWorld();
  w.traitDefs[name] = {
    military: Number(document.getElementById('traitMil').value) || 0,
    wealth: Number(document.getElementById('traitWealth').value) || 0,
    tech: Number(document.getElementById('traitTech').value) || 0
  };
  e.target.reset();
  saveState(); renderRaces(); toast('特质已添加');
});
document.getElementById('traitEditor').addEventListener('click', e => {
  if (e.target.dataset.act !== 'del') return;
  const chip = e.target.closest('.trait-chip');
  if (!chip) return;
  delete getWorld().traitDefs[chip.dataset.trait];
  saveState(); renderRaces(); toast('特质已删除');
});

// 自定义事件
document.getElementById('addEventBtn').addEventListener('click', () => {
  const w = getWorld();
  const effects = {}; ATTRS.forEach(a => { effects[a.key] = 0; });
  w.customEvents.push({ id: uid('ce'), name: '新事件', text: '发生了一件影响深远的事。', probability: 15, target: 'one', effects: effects });
  saveState(); renderRaces();
});
document.getElementById('eventEditor').addEventListener('input', e => {
  const card = e.target.closest('.event-card');
  if (!card) return;
  const ev = getWorld().customEvents.find(x => x.id === card.dataset.eid);
  if (!ev) return;
  if (e.target.dataset.field) ev[e.target.dataset.field] = e.target.dataset.field === 'probability' ? clamp(Number(e.target.value) || 0, 0, 100) : e.target.value;
  else if (e.target.dataset.effect) ev.effects[e.target.dataset.effect] = Number(e.target.value) || 0;
  saveState();
});
document.getElementById('eventEditor').addEventListener('click', e => {
  if (e.target.dataset.act !== 'del') return;
  const card = e.target.closest('.event-card');
  if (!card) return;
  const w = getWorld();
  w.customEvents = w.customEvents.filter(x => x.id !== card.dataset.eid);
  saveState(); renderRaces(); toast('事件已删除');
});

// 势力种族构成编辑
// 添加势力（补：HTML 中按钮存在但此前未绑定）
const addFactionBtnEl = document.getElementById('addFactionBtn');
if (addFactionBtnEl) addFactionBtnEl.addEventListener('click', () => {
  const w = getWorld();
  const nf = makeFaction('新势力', pick(PALETTE), '',
    { population: 120000, wealth: 240000, military: 18000, tech: 40, influence: 40, morale: 60 }, {},
    { policy: '', goal: '' });
  w.factions.push(nf);
  w.relations = makeRelations(w.factions);
  w.baseRelations = Object.assign({}, w.relations);
  w.mapPositions = layoutPositions(w.factions);
  saveState(); renderFactions(); renderOverview();
  toast('势力已添加，可在下方编辑数量与领地');
});

document.getElementById('factionEditor').addEventListener('input', e => {
  const w = getWorld();
  const card = e.target.closest('.faction-edit-card');
  if (!card) return;
  const f = getFaction(w, card.dataset.fid);
  if (!f) return;
  if (e.target.dataset.mixRange || e.target.dataset.mixNum) {
    const rid = e.target.dataset.mixRange || e.target.dataset.mixNum;
    const v = clamp(Number(e.target.value) || 0, 0, 100);
    f.raceMix[rid] = v;
    // 同步 range 与 number
    const row = e.target.closest('.race-mix-row');
    const range = row.querySelector('[data-mix-range]');
    const num = row.querySelector('[data-mix-num]');
    if (range) range.value = v;
    if (num) num.value = v;
    saveState();
    if (sandboxView === '2d') renderSandbox2D();
    return;
  }
  // 原有字段
  if (e.target.dataset.field) {
    const field = e.target.dataset.field;
    // 复选框交给 change 事件处理布尔值，避免写成字符串
    if (field === 'capitalLocked') return;
    f[field] = e.target.value;
    // 势力之主变更：同步人物 isRuler 标记
    if (field === 'rulerId') {
      (w.characters || []).forEach(c => { if (c.factionId === f.id) c.isRuler = (c.id === f.rulerId); });
    }
    // v6：宗主变更——同步双方 vassals 关系，防止自环与循环
    if (field === 'parentId') {
      const newPid = e.target.value;
      if (newPid === f.id) { f.parentId = ''; }
      (w.factions || []).forEach(other => {
        if (!other.vassals) other.vassals = [];
        const had = other.vassals.indexOf(f.id) >= 0;
        const should = other.id === f.parentId;
        if (should && !had) other.vassals.push(f.id);
        if (!should && had) other.vassals = other.vassals.filter(id => id !== f.id);
      });
      renderFactions();
    }
    // v6：手动改规模后，人口不变（规模仅作标记），刷新地图色环
    if (field === 'scale' && sandboxView === '2d') renderSandbox2D();
  }
  else if (e.target.dataset.attr) f[e.target.dataset.attr] = Math.max(0, Math.round(Number(e.target.value) || 0));
  saveState();
  if (activeTab === 'characters') renderCharacters();
});
document.getElementById('factionEditor').addEventListener('change', e => {
  if (e.target.dataset.field === 'capitalLocked') {
    const card = e.target.closest('.faction-edit-card');
    const f = card ? getFaction(getWorld(), card.dataset.fid) : null;
    if (f) {
      f.capitalLocked = !!e.target.checked;
      if (f.capitalLocked) f.capitalGeoId = f.capitalGeoId || f.homeGeoId;
      saveState(); renderSandbox2D(); toast(f.capitalLocked ? '都城已固定，攻占领土不会迁移势力地点' : '已解除都城固定');
    }
    return;
  }
  if (e.target.dataset.territory) {
    const card = e.target.closest('.faction-edit-card');
    const w = getWorld();
    const g = (w.geo || []).find(x => x.id === e.target.dataset.territory);
    if (card && g) {
      g.ownerFactionId = e.target.checked ? card.dataset.fid : '';
      // 若设为坐落地区，同步
      saveState(); renderFactions(); renderSandbox2D();
      if (activeTab === 'settings') renderSettings();
    }
    return;
  }
  if (!e.target.dataset.mixAdd || !e.target.value) return;
  const fid = e.target.dataset.mixAdd;
  const f = getFaction(getWorld(), fid);
  if (!f) return;
  f.raceMix[e.target.value] = 50;
  saveState(); renderFactions();
  if (sandboxView === '2d') renderSandbox2D();
});
document.getElementById('factionEditor').addEventListener('click', e => {
  const card = e.target.closest('.faction-edit-card');
  if (!card) return;
  const w = getWorld();
  const f = getFaction(w, card.dataset.fid);
  if (!f) return;
  if (e.target.dataset.color) {
    f.color = e.target.dataset.color;
    saveState(); renderFactions(); renderOverview();
    if (sandboxView === '2d') renderSandbox2D();
    return;
  }
  if (e.target.dataset.act === 'del') {
    openModal('删除势力', '<p>确定删除势力「' + esc(f.name) + '」？</p>', '删除', () => {
      w.factions = w.factions.filter(x => x.id !== f.id);
      delete w.mapPositions[f.id];
      // 释放该势力占领的地区/星球/大陆
      (w.geo || []).forEach(g => { if (g.ownerFactionId === f.id) g.ownerFactionId = ''; });
      (w.cosmos && w.cosmos.bodies || []).forEach(b => {
        if (b.ownerFactionId === f.id) b.ownerFactionId = '';
        (b.continents || []).forEach(ct => { if (ct.ownerFactionId === f.id) ct.ownerFactionId = ''; });
      });
      // 清理关系
      Object.keys(w.relations).forEach(k => { if (k.split('|').includes(f.id)) delete w.relations[k]; });
      w.baseRelations = Object.assign({}, w.relations);
      // 解除该势力人物的归属（保留人物）
      (w.characters || []).forEach(c => { if (c.factionId === f.id) c.factionId = ''; });
      saveState(); renderAll(); toast('势力已删除');
    }, true);
  }
});

/* ---------------- 体系 / 修炼体系 事件绑定 ---------------- */
const systemEditor = document.getElementById('systemEditor');
if (systemEditor) {
  systemEditor.addEventListener('input', e => {
    const card = e.target.closest('.system-card');
    if (!card) return;
    const sy = getWorld().systems.find(x => x.id === card.dataset.sid);
    if (!sy) return;
    const f = e.target.dataset.sfield;
    if (f === 'realms') sy.realms = e.target.value.split(/[,，、]/).map(x => x.trim()).filter(Boolean);
    else if (f === 'realmBenefits') {
      sy.realmBenefits = e.target.value.split(/\n/).map(x => x.trim()); // v15：每行一条境界好处
      sy.realms.forEach((r, i) => { if (!sy.realmBenefits[i]) sy.realmBenefits[i] = defaultRealmBenefit(sy.name, r, i); });
    }
    else if (f === 'multiplier') sy.multiplier = clamp(Number(e.target.value) || 1, 0.2, 5);
    else if (f) sy[f] = e.target.value;
    // v14：注释/名称变化后重新识别语义标签
    if (f === 'note' || f === 'desc' || f === 'name') sy.semantic = semanticOf((sy.name || '') + ' ' + (sy.note || '') + ' ' + (sy.desc || '')).tags;
    saveState();
    // 实时刷新境界预览（仅该卡片）
    if (f === 'realms') {
      const preview = card.querySelector('.realm-preview');
      if (preview) preview.innerHTML = sy.realms.map((r, i) => '<span class="realm-chip"><b>' + i + '</b>' + esc(r) + '</span>').join('');
    }
  });
  systemEditor.addEventListener('click', e => {
    if (e.target.dataset.sact !== 'del') return;
    const card = e.target.closest('.system-card');
    if (!card) return;
    const w = getWorld();
    w.systems = w.systems.filter(x => x.id !== card.dataset.sid);
    // 清理人物/势力对该体系的引用
    (w.characters || []).forEach(c => { if (c.systemId === card.dataset.sid) c.systemId = ''; });
    w.factions.forEach(f => { if (f.systemId === card.dataset.sid) f.systemId = ''; });
    saveState(); renderSystems(); renderFactions(); renderCharacters();
    toast('体系已删除');
  });
}
const systemPresets = document.getElementById('systemPresets');
if (systemPresets) systemPresets.addEventListener('click', e => {
  const key = e.target.dataset.preset;
  if (!key || !SYSTEM_PRESETS[key]) return;
  const t = SYSTEM_PRESETS[key];
  const w = getWorld();
  w.systems.push({ id: uid('sys'), name: t.name, desc: t.desc, realms: t.realms.slice() });
  saveState(); renderSystems();
  toast('已创建体系「' + t.name + '」');
});
const addSystemBtn = document.getElementById('addSystemBtn');
if (addSystemBtn) addSystemBtn.addEventListener('click', () => {
  const w = getWorld();
  w.systems.push({ id: uid('sys'), name: '新体系', desc: '', realms: ['凡人', '入门', '精通', '大师', '宗师'] });
  saveState(); renderSystems();
});

/* ---------------- 人物志 事件绑定 ---------------- */
document.getElementById('addCharacterBtn').addEventListener('click', () => {
  const w = getWorld();
  const p = makePerson('新人物', { factionId: (w.factions[0] || {}).id || '', origin: '平民', age: 30 });
  w.characters.push(p);
  saveState(); renderCharacters();
  toast('人物已添加');
});
document.getElementById('characterEditor').addEventListener('input', e => {
  const card = e.target.closest('.character-card');
  if (!card) return;
  const c = getWorld().characters.find(x => x.id === card.dataset.cid);
  if (!c) return;
  if (e.target.dataset.field) {
    const field = e.target.dataset.field;
    if (field === 'age') c[field] = clamp(Number(e.target.value) || 0, 0, 999);
    else c[field] = e.target.value;
  }
  saveState();
  // 头像/态度随关键字段变化，实时刷新列表
  if (['name', 'factionId', 'raceId', 'origin', 'title', 'status', 'role', 'systemId', 'realm'].includes(e.target.dataset.field)) renderCharacters();
});
document.getElementById('characterEditor').addEventListener('click', e => {
  // v14：在世/去世分组折叠
  const toggle = e.target.closest('[data-group-toggle]');
  if (toggle) {
    const key = toggle.dataset.groupToggle;
    _charGroupOpen[key] = !_charGroupOpen[key];
    renderCharacters();
    return;
  }
  // v15：显示更多人物
  const more = e.target.closest('[data-char-more]');
  if (more) {
    _charLimit += CHAR_BATCH;
    renderCharacters();
    return;
  }
  const card = e.target.closest('.character-card');
  if (!card) return;
  const w = getWorld();
  const c = w.characters.find(x => x.id === card.dataset.cid);
  if (!c) return;
  // 重写精细简介
  if (e.target.dataset.cact === 'rebuildSummary') {
    c.summary = buildPersonSummary(w, c);
    saveState(); renderCharacters(); toast('简介已依据身份与经历重写');
    return;
  }
  if (e.target.dataset.act !== 'del') return;
  openModal('删除人物', '<p>确定删除人物「' + esc(c.name) + '」？其相关编年史记录会保留。</p>', '删除', () => {
    w.characters = w.characters.filter(x => x.id !== c.id);
    saveState(); renderCharacters(); toast('人物已删除');
  }, true);
});
document.getElementById('showCharSandboxBtn').addEventListener('click', () => {
  // 切换到沙盘视图，方便查看人物所属势力位置
  const tab = document.querySelector('.tab[data-tab="sandbox"]');
  if (tab) tab.click();
  toggleSandbox(true);
});

/* ---------------- 编年史 事件绑定 ---------------- */
const chronicleFilterEl = document.getElementById('chronicleFilter');
if (chronicleFilterEl) chronicleFilterEl.addEventListener('change', renderChronicle);
document.getElementById('addChronicleBtn').addEventListener('click', () => {
  const w = getWorld();
  const factionOpts = ['<option value="">无</option>'].concat(w.factions.map(f => '<option value="' + esc(f.id) + '">' + esc(f.name) + '</option>')).join('');
  const catOpts = Object.keys(CHRONICLE_CATS).map(k => '<option value="' + k + '">' + CHRONICLE_CATS[k] + '</option>').join('');
  const body =
    '<div class="modal-field">年份<input type="number" id="chYear" value="' + w.turn + '" title="第几年"></div>' +
    '<div class="modal-field">事件标题<input type="text" id="chTitle" placeholder="如：王庭与军团缔结和约"></div>' +
    '<div class="modal-field">类别<select id="chCat">' + catOpts + '</select></div>' +
    '<div class="modal-field">相关势力<select id="chFaction">' + factionOpts + '</select></div>' +
    '<div class="modal-field">事件描述<textarea id="chDesc" rows="3" placeholder="记录该事件的经过与影响"></textarea></div>';
  openModal('记录历史事件', body, '添加', () => {
    const title = document.getElementById('chTitle').value.trim();
    if (!title) { toast('请输入事件标题'); return false; }
    const fid = document.getElementById('chFaction').value;
    addChronicle(w, {
      year: Number(document.getElementById('chYear').value) || 0,
      title: title, category: document.getElementById('chCat').value,
      desc: document.getElementById('chDesc').value.trim(),
      factionIds: fid ? [fid] : [], auto: false
    });
    saveState(); renderChronicle(); toast('事件已记入编年史');
  });
});
document.getElementById('chronicleList').addEventListener('input', e => {
  if (!e.target.dataset.field) return;
  const item = e.target.closest('.chronicle-item');
  if (!item) return;
  const c = getWorld().chronicle.find(x => x.id === item.dataset.eid);
  if (!c) return;
  if (e.target.dataset.field === 'year') return; // 年份在下方统一按 change 处理
  c[e.target.dataset.field] = e.target.value;
  saveState();
});
document.getElementById('chronicleList').addEventListener('click', e => {
  if (e.target.dataset.act !== 'del') return;
  const item = e.target.closest('.chronicle-item');
  if (!item) return;
  const w = getWorld();
  const c = w.chronicle.find(x => x.id === item.dataset.eid);
  if (!c) return;
  openModal('删除事件', '<p>确定从编年史删除「' + esc(c.title) + '」？</p>', '删除', () => {
    w.chronicle = w.chronicle.filter(x => x.id !== c.id);
    saveState(); renderChronicle(); toast('事件已删除');
  }, true);
});

/* ---------------- v12：典籍馆事件绑定 ---------------- */
const bookFilterEl = document.getElementById('bookFilter');
if (bookFilterEl) bookFilterEl.addEventListener('change', renderBooks);
const addBookBtn = document.getElementById('addBookBtn');
if (addBookBtn) addBookBtn.addEventListener('click', () => {
  const w = getWorld();
  const typeOpts = Object.keys(BOOK_TYPES).map(k => '<option value="' + k + '">' + BOOK_TYPES[k].icon + ' ' + BOOK_TYPES[k].name + '</option>').join('');
  const charOpts = '<option value="">自动 / 无名</option>' + (w.characters || []).map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
  const body =
    '<div class="modal-field">典籍类型<select id="bkType">' + typeOpts + '</select></div>' +
    '<div class="modal-field">被记录对象（传记/经验书指主角）<select id="bkSubject">' + charOpts + '</select></div>' +
    '<div class="modal-field">执笔人<select id="bkAuthor">' + charOpts + '</select></div>' +
    '<div class="modal-field">书名（留空自动生成）<input type="text" id="bkTitle" placeholder="如：星辉秘典"></div>' +
    '<div class="modal-field">质量（0-100）<input type="number" id="bkQuality" min="0" max="100" value="60"></div>' +
    '<p class="hint">内容将依据被记录人物的生平/境界或当代编年史自动生成，并写入因果链与编年史。</p>';
  openModal('撰写典籍', body, '著书', () => {
    const type = document.getElementById('bkType').value;
    const subjectId = document.getElementById('bkSubject').value;
    const authorId = document.getElementById('bkAuthor').value;
    const title = document.getElementById('bkTitle').value.trim();
    const q = Number(document.getElementById('bkQuality').value);
    const opts = { type: type, subjectId: subjectId };
    if (authorId) opts.authorId = authorId;
    if (title) opts.title = title;
    if (!isNaN(q)) opts.quality = q;
    writeBook(w, opts);
    saveState(); renderBooks(); toast('典籍已成书');
  });
});
const bookListEl = document.getElementById('bookList');
if (bookListEl) bookListEl.addEventListener('click', e => {
  const card = e.target.closest('.book-card');
  if (!card) return;
  const w = getWorld();
  const book = (w.books || []).find(b => b.id === card.dataset.bid);
  if (!book) return;
  if (e.target.dataset.act === 'read') {
    const sel = card.querySelector('[data-reader]');
    const charId = sel ? sel.value : '';
    if (!charId) { toast('请先选择研读者'); return; }
    const res = readBook(w, book.id, charId);
    if (!res) { toast('该角色已研读过此书'); return; }
    saveState(); renderBooks(); renderCharacters();
    toast((w.characters.find(c => c.id === charId) || {}).name + '研读完成：' + (res.realmUp ? '境界提升！' : '学识 +' + res.learned));
  } else if (e.target.dataset.act === 'delbook') {
    openModal('删除典籍', '<p>确定销毁《' + esc(book.title) + '》？研读记录一并移除。</p>', '删除', () => {
      w.books = (w.books || []).filter(b => b.id !== book.id);
      saveState(); renderBooks(); toast('典籍已销毁');
    }, true);
  }
});

/* ---------------- 文档导入事件绑定 ---------------- */
const dropzone = document.getElementById('importDropzone');
const fileInput = document.getElementById('docFileInput');

dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', e => {
  e.preventDefault(); dropzone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) readImportFile(file);
});
fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) readImportFile(fileInput.files[0]);
});

function readImportFile(file) {
  const name = (file.name || '').toLowerCase();
  const isDocx = name.endsWith('.docx');
  const isJson = /(^|\.)json$/i.test(name);
  if (isDocx) {
    // docx 本质是 zip 包，正文在 word/document.xml
    if (typeof JSZip === 'undefined') { toast('DOCX 解析库未加载，请改用 txt/md 或粘贴文本'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      JSZip.loadAsync(reader.result).then(zip => {
        const docFile = zip.file('word/document.xml');
        if (!docFile) { toast('DOCX 结构异常，未找到正文'); return; }
        return docFile.async('string').then(xml => {
          const text = docxXmlToText(xml);
          if (!text || !text.trim()) { toast('DOCX 正文为空或无法识别'); return; }
          importDraft = parseDocument(text, file.name);
          afterImportParsed(file.name, text);
        });
      }).catch(() => toast('DOCX 解析失败，文件可能已损坏'));
    };
    reader.onerror = () => toast('文件读取失败');
    reader.readAsArrayBuffer(file);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || '');
    importDraft = parseDocument(text, file.name);
    if (!importDraft) { toast('文件为空或无法识别'); return; }
    afterImportParsed(file.name, text);
  };
  reader.onerror = () => toast('文件读取失败');
  reader.readAsText(file);
}

// 从 docx 的 document.xml 提取纯文本，按段落/w:t 合并，保留换行
function docxXmlToText(xml) {
  let out = '';
  try {
    if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      const paras = doc.getElementsByTagName('w:p');
      if (paras.length) {
        for (let i = 0; i < paras.length; i++) {
          const ts = paras[i].getElementsByTagName('w:t');
          let line = '';
          for (let j = 0; j < ts.length; j++) line += (ts[j].textContent || '');
          out += line + '\n';
        }
        return out;
      }
    }
  } catch (e) { /* 回退到正则 */ }
  // 回退：正则提取 w:t，遇到 w:p 结尾补换行
  out = xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab[^>]*\/?>/g, '\t');
  out = out.replace(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g, (m, t) => t);
  out = out.replace(/<[^>]+>/g, '');
  return out.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

function afterImportParsed(fileName, text) {
  if (!importDraft) { toast('文件为空或无法识别'); return; }
  renderImportPreview(importDraft);
  toast('识别完成，共 ' + ((importDraft.factions || []).length + (importDraft.characters || []).length) + ' 项，请查看预览');
  document.getElementById('importPreviewCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

document.getElementById('loadSampleDocBtn').addEventListener('click', () => {
  document.getElementById('pasteDocText').value = SAMPLE_DOC;
  importDraft = parseDocument(SAMPLE_DOC, '示例设定.md');
  renderImportPreview(importDraft);
  toast('示例文档已载入并识别');
});

document.getElementById('parsePasteBtn').addEventListener('click', () => {
  const text = document.getElementById('pasteDocText').value;
  if (!text.trim()) { toast('请先粘贴设定文本'); return; }
  importDraft = parseDocument(text, '粘贴文本.txt');
  if (!importDraft) { toast('无法识别文本'); return; }
  renderImportPreview(importDraft);
  toast('识别完成，请查看预览');
});

document.getElementById('confirmImportBtn').addEventListener('click', () => {
  if (!importDraft) { toast('请先导入并识别文档'); return; }
  const w = draftToWorld(importDraft);
  state.worlds.push(w);
  state.activeWorldId = w.id;
  saveState(); renderAll();
  toast('已导入为新世界：' + w.name);
  document.getElementById('importPreviewCard').style.display = 'none';
  importDraft = null;
});

document.getElementById('mergeImportBtn').addEventListener('click', () => {
  if (!importDraft) { toast('请先导入并识别文档'); return; }
  openModal('合并到当前世界', '<p>将识别出的势力、种族、规则追加到当前世界「' + esc(getWorld().name) + '」？同名势力会被跳过。</p>', '合并', () => {
    const w = getWorld();
    if (importDraft.races && importDraft.races.length) {
      importDraft.races.forEach(r => {
        if (!w.races.some(x => x.name === r.name)) w.races.push(r);
      });
    }
    if (importDraft.factions && importDraft.factions.length) {
      importDraft.factions.forEach(f => {
        if (w.factions.some(x => x.name === f.name)) return;
        const nf = makeFaction(f.name, f.color || pick(PALETTE), f.traits || '', f.stats, f.raceMix || {});
        w.factions.push(nf);
      });
      w.relations = makeRelations(w.factions);
      w.baseRelations = Object.assign({}, w.relations);
      w.mapPositions = layoutPositions(w.factions);
    }
    if (importDraft.rules && importDraft.rules.length) w.rules = w.rules.concat(importDraft.rules);
    if (importDraft.notes && importDraft.notes.length) {
      importDraft.notes.forEach(n => w.culture.notes.push({ id: uid('n'), key: n.key, value: n.value }));
    }
    // 合并人物（按姓名去重）
    if (importDraft.characters && importDraft.characters.length) {
      importDraft.characters.forEach(c => {
        if (w.characters.some(x => x.name === c.name)) return;
        w.characters.push(makePerson(c.name, {
          title: c.title || '', origin: PERSON_ORIGINS.includes(c.origin) ? c.origin : '平民',
          age: Number(c.age) || 0, factionId: '', bio: c.bio || ''
        }));
      });
    }
    // 合并编年史
    if (importDraft.chronicle && importDraft.chronicle.length) {
      importDraft.chronicle.forEach(c => addChronicle(w, c));
    }
    // 补全关系
    w.factions.forEach((f, i) => w.factions.slice(i + 1).forEach(g => {
      const k = pairKey(f.id, g.id); if (!w.relations[k]) w.relations[k] = 'neutral';
    }));
    saveState(); renderAll();
    toast('已合并到当前世界');
    document.getElementById('importPreviewCard').style.display = 'none';
    importDraft = null;
  });
});

document.getElementById('cancelImportBtn').addEventListener('click', () => {
  importDraft = null;
  document.getElementById('importPreviewCard').style.display = 'none';
});

/* ---------------- 导入导出世界（原有按钮） ---------------- */
document.getElementById('exportBtn').addEventListener('click', () => {
  const w = getWorld();
  const data = JSON.stringify({ version: 1, activeWorldId: w.id, worlds: [w] }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = w.name + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('世界已导出');
});
document.getElementById('importBtn').addEventListener('click', () => {
  document.getElementById('importFile').click();
});
document.getElementById('importFile').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (data && Array.isArray(data.worlds)) {
        data.worlds.forEach(normalizeWorld);
        state.worlds = state.worlds.concat(data.worlds);
        state.activeWorldId = data.worlds[0].id;
        saveState(); renderAll(); toast('世界存档已导入');
      } else {
        const draft = parseDocument(String(reader.result), file.name);
        if (draft) {
          activeTab = 'import';
          document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'import'));
          document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-import'));
          importDraft = draft; renderImportPreview(draft);
          toast('已识别为设定文档，请确认导入');
        }
      }
    } catch (err) { toast('无法解析该存档文件'); }
    e.target.value = '';
  };
  reader.readAsText(file);
});

/* ---------------- Android WebView 文件导入桥接 ---------------- */
// 由原生层注入文件内容后调用，兼容APK内导入文档
window.onAndroidFileLoaded = function () {
  const content = window.__androidFileContent;
  const name = window.__androidFileName;
  const b64 = window.__androidFileBase64;
  window.__androidFileContent = null;
  window.__androidFileName = null;
  window.__androidFileBase64 = null;
  if (content == null || !name) return;
  const finish = text => {
    importDraft = parseDocument(text, name);
    if (!importDraft) { toast('文件无法识别'); return; }
    activeTab = 'import';
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'import'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-import'));
    renderImportPreview(importDraft);
    document.getElementById('pasteDocText').value = text;
    toast('识别完成，请查看预览');
  };
  if (/\.docx$/i.test(name) && b64 && typeof JSZip !== 'undefined') {
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      JSZip.loadAsync(bytes).then(zip => {
        const docFile = zip.file('word/document.xml');
        if (!docFile) { toast('DOCX 结构异常'); return; }
        return docFile.async('string').then(xml => finish(docxXmlToText(xml)));
      }).catch(() => toast('DOCX 解析失败'));
    } catch (e) { toast('DOCX 解码失败'); }
    return;
  }
  finish(String(content));
};

// 检测到 Android 桥接时，显示专用导入按钮
(function setupAndroidBridge() {
  if (!window.AndroidFilePicker) return;
  const zone = document.getElementById('importDropzone');
  if (!zone) return;
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary btn-small';
  btn.textContent = '从手机选择文档';
  btn.style.marginTop = '12px';
  btn.onclick = function (e) { e.stopPropagation(); window.AndroidFilePicker.pickFile(); };
  zone.parentNode.insertBefore(btn, zone.nextSibling);
})();

/* ---------------- 世界背景 / 地理 / 纪年 事件绑定 ---------------- */
const worldDescEl = document.getElementById('worldDescription');
if (worldDescEl) worldDescEl.addEventListener('input', () => {
  getWorld().description = worldDescEl.value;
  saveState();
});
const superInputEl = document.getElementById('worldSupernatural');
if (superInputEl) superInputEl.addEventListener('input', () => {
  getWorld().culture.supernatural = superInputEl.value;
  saveState();
});

// 地理：输入 / 删除 / 添加
const geoEditor = document.getElementById('geoEditor');
if (geoEditor) {
  geoEditor.addEventListener('input', e => {
    const row = e.target.closest('.geo-edit-card'); if (!row) return;
    const w = getWorld();
    const g = w.geo.find(x => x.id === row.dataset.gid); if (!g) return;
    const field = e.target.dataset.field;
    if (field === 'capacity') g.capacity = Math.max(1000, Math.round(Number(e.target.value) || GEO_CAPACITY_DEFAULT));
    else if (field === 'scale') {
      g.scale = clamp(Number(e.target.value) || 1, 0.4, 2.6);
      const valEl = row.querySelector('.geo-scale-val'); if (valEl) valEl.textContent = g.scale.toFixed(1) + '×';
      const slot = continentSlot(w.geo.indexOf(g), w.geo.length);
      g.rx = clamp(Math.round(slot.rx * g.scale), 40, 300);
      g.ry = clamp(Math.round(slot.ry * g.scale), 30, 240);
    }
    else if (field === 'type') {
      g.type = e.target.value;
      const td = GEO_TYPES[g.type] || GEO_TYPES.continent;
      const colorInput = row.querySelector('[data-field="color"]'); if (colorInput) { colorInput.value = td.color; g.color = td.color; }
      g.capacity = Math.max(1000, Math.round(GEO_CAPACITY_DEFAULT * td.capacity * (g.scale || 1)));
      g.elevation = GEO_ELEVATION_DEFAULT[g.type] != null ? GEO_ELEVATION_DEFAULT[g.type] : 320;
      renderSettings();
    }
    else if (field === 'elevation') {
      g.elevation = Math.round(Number(e.target.value) || 0);
      const tag = row.querySelector('.geo-elev-tag');
      if (tag) { tag.textContent = elevationName(g.elevation); tag.style.background = elevationColor(g.elevation); }
    }
    else if (field) g[field] = e.target.value;
    saveState();
    if (['ownerFactionId', 'type', 'scale', 'color'].includes(field)) { renderSandbox2D(); renderFactions(); }
  });
  geoEditor.addEventListener('click', e => {
    if (e.target.dataset.act !== 'del') return;
    const row = e.target.closest('.geo-edit-card'); if (!row) return;
    const w = getWorld(); w.geo = w.geo.filter(x => x.id !== row.dataset.gid);
    saveState(); renderSettings(); toast('地形已删除');
  });
}
// 添加地形弹窗：选类型 + 自定义大小 + 超凡描述，形成整体大陆的一部分
document.getElementById('addGeoBtn').addEventListener('click', () => {
  const w = getWorld();
  w.geo = w.geo || [];
  const opts = Object.keys(GEO_TYPES).map(k => '<option value="' + k + '">' + GEO_TYPES[k].icon + ' ' + GEO_TYPES[k].name + ' — ' + GEO_TYPES[k].desc + '</option>').join('');
  const body =
    '<div class="modal-field">地形类型<select id="newGeoType">' + opts + '</select></div>' +
    '<div class="modal-field">名称<input type="text" id="newGeoName" placeholder="留空则自动生成"></div>' +
    '<div class="modal-field">自定义大小 <b id="newGeoScaleVal">1.0×</b><input type="range" id="newGeoScale" min="0.4" max="2.6" step="0.1" value="1"></div>' +
    '<div class="modal-field">描述<input type="text" id="newGeoDesc" placeholder="地貌、气候、物产"></div>' +
    '<div class="modal-field">✦ 超凡描述<input type="text" id="newGeoSuper" placeholder="该地的超凡力量/异象/传说（可留空）"></div>';
  openModal('新增地形（大陆/海洋/山川…）', body, '添加', () => {
    const type = document.getElementById('newGeoType').value;
    const scale = clamp(Number(document.getElementById('newGeoScale').value) || 1, 0.4, 2.6);
    const g = makeGeo(w, {
      type: type, scale: scale,
      name: document.getElementById('newGeoName').value.trim() || '',
      desc: document.getElementById('newGeoDesc').value.trim(),
      supernatural: document.getElementById('newGeoSuper').value.trim()
    });
    w.geo.push(g);
    layoutDomains(w);
    if (!w.isBlank) seedLocalPowers(w, g);
    saveState(); renderSettings(); renderSandbox2D();
    toast('已添加' + (GEO_TYPES[type] || GEO_TYPES.continent).name + '「' + g.name + '」');
  });
  const scaleEl = document.getElementById('newGeoScale');
  const scaleVal = document.getElementById('newGeoScaleVal');
  if (scaleEl && scaleVal) scaleEl.addEventListener('input', () => { scaleVal.textContent = Number(scaleEl.value).toFixed(1) + '×'; });
});

// 纪年：输入 / 删除 / 添加
const tlEditor = document.getElementById('timelineEditor');
if (tlEditor) {
  tlEditor.addEventListener('input', e => {
    const row = e.target.closest('.timeline-row'); if (!row) return;
    const t = getWorld().timeline.find(x => x.id === row.dataset.tid); if (!t) return;
    const field = e.target.dataset.field;
    if (field === 'year') t.year = Number(e.target.value) || 0;
    else if (field) t[field] = e.target.value;
    if (field === 'year') getWorld().timeline.sort((a, b) => a.year - b.year);
    saveState();
  });
  tlEditor.addEventListener('click', e => {
    if (e.target.dataset.act !== 'del') return;
    const row = e.target.closest('.timeline-row'); if (!row) return;
    const w = getWorld(); w.timeline = w.timeline.filter(x => x.id !== row.dataset.tid);
    saveState(); renderSettings(); toast('纪年已删除');
  });
}
document.getElementById('addTimelineBtn').addEventListener('click', () => {
  const w = getWorld();
  w.timeline.push({ id: uid('tl'), year: w.turn, title: '新纪元', desc: '' });
  w.timeline.sort((a, b) => a.year - b.year);
  saveState(); renderSettings();
});

// 诸天星球编辑
const cosmosEditor = document.getElementById('cosmosEditor');
if (cosmosEditor) {
  cosmosEditor.addEventListener('input', e => {
    const cardEl = e.target.closest('.cosmos-card'); if (!cardEl) return;
    const w = getWorld();
    const b = (w.cosmos.bodies || []).find(x => x.id === cardEl.dataset.bid); if (!b) return;
    if (e.target.dataset.bfield) {
      const f = e.target.dataset.bfield;
      b[f] = (f === 'size' || f === 'orbit') ? (Number(e.target.value) || 1) : e.target.value;
    } else if (e.target.dataset.ctfield) {
      const row = e.target.closest('.continent-row'); if (!row) return;
      const ct = (b.continents || []).find(x => x.id === row.dataset.ctid); if (!ct) return;
      ct[e.target.dataset.ctfield] = e.target.value;
    }
    saveState();
  });
  cosmosEditor.addEventListener('change', e => {
    if (e.target.dataset.bfield === 'ownerFactionId' || e.target.dataset.ctfield === 'ownerFactionId') {
      cosmosEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  cosmosEditor.addEventListener('click', e => {
    const cardEl = e.target.closest('.cosmos-card'); if (!cardEl) return;
    const w = getWorld();
    const b = (w.cosmos.bodies || []).find(x => x.id === cardEl.dataset.bid); if (!b) return;
    const act = e.target.dataset.bact;
    if (act === 'delBody') {
      w.cosmos.bodies = w.cosmos.bodies.filter(x => x.id !== b.id);
      saveState(); renderCosmosEditor(); toast('星球已删除');
    } else if (act === 'addContinent') {
      b.continents = b.continents || [];
      b.continents.push({ id: uid('ct'), name: '新大陆', ownerFactionId: '', desc: '', color: pick(PALETTE), seed: Math.floor(Math.random() * 20) + 1 });
      saveState(); renderCosmosEditor();
    } else if (e.target.dataset.ctact === 'delContinent') {
      const row = e.target.closest('.continent-row');
      b.continents = (b.continents || []).filter(x => x.id !== row.dataset.ctid);
      saveState(); renderCosmosEditor();
    }
  });
}
const addBodyBtn = document.getElementById('addBodyBtn');
if (addBodyBtn) addBodyBtn.addEventListener('click', () => {
  const w = getWorld();
  w.cosmos = w.cosmos || { bodies: [] };
  w.cosmos.bodies = w.cosmos.bodies || [];
  const idx = w.cosmos.bodies.length;
  w.cosmos.bodies.push({
    id: uid('body'), name: '新星球 ' + (idx + 1), color: pick(PALETTE), size: 1,
    orbit: 3.5 + idx * 1.6, angle: idx * 1.7, speed: 0.05, ownerFactionId: '', desc: '', continents: []
  });
  saveState(); renderCosmosEditor(); toast('星球已添加，可在 3D 宇宙视图查看');
});

// 在地图上直接添加地区
const addMapGeoBtn = document.getElementById('addMapGeoBtn');
if (addMapGeoBtn) addMapGeoBtn.addEventListener('click', () => {
  const w = getWorld();
  w.geo = w.geo || [];
  const opts = Object.keys(GEO_TYPES).map(k => '<option value="' + k + '">' + GEO_TYPES[k].icon + ' ' + GEO_TYPES[k].name + ' — ' + GEO_TYPES[k].desc + '</option>').join('');
  const body =
    '<div class="modal-field">地形类型<select id="newGeoType">' + opts + '</select></div>' +
    '<div class="modal-field">名称<input type="text" id="newGeoName" placeholder="留空则自动生成"></div>' +
    '<div class="modal-field">自定义大小 <b id="newGeoScaleVal">1.0×</b><input type="range" id="newGeoScale" min="0.4" max="2.6" step="0.1" value="1"></div>' +
    '<div class="modal-field">✦ 超凡描述<input type="text" id="newGeoSuper" placeholder="该地的超凡力量/异象/传说（可留空）"></div>';
  openModal('新增地形（大陆/海洋/山川…）', body, '添加', () => {
    const type = document.getElementById('newGeoType').value;
    const scale = clamp(Number(document.getElementById('newGeoScale').value) || 1, 0.4, 2.6);
    const g = makeGeo(w, {
      type: type, scale: scale,
      name: document.getElementById('newGeoName').value.trim() || '',
      supernatural: document.getElementById('newGeoSuper').value.trim()
    });
    w.geo.push(g);
    layoutDomains(w);
    if (!w.isBlank) seedLocalPowers(w, g);
    saveState(); renderSettings();
    if (sandboxView === '2d') renderSandbox2D();
    toast('已添加' + (GEO_TYPES[type] || GEO_TYPES.continent).name + '「' + g.name + '」');
  });
  const scaleEl = document.getElementById('newGeoScale');
  const scaleVal = document.getElementById('newGeoScaleVal');
  if (scaleEl && scaleVal) scaleEl.addEventListener('input', () => { scaleVal.textContent = Number(scaleEl.value).toFixed(1) + '×'; });
});

// 诸天宇宙：返回上级
const cosmosBackBtn = document.getElementById('cosmosBackBtn');
if (cosmosBackBtn) cosmosBackBtn.addEventListener('click', () => { exitToUniverse(); });

/* ---------------- 空白世界引导 ---------------- */
document.addEventListener('click', e => {
  const step = e.target.closest && e.target.closest('.blank-step');
  if (!step) return;
  const tab = document.querySelector('.tab[data-tab="' + step.dataset.goto + '"]');
  if (tab) tab.click();
  const content = document.getElementById('content');
  if (content) content.scrollTop = 0;
});

/* ---------------- 界面缩放控件事件 ---------------- */
const zoomOutBtn = document.getElementById('zoomOutBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const zoomLabel = document.getElementById('zoomLabel');
if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => stepUiScale(-1));
if (zoomInBtn) zoomInBtn.addEventListener('click', () => stepUiScale(1));
if (zoomLabel) zoomLabel.addEventListener('click', () => applyUiScale(1, true));

/* ---------------- 因果链 事件绑定 ---------------- */
const causalityFilterEl2 = document.getElementById('causalityFilter');
if (causalityFilterEl2) causalityFilterEl2.addEventListener('change', renderCausality);
const clearCauBtn = document.getElementById('clearCausalityBtn');
if (clearCauBtn) clearCauBtn.addEventListener('click', () => {
  const w = getWorld();
  openModal('清空因果链', '<p>确定清空全部 ' + (w.causality || []).length + ' 条因果记录？此操作不可恢复。</p>', '清空', () => {
    w.causality = [];
    saveState(); renderCausality(); toast('因果链已清空');
  }, true);
});

/* ---------------- 机构沿革 事件绑定 ---------------- */
const institutionEditor = document.getElementById('institutionEditor');
if (institutionEditor) {
  // 切换政体（手动，记入因果）
  institutionEditor.addEventListener('change', e => {
    if (e.target.dataset.ia !== 'regime') return;
    const w = getWorld();
    const f = w.factions.find(x => x.id === e.target.dataset.fid);
    if (!f || f.regime === e.target.value) return;
    const oldName = REGIMES[f.regime].name;
    f.regime = e.target.value;
    f.regimeTurn = w.turn;
    f.bureaus = initialBureaus(f.regime, w.turn);
    f.regimeHistory = f.regimeHistory || [];
    f.regimeHistory.push({ turn: w.turn, from: oldName, to: REGIMES[f.regime].name, cause: '统治者手动改革' });
    addCausality(w, { type: 'regime', cause: '统治者手动改革', effect: f.name + '由' + oldName + '改为' + REGIMES[f.regime].name + '，部门重组', factionIds: [f.id] });
    pushLog(w, '政变', f.name + '推行改革，' + oldName + '改为' + REGIMES[f.regime].name + '。');
    saveState(); renderInstitutions(); toast('政体已变更，部门已重组');
  });
  institutionEditor.addEventListener('click', e => {
    const w = getWorld();
    const act = e.target.dataset.ia;
    const fid = e.target.dataset.fid;
    const f = w.factions.find(x => x.id === fid);
    if (!f) return;
    if (act === 'addBureau') {
      const missing = BUREAU_KEYS.filter(k => !(f.bureaus || []).some(b => b.key === k && b.status === 'active'));
      if (!missing.length) { toast('所有部门均已设立'); return; }
      const key = missing[0];
      f.bureaus = f.bureaus || [];
      f.bureaus.push({ key: key, foundedTurn: w.turn, status: 'active' });
      if (Math.random() < 0.8) appointOfficial(w, f, key, '统治者增设机构');
      addCausality(w, { type: 'bureau', cause: '统治者增设机构', effect: f.name + '新设「' + BUREAUS[key].name + '」', factionIds: [f.id] });
      saveState(); renderInstitutions(); toast('已新设部门');
    } else if (act === 'abolish') {
      const key = e.target.dataset.bureau;
      const def = BUREAUS[key];
      openModal('裁撤部门', '<p>确定裁撤' + esc(f.name) + '的「' + esc(def.name) + '」？其主事将去职。</p>', '裁撤', () => {
        const b = (f.bureaus || []).find(x => x.key === key && x.status === 'active');
        if (b) { b.status = 'abolished'; b.abolishedTurn = w.turn; }
        const head = bureauHead(w, f, key);
        if (head) { head.bureauId = ''; head.tenureEnd = w.turn; pushLifeEvent(w, head, '所掌「' + def.name + '」被裁撤，去职赋闲。', { cause: '机构裁撤', impact: '失去职位' }); }
        addCausality(w, { type: 'bureau', cause: '统治者精简机构', effect: f.name + '裁撤「' + def.name + '」', factionIds: [f.id] });
        saveState(); renderInstitutions(); toast('部门已裁撤');
      }, true);
    }
  });
}

/* ---------------- 体系演化倾向 事件绑定 ---------------- */
const evolutionEditor = document.getElementById('evolutionEditor');
if (evolutionEditor) evolutionEditor.addEventListener('change', e => {
  if (!e.target.dataset.evo) return;
  const w = getWorld();
  w.evolution = w.evolution || {};
  w.evolution.systemPolicy = e.target.dataset.evo;
  saveState(); renderEvolutionEditor(); renderOverview();
  toast('体系演化倾向已更新');
});

/* ---------------- v7：时间单位 / 派系谱系 事件绑定 ---------------- */
function syncTimeUnitUI() {
  const w = getWorld();
  const unit = w.timeUnit || 'year';
  const sel = document.getElementById('timeUnitSelect');
  if (sel) sel.value = unit;
  const stepBtn = document.getElementById('stepBtn');
  if (stepBtn) stepBtn.textContent = (TIME_UNITS[unit] || TIME_UNITS.year).label;
  const step10Btn = document.getElementById('step10Btn');
  if (step10Btn) step10Btn.textContent = '连续 10 ' + (TIME_UNITS[unit] || TIME_UNITS.year).name;
}
const timeUnitSelect = document.getElementById('timeUnitSelect');
if (timeUnitSelect) timeUnitSelect.addEventListener('change', () => {
  const w = getWorld();
  w.timeUnit = TIME_UNITS[timeUnitSelect.value] ? timeUnitSelect.value : 'year';
  saveState();
  syncTimeUnitUI();
  renderOverview();
  toast('推演单位已切换为「按' + (TIME_UNITS[w.timeUnit] || TIME_UNITS.year).name + '推演」');
});

const cliqueEditor = document.getElementById('cliqueEditor');
if (cliqueEditor) {
  // 输入：派系/组织字段
  cliqueEditor.addEventListener('input', e => {
    const block = e.target.closest('.faction-clique-block'); if (!block) return;
    const f = getWorld().factions.find(x => x.id === block.dataset.fid); if (!f) return;
    const cqCard = e.target.closest('.clique-card');
    const orgCard = e.target.closest('.suborg-card');
    const field = e.target.dataset.cqfield || e.target.dataset.orgfield;
    if (cqCard) {
      const cq = (f.cliques || []).find(c => c.id === cqCard.dataset.cqid); if (!cq) return;
      if (field === 'influence' || field === 'loyalty') {
        cq[field] = clamp(Number(e.target.value) || 0, 0, 100);
        const val = cqCard.querySelector('.clique-val[data-for="' + field + '"]');
        if (val) val.textContent = cq[field];
      } else cq[field] = e.target.value;
    } else if (orgCard) {
      const org = (f.subOrgs || []).find(o => o.id === orgCard.dataset.orgid); if (!org) return;
      if (field === 'influence') org.influence = clamp(Number(e.target.value) || 0, 0, 100);
      else org[field] = e.target.value;
    }
    saveState();
  });
  // 点击：添加/删除派系与组织
  cliqueEditor.addEventListener('click', e => {
    const w = getWorld();
    const addCq = e.target.dataset.cqadd, addOrg = e.target.dataset.orgadd;
    if (addCq || addOrg) {
      const f = w.factions.find(x => x.id === (addCq || addOrg)); if (!f) return;
      if (addCq) {
        f.cliques = f.cliques || [];
        f.cliques.push(makeClique(null, pick(CLIQUE_IDEO_KEYS), randInt(15, 35), { foundedTurn: w.turn }));
        assignCliqueLeaders(w, f);
        toast('派系已添加');
      } else {
        f.subOrgs = f.subOrgs || [];
        const o = makeSubOrg(pick(SUBORG_TYPE_KEYS), null, randInt(10, 30), { foundedTurn: w.turn });
        o.desc = SUBORG_TYPES[o.type].desc;
        f.subOrgs.push(o);
        assignSubOrgLeaders(w, f);
        toast('家族/宗门已添加');
      }
      saveState(); renderCliques(); return;
    }
    const delCq = e.target.dataset.cqact === 'del' && e.target.closest('.clique-card');
    const delOrg = e.target.dataset.orgact === 'del' && e.target.closest('.suborg-card');
    if (delCq || delOrg) {
      const block = e.target.closest('.faction-clique-block');
      const f = w.factions.find(x => x.id === block.dataset.fid); if (!f) return;
      if (delCq) { const id = delCq.dataset.cqid; f.cliques = (f.cliques || []).filter(c => c.id !== id); }
      else { const id = delOrg.dataset.orgid; f.subOrgs = (f.subOrgs || []).filter(o => o.id !== id); }
      saveState(); renderCliques(); return;
    }
  });
}

// 初始化：先恢复缩放（在渲染前应用，避免首帧闪烁），再渲染全部
applyUiScale(loadUiScale(), false);
syncTimeUnitUI();
renderAll();
// v12：异步从 IndexedDB 恢复大容量存档（若比 localStorage 镜像更新则热替换）
if (typeof loadFromIDB === 'function') loadFromIDB();