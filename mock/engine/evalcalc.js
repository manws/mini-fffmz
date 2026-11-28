const { TODAY, addDays, avg, round, wilson, pct, dayIndex } = require('./utils');
const { statusLabel, blocksOf } = require('./common');
const { plannedDays } = require('./actions');
const { taskState } = require('./schedule');

const LAYERS = ['不分层', '入组控制状态', '病因', '目标档位', '回答来源'];
const CALS = ['入组固定目标', '结果当日有效目标'];
const EVENT_TYPES = ['卒中', 'TIA', '心梗', '死亡', '非计划住院', '急诊', '大出血', '临床相关非大出血', '血糖<3.0', '严重低血糖'];
const STATES = ['达标', '未达标', '缺失'];

const isGone = p => ['死亡', '已退出'].includes(statusLabel(p));
const isDue = p => !!p.d0 && (addDays(p.d0, 104) < TODAY || !!p.evalDone);
const isMature104 = p => !!p.d0 && addDays(p.d0, 104) < TODAY;
const evalDate = p => (p.eval && p.eval.date) || (p.d0 ? addDays(p.d0, 90) : TODAY);
const homeEnd = p => (p.d0 ? addDays(p.d0, 89) : TODAY);

function isOfficeInclusive(t) {
  return !!(t && (t.bpTier === '脑出血后' || String(t.office || '').startsWith('≤')));
}
function checkOfficeBp(sbp, dbp, t) {
  if (!Number.isFinite(sbp) || !Number.isFinite(dbp) || !Number.isFinite(t.officeS)) return false;
  return isOfficeInclusive(t) ? (sbp <= t.officeS && dbp <= t.officeD) : (sbp < t.officeS && dbp < t.officeD);
}

function control0(p) {
  const t = p.targets || {};
  const b = p.base || {};
  if (!Number.isFinite(b.sbp0) || !Number.isFinite(t.officeS)) return '未知';
  return checkOfficeBp(b.sbp0, b.dbp0, t) ? '入组已控制' : '入组未控制';
}
function etiology(p) {
  if (/TIA/.test(p.event || '')) return 'TIA';
  return p.toast || '未知';
}
const tierOf = p => (p.targets && p.targets.bpTier) || '一般目标';
const sourceOf = p => (/照护者/.test(p.answerer || '') || (/女儿|儿子|儿媳|配偶/.test(p.answerer || '') && !/本人/.test(p.answerer || '')) ? '照护者' : '患者');

function layerOf(p, L) {
  if (L === '入组控制状态') return control0(p);
  if (L === '病因') return etiology(p);
  if (L === '目标档位') return tierOf(p);
  if (L === '回答来源') return sourceOf(p);
  return '全部';
}

const validPlans = (s, p) => (s.plans[p.id] || []).filter(v => !['草稿', '已作废草稿'].includes(v.status) && v.targets && v.effective);
function fixedTargets(s, p) {
  const v1 = validPlans(s, p).slice().sort((a, b) => (a.version || 0) - (b.version || 0))[0];
  return (v1 && v1.targets) || p.targets || {};
}
function effectiveTargets(s, p, date) {
  const v = validPlans(s, p).filter(x => x.effective <= date).sort((a, b) => b.effective.localeCompare(a.effective) || (b.version || 0) - (a.version || 0))[0];
  return (v && v.targets) || p.targets || {};
}

const has = v => v !== null && v !== undefined && v !== '';
const alive = p => p.life !== '死亡';
const ldlDropPct = p => {
  const u = p.base && p.base.ldlUntreated;
  const v = p.eval && p.eval.ldl90;
  return Number.isFinite(u) && u > 0 && Number.isFinite(v) ? round(((u - v) / u) * 100, 1) : null;
};

const METRICS = [
  {
    k: 'office',
    label: '主要结局：规范诊室血压达标',
    app: p => alive(p),
    v: p => (has(p.eval.sbp90) && has(p.eval.dbp90) ? `${p.eval.sbp90}/${p.eval.dbp90}` : null),
    ok: (p, t) => checkOfficeBp(p.eval.sbp90, p.eval.dbp90, t),
    tg: t => `${isOfficeInclusive(t) ? '≤' : '<'}${t.officeS}/${t.officeD}`,
    date: evalDate,
  },
  {
    k: 'home',
    label: '家庭血压达标（D90前监测块）',
    app: p => alive(p),
    v: p => (has(p.eval.homeS90) ? `${p.eval.homeS90}${has(p.eval.homeD90) ? `/${p.eval.homeD90}` : ''}` : null),
    ok: (p, t) => p.eval.homeS90 < t.homeS && (!has(p.eval.homeD90) || p.eval.homeD90 < t.homeD),
    tg: t => `<${t.homeS}/${t.homeD}`,
    date: homeEnd,
  },
  {
    k: 'ldl',
    label: 'LDL-C 绝对目标达标',
    app: p => alive(p),
    v: p => (has(p.eval.ldl90) ? p.eval.ldl90 : null),
    ok: (p, t) => p.eval.ldl90 < t.ldl,
    tg: t => `<${t.ldl}`,
    date: evalDate,
  },
  {
    k: 'ldlDrop',
    label: 'LDL-C 相对降幅达标（>50%）',
    app: p => alive(p) && Number.isFinite(p.base && p.base.ldlUntreated),
    v: p => { const d = ldlDropPct(p); return d === null ? null : `${d}%`; },
    ok: (p, t) => ldlDropPct(p) > (t.ldlDrop || 50),
    tg: t => `降幅>${t.ldlDrop || 50}%`,
    date: evalDate,
  },
  {
    k: 'ldlJoint',
    label: 'LDL-C 联合达标（绝对值+降幅）',
    app: (p, t) => alive(p) && !!t.ldl && !!(t.ldlDrop || 50),
    v: p => {
      const hasAbs = has(p.eval.ldl90);
      const d = ldlDropPct(p);
      if (!hasAbs && d === null) return null;
      return `${hasAbs ? p.eval.ldl90 : '缺失'} / ${d !== null ? d + '%' : '基线未明'}`;
    },
    customState: (p, t) => {
      const okAbs = has(p.eval.ldl90) ? p.eval.ldl90 < t.ldl : null;
      const d = ldlDropPct(p);
      const okDrop = d !== null ? d > (t.ldlDrop || 50) : null;
      if (okAbs === true && okDrop === true) return '达标';
      if (okAbs === false || okDrop === false) return '未达标';
      return '缺失';
    },
    tg: t => `<${t.ldl} 且降幅>${t.ldlDrop || 50}%`,
    date: evalDate,
  },
  {
    k: 'hba1c',
    label: 'HbA1c 达标（糖尿病患者）',
    app: (p, t) => alive(p) && !!t.hba1c,
    v: p => (has(p.eval.hba1c90) ? p.eval.hba1c90 : null),
    ok: (p, t) => p.eval.hba1c90 < t.hba1c,
    tg: t => `<${t.hba1c}%`,
    date: evalDate,
  },
  {
    k: 'mrs',
    label: 'mRS 0-2 良好功能结局',
    app: () => true,
    v: p => (has(p.eval.mrs90) ? p.eval.mrs90 : null),
    ok: p => p.eval.mrs90 <= 2,
    tg: () => '0-2',
    date: evalDate,
  },
  {
    k: 'smoke',
    label: '戒烟（基线吸烟者未吸烟）',
    app: p => alive(p) && p.smoke0 === '吸烟',
    v: p => p.eval.smoke90 || null,
    ok: p => p.eval.smoke90 === '未吸烟',
    tg: () => '未吸烟',
    date: evalDate,
  },
  {
    k: 'adherence',
    label: '近7天无自行用药偏离',
    app: p => alive(p),
    v: p => (p.eval.adherence === '无偏离' || p.eval.adherence === '有偏离' ? p.eval.adherence : null),
    ok: p => p.eval.adherence === '无偏离',
    tg: () => '无偏离',
    date: evalDate,
  },
];

const EVAL_ITEMS = [
  { k: 'bp90', label: '规范诊室血压', applies: alive, get: e => (e.sbp90 ? `${e.sbp90}/${e.dbp90}` : null), hint: '收缩压/舒张压（如 128/78）' },
  { k: 'homeS90', label: 'D90前家庭收缩压均值', applies: alive, get: e => e.homeS90 ?? null, hint: '合格监测块均值' },
  { k: 'ldl90', label: 'LDL-C', applies: alive, get: e => e.ldl90 ?? null, lab: 'LDL-C' },
  { k: 'hba1c90', label: 'HbA1c', applies: p => alive(p) && !!(p.targets && p.targets.hba1c), get: e => e.hba1c90 ?? null, lab: 'HbA1c' },
  { k: 'mrs90', label: '标准 mRS（D90内死亡记6）', applies: () => true, get: e => e.mrs90 ?? null, opts: ['0', '1', '2', '3', '4', '5', '6'] },
  { k: 'selfcare90', label: '功能：生活自理', applies: alive, get: e => e.selfcare90 || null, opts: ['独立', '部分协助', '完全协助'] },
  { k: 'walk90', label: '功能：行走', applies: alive, get: e => e.walk90 || null, opts: ['独立', '需辅助器具或人员', '不能行走'] },
  { k: 'bed90', label: '功能：离床', applies: alive, get: e => e.bed90 || null, opts: ['独立', '需帮助', '卧床'] },
  { k: 'weight90', label: '体重（kg）', applies: alive, get: e => e.weight90 ?? null },
  { k: 'adherence', label: '用药执行', applies: alive, get: e => e.adherence || null, opts: ['无偏离', '有偏离', '无法判断'] },
  { k: 'meds90', label: '当前用药（逐药核对）', applies: alive, get: e => e.meds90 || null, hint: '药名 规格 剂量 频次；与计划差异' },
  { k: 'smoke90', label: '吸烟状态', applies: p => alive(p) && /吸烟/.test(p.smoke0) && !/已戒|不吸烟/.test(p.smoke0), get: e => e.smoke90 || null, opts: ['未吸烟', '仍吸烟'] },
  { k: 'life90', label: '生命状态', applies: () => true, get: (e, p) => e.life90 || (p && p.life === '死亡' ? '死亡' : null), opts: ['存活', '死亡', '无法核实'] },
  { k: 'coverage', label: '事件覆盖', applies: () => true, get: e => (e.coverage ? `${e.coverage}${e.coverageDate ? `（最后核实 ${e.coverageDate}）` : ''}` : null), opts: ['已覆盖至D90', '部分覆盖', '未能核实'], withDate: '最后核实日期' },
  { k: 'exp90', label: '体验访谈', applies: alive, get: e => e.exp90 || null, opts: ['已完成（患者）', '已完成（照护者）', '拒绝', '无法联系'] },
  { k: 'next90', label: '后续管理', applies: () => true, get: e => e.next90 || null, opts: ['继续本门诊管理', '转常规门诊', '转社区随访', '结束管理'] },
];

function stateOf(s, p, m, cal) {
  const t = cal === '结果当日有效目标' ? effectiveTargets(s, p, m.date(p)) : fixedTargets(s, p);
  if (!m.app(p, t)) return { st: '不适用', t };
  if (m.customState) return { st: m.customState(p, t), t };
  if (m.v(p) === null) return { st: '缺失', t };
  return { st: m.ok(p, t) ? '达标' : '未达标', t };
}

function metricStat(s, ps, m, cal) {
  const rows = ps.map(p => ({ p, ...stateOf(s, p, m, cal) })).filter(r => r.st !== '不适用');
  const applicableCount = rows.length;
  const x = rows.filter(r => r.st === '达标').length;
  const n = rows.filter(r => r.st !== '缺失').length;
  const ci = wilson(x, n);
  return {
    x,
    n,
    applicableCount,
    unmetCount: n - x,
    rate: n ? pct(x / n) : '-',
    allAppRate: applicableCount ? pct(x / applicableCount) : '-',
    pctNum: n ? Math.round((x / n) * 100) : 0,
    ciText: ci ? `${pct(ci[0])}~${pct(ci[1])}` : '-',
    missCount: rows.filter(r => r.st === '缺失').length,
    missReason: rows.filter(r => r.st === '缺失').map(r => r.p.eval.missing || '未取得或未明').join('；').slice(0, 60),
    rows,
    ci,
  };
}

function change(ps, f) {
  const d = ps.map(f).filter(Number.isFinite);
  const n = d.length;
  if (!n) return { n: 0, mean: null, sd: null, ci: null, text: '-' };
  const mean = avg(d);
  const sd = n > 1 ? Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)) : 0;
  const h = n > 1 ? (1.96 * sd) / Math.sqrt(n) : 0;
  const m = round(mean);
  const s = round(sd);
  const c0 = round(mean - h);
  const c1 = round(mean + h);
  return { n, mean: m, sd: s, ci: [c0, c1], text: `${m > 0 ? '+' : ''}${m}（SD ${s}，95%CI ${c0}~${c1}）` };
}

const sbpChange = p => (Number.isFinite(p.eval.sbp90) && Number.isFinite(p.base.sbp0) ? p.eval.sbp90 - p.base.sbp0 : null);
const dbpChange = p => (Number.isFinite(p.eval.dbp90) && Number.isFinite(p.base.dbp0) ? p.eval.dbp90 - p.base.dbp0 : null);
const homeChange = p => (Number.isFinite(p.eval.homeS90) && Number.isFinite(p.base.homeS0) ? p.eval.homeS90 - p.base.homeS0 : null);
const homeDChange = p => (Number.isFinite(p.eval.homeD90) && Number.isFinite(p.base.homeD0) ? p.eval.homeD90 - p.base.homeD0 : null);
const ldlChange = p => (Number.isFinite(p.eval.ldl90) && Number.isFinite(p.base.ldl0) ? round(p.eval.ldl90 - p.base.ldl0, 2) : null);
const hba1cChange = p => (Number.isFinite(p.eval.hba1c90) && Number.isFinite(p.base.hba1c0) ? round(p.eval.hba1c90 - p.base.hba1c0, 2) : null);
const weightChange = p => (Number.isFinite(p.eval.weight90) && Number.isFinite(p.base.weight0) ? round(p.eval.weight90 - p.base.weight0, 1) : null);
const bmiChange = p => {
  const h = p.base && p.base.height;
  if (!Number.isFinite(p.eval.weight90) || !Number.isFinite(p.base.weight0) || !Number.isFinite(h) || h <= 0) return null;
  const m2 = (h / 100) * (h / 100);
  return round(p.eval.weight90 / m2 - p.base.weight0 / m2, 2);
};

function groupBy(ps, L) {
  const map = new Map();
  ps.forEach(p => {
    const g = layerOf(p, L);
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(p);
  });
  return [...map.entries()];
}

function mrsStats(ps) {
  const have = ps.filter(p => Number.isFinite(p.eval.mrs90));
  const dist = [0, 1, 2, 3, 4, 5, 6].map(k => have.filter(p => p.eval.mrs90 === k).length);
  const max = Math.max(1, ...dist);
  const good = have.filter(p => p.eval.mrs90 <= 2).length;
  const ci = wilson(good, have.length);
  const trans = [0, 1, 2, 3, 4, 5].map(a => [0, 1, 2, 3, 4, 5, 6].map(b => have.filter(p => p.mrs0 === a && p.eval.mrs90 === b).length));
  return {
    n: have.length,
    dist: dist.map((v, i) => ({ score: i, count: v, heightPct: Math.max(6, Math.round((v / max) * 75)) })),
    good,
    goodRate: have.length ? pct(good / have.length) : '-',
    ciText: ci ? `${pct(ci[0])}~${pct(ci[1])}` : '-',
    trans,
    miss: ps.length - have.length,
  };
}

function funcStats(ps) {
  const alivePs = ps.filter(alive);
  const build = (key, opts) => ({
    opts: opts.map(o => ({ label: o, count: alivePs.filter(p => p.eval && p.eval[key] === o).length })),
    miss: alivePs.filter(p => !p.eval || !opts.includes(p.eval[key])).length,
  });
  return {
    totalAlive: alivePs.length,
    selfcare: build('selfcare90', ['独立', '部分协助', '完全协助']),
    walk: build('walk90', ['独立', '需辅助器具或人员', '不能行走']),
    bed: build('bed90', ['独立', '需帮助', '卧床']),
  };
}

function eventStats(s, ps) {
  const ids = new Map(ps.map(p => [p.id, p]));
  const ev = s.events.filter(e => ids.has(e.pid) && e.status !== '已排除').filter(e => {
    const p = ids.get(e.pid);
    return !e.date || !p.d0 || e.date <= addDays(p.d0, 90);
  });
  return EVENT_TYPES.map(t => {
    const list = ev.filter(e => e.type === t || (t === '卒中' && /卒中/.test(e.type)));
    return { type: t, events: list.length, pts: new Set(list.map(e => e.pid)).size };
  });
}

function processStats(s, ps) {
  let due = 0;
  let done = 0;
  let blocks = 0;
  let validBlocks = 0;
  ps.filter(p => p.d0).forEach(p => {
    const end = addDays(p.d0, 90);
    const days = plannedDays(s, p.id).filter(d => d < TODAY && d <= end);
    due += days.length;
    days.forEach(d => {
      if (s.bp.filter(r => r.pid === p.id && r.date === d && !r.teaching && r.kind !== '症状加测').length >= 2) done += 1;
    });
    blocksOf(s, p).filter(b => b.task.we < TODAY && b.task.status !== '已终止').forEach(b => {
      blocks += 1;
      if (b.stats.valid) validBlocks += 1;
    });
  });

  const mature = ps.filter(isMature104);
  const matureAliveDone = mature.filter(p => p.evalDone && alive(p)).length;
  const matureDeathDone = mature.filter(p => p.evalDone && !alive(p)).length;
  const matureDone = matureAliveDone + matureDeathDone;

  const ids = new Set(ps.map(p => p.id));
  const contacts = s.contacts.filter(c => ids.has(c.pid));
  const dueTasks = s.tasks.filter(t => ids.has(t.pid) && t.we < TODAY && t.status !== '已终止');
  const doneT = dueTasks.filter(t => t.status === '已完成').length;
  const overdue = dueTasks.filter(t => taskState(t) === '超窗').length;

  const subRate = type => {
    const sub = dueTasks.filter(t => t.type === type);
    const ok = sub.filter(t => t.status === '已完成').length;
    return { due: sub.length, done: ok, rate: sub.length ? pct(ok / sub.length) : '-' };
  };
  const nodeFollow = subRate('节点随访');
  const weeklyFollow = subRate('每周随访');
  const recheckFollow = subRate('复查');

  const w = s.meta.usageWeeks || { active: 0, total: 0 };
  return {
    matureTotal: mature.length,
    matureDone,
    matureAliveDone,
    matureDeathDone,
    d90CoreRate: mature.length ? pct(matureDone / mature.length) : '-',
    due,
    done,
    dayRate: due ? pct(done / due) : '-',
    blocks,
    validBlocks,
    invalidBlocks: blocks - validBlocks,
    blockRate: blocks ? pct(validBlocks / blocks) : '-',
    weeks: w,
    weekRate: w.total ? pct(w.active / w.total) : '-',
    dueTasks: dueTasks.length,
    doneTasks: doneT,
    taskRate: dueTasks.length ? pct(doneT / dueTasks.length) : '-',
    nodeFollow,
    weeklyFollow,
    recheckFollow,
    overdue,
    contactCount: contacts.length,
    contactMinutes: contacts.reduce((a, c) => a + (c.minutes || 0), 0),
  };
}

const SCALE = [1, 2, 3, 4, 5];
const WILL = ['愿意', '不确定', '不愿意'];
function expStats(list) {
  const scale = k => ({
    dist: SCALE.map(v => ({ score: v, count: list.filter(x => x[k] === v).length })),
    unk: list.filter(x => !SCALE.includes(x[k])).length,
  });
  return {
    n: list.length,
    ease: scale('ease'),
    help: scale('help'),
    burden: scale('burden'),
    willing: WILL.map(w => ({ label: w, count: list.filter(x => x.willing === w).length })),
  };
}

function csvCell(v) {
  const t = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

function buildTables(s, ps, withName, from, to) {
  const id = p => [p.code, ...(withName ? [p.name] : [])];
  const idH = ['研究编号', ...(withName ? ['姓名'] : [])];
  const inRange = d => (!from || (d && d >= from)) && (!to || (d && d <= to));
  const byPid = new Map(ps.map(p => [p.id, p]));
  const T = {};
  T['患者表'] = [
    [...idH, '管理阶段', 'D0', '天数', '事件类型', '诊断', '病因', '入组控制状态', '目标档位', '回答来源', '入组mRS', '入组吸烟', '基线诊室收缩压', '基线诊室舒张压', '基线家庭收缩压', '基线LDL-C', '未治疗LDL-C', '基线HbA1c', '基线体重kg'],
    ...ps.map(p => [...id(p), statusLabel(p), p.d0, dayIndex(p), p.event, p.diagnosis, etiology(p), control0(p), tierOf(p), sourceOf(p), p.mrs0, p.smoke0, p.base.sbp0, p.base.dbp0, p.base.homeS0, p.base.ldl0, p.base.ldlUntreated, p.base.hba1c0, p.base.weight0]),
  ];
  const lon = [];
  s.bp.filter(r => byPid.has(r.pid) && inRange(r.date)).forEach(r => lon.push([...id(byPid.get(r.pid)), r.date, r.time || '', '家庭血压', `${r.period || ''}${r.kind ? `/${r.kind}` : ''}`, `${r.sbp}/${r.dbp}`, 'mmHg', r.hr ?? '', r.teaching ? '教学数据' : (r.kind === '症状加测' ? '症状加测（不计入）' : ''), r.verify || '']));
  (s.glucose || []).filter(r => byPid.has(r.pid) && inRange(r.date)).forEach(r => lon.push([...id(byPid.get(r.pid)), r.date, r.time || '', '血糖', r.point || '', r.hi ? 'HI' : r.value, r.unit || '', '', r.teaching ? '教学数据' : '', r.verify || '']));
  (s.weight || []).filter(r => byPid.has(r.pid) && inRange(r.date)).forEach(r => lon.push([...id(byPid.get(r.pid)), r.date, '', '体重', `原始 ${r.rawValue ?? r.value}${r.rawUnit || r.unit || ''}`, r.value, 'kg', '', '', r.verify || '']));
  (s.labs || []).filter(r => byPid.has(r.pid) && inRange(r.sampleDate)).forEach(r => lon.push([...id(byPid.get(r.pid)), r.sampleDate, '', '检验', r.item, r.value, r.unit || '', r.ref || '', r.critical ? '危急值' : '', r.verify || '']));
  (s.officeBP || []).filter(r => byPid.has(r.pid) && inRange(r.date)).forEach(r => lon.push([...id(byPid.get(r.pid)), r.date, '', '诊室血压', r.method || '', r.mean ? r.mean.join('/') : '', 'mmHg', r.hr ?? '', r.who || '', '']));
  T['纵向记录'] = [[...idH, '日期', '时间', '类别', '项目/时段', '数值', '单位', '心率/参考范围', '标记', '核实状态'], ...lon.sort((a, b) => String(a[idH.length]).localeCompare(String(b[idH.length])))];
  const plans = [];
  ps.forEach(p => (s.plans[p.id] || []).filter(v => inRange(v.effective || v.savedAt)).forEach(v => {
    const t = v.targets || {};
    plans.push([...id(p), v.version || '草稿', v.status, v.effective || '', v.stage || '', v.reason || '', t.office || '', t.home || '', t.lowerS || '', t.ldl ? `<${t.ldl}` : '', t.ldlDrop || '', t.hba1c ? `<${t.hba1c}` : '', (v.meds || []).map(m => `${m.change ? `[${m.change}]` : ''}${m.name} ${m.spec} ${m.dose} ${m.freq}`).join('；'), (v.monitoring || []).join('；'), (v.rechecks || []).map(r => `${r.item}@${r.date}`).join('；'), v.actualStart || '', v.understood || '']);
  }));
  T['目标与计划'] = [[...idH, '版本', '状态', '生效日期', '阶段', '调整原因', '诊室目标', '家庭目标', '家庭收缩压下限', 'LDL-C目标', 'LDL-C降幅%', 'HbA1c目标', '药物', '监测安排', '复查', '实际开始', '理解反馈'], ...plans];
  const te = [];
  s.tasks.filter(t => byPid.has(t.pid) && inRange(t.planDate)).forEach(t => te.push([...id(byPid.get(t.pid)), '任务', t.type, t.node || '', t.title, t.planDate, `${t.ws}~${t.we}`, taskState(t), t.actual || '', t.method || '', t.reason || '', t.owner || '']));
  s.events.filter(e => byPid.has(e.pid) && inRange(e.date)).forEach(e => te.push([...id(byPid.get(e.pid)), '事件', e.type, '', e.basis || '', e.date, '', e.status || '', '', '', '', e.confirmedBy || '']));
  T['任务与事件'] = [[...idH, '记录类型', '类型', '节点', '内容/依据', '计划日/发生日', '窗口', '状态', '实际完成', '方式', '原因', '负责人/确认人'], ...te];
  const st = (p, k, cal) => { const m = METRICS.find(x => x.k === k); return stateOf(s, p, m, cal).st; };
  T['评价结果'] = [
    [...idH, '评价状态', '评价日期', '诊室收缩压', '诊室舒张压', '收缩压变化', '舒张压变化', '诊室达标-固定', '诊室达标-有效', '家庭收缩压', '家庭达标-固定', '家庭达标-有效', 'LDL-C', 'LDL绝对达标-固定', 'LDL绝对达标-有效', 'LDL降幅%', 'LDL降幅达标', 'LDL联合达标-固定', 'LDL联合达标-有效', 'HbA1c', 'HbA1c达标-固定', 'HbA1c达标-有效', '入组mRS', 'D90 mRS', '自理', '行走', '离床', '吸烟', '用药执行', '生命状态', '固定诊室目标', '有效诊室目标', '缺项说明'],
    ...ps.map(p => {
      const e = p.eval || {};
      const f = fixedTargets(s, p);
      const ef = effectiveTargets(s, p, evalDate(p));
      return [...id(p), p.evalDone ? '已完成' : (isGone(p) ? statusLabel(p) : '未完成'), e.date || (p.evalDone ? evalDate(p) : ''), e.sbp90, e.dbp90, sbpChange(p), dbpChange(p), st(p, 'office', CALS[0]), st(p, 'office', CALS[1]), e.homeS90, st(p, 'home', CALS[0]), st(p, 'home', CALS[1]), e.ldl90, st(p, 'ldl', CALS[0]), st(p, 'ldl', CALS[1]), ldlDropPct(p), st(p, 'ldlDrop', CALS[0]), st(p, 'ldlJoint', CALS[0]), st(p, 'ldlJoint', CALS[1]), e.hba1c90, st(p, 'hba1c', CALS[0]), st(p, 'hba1c', CALS[1]), p.mrs0, e.mrs90, e.selfcare90, e.walk90, e.bed90, e.smoke90, e.adherence, p.life || '存活', f.office || '', ef.office || '', e.missing];
    }),
  ];
  return T;
}

function rowsToCsv(rows) {
  return rows.map(r => r.map(csvCell).join(',')).join('\n');
}

module.exports = {
  LAYERS,
  CALS,
  EVENT_TYPES,
  STATES,
  METRICS,
  EVAL_ITEMS,
  isGone,
  isDue,
  isMature104,
  evalDate,
  checkOfficeBp,
  control0,
  etiology,
  tierOf,
  sourceOf,
  layerOf,
  fixedTargets,
  effectiveTargets,
  stateOf,
  metricStat,
  change,
  sbpChange,
  dbpChange,
  homeChange,
  homeDChange,
  ldlChange,
  hba1cChange,
  weightChange,
  bmiChange,
  groupBy,
  mrsStats,
  funcStats,
  eventStats,
  processStats,
  expStats,
  SCALE,
  WILL,
  ldlDropPct,
  buildTables,
  rowsToCsv,
};
