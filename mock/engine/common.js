const { TODAY, addDays, diffDays, avg } = require('./utils');
const { blockStats } = require('./rules');

const KEY_DRUGS = ['阿司匹林', '氯吡格雷', '替格瑞洛', '华法林', '利伐沙班', '达比加群', '阿哌沙班', '胰岛素'];

function statusLabel(p) {
  if (!p) return '';
  if (p.status === '待确认') return '待确认';
  if (p.status === '死亡' || p.life === '死亡') return '死亡';
  if (p.status === '已退出') return '已退出';
  if (p.status === '暂停') return '暂停';
  if (p.evalDone) return '90天评价已完成';
  return '管理中';
}

function latestLab(s, pid, item) {
  return s.labs.filter(l => l.pid === pid && l.item === item).sort((a, b) => b.sampleDate.localeCompare(a.sampleDate))[0] || null;
}

function openAlerts(s, pid) {
  return s.alerts.filter(a => a.pid === pid && a.status !== '处理完成');
}

function blocksOf(s, p) {
  return s.tasks
    .filter(t => t.pid === p.id && t.type === '测量' && /监测块|加测块/.test(t.title))
    .map(t => {
      const readings = s.bp.filter(r => r.pid === p.id && r.date >= t.ws && r.date <= t.we);
      return { task: t, readings, stats: blockStats(readings) };
    });
}

function latestBlock(s, p) {
  const bs = blocksOf(s, p).filter(b => b.task.ws <= TODAY && b.readings.length);
  return bs.length ? bs[bs.length - 1] : null;
}

function dailyBP(s, p, days = 30) {
  const to = TODAY;
  const from = p.d0 && diffDays(TODAY, p.d0) < days ? p.d0 : addDays(TODAY, -days + 1);
  const n = diffDays(to, from) + 1;
  const blocks = blocksOf(s, p).map(b => b.task);
  const labels = [];
  const dates = [];
  const sbp = [];
  const dbp = [];
  const missing = [];
  for (let i = 0; i < n; i += 1) {
    const d = addDays(from, i);
    const rs = s.bp.filter(r => r.pid === p.id && r.date === d && !r.teaching);
    dates.push(d);
    labels.push(d.slice(5));
    sbp.push(rs.length ? Math.round(avg(rs.map(r => r.sbp))) : null);
    dbp.push(rs.length ? Math.round(avg(rs.map(r => r.dbp))) : null);
    if (!rs.length && blocks.some(t => d >= t.ws && d <= t.we) && d <= TODAY) missing.push(i);
  }
  return { dates, labels, sbp, dbp, missing };
}

function nameOf(s, pid) {
  return (s.patients.find(p => p.id === pid) || {}).name || '—';
}

function parseMed(text = '') {
  const t = String(text).replace(/\s+/g, ' ').trim();
  const spec = (t.match(/(\d+(?:\.\d+)?\s*(?:mg|g|μg|ug|毫克|克|IU|单位))/i) || [])[1] || '';
  const dose = (t.match(/(\d+(?:\.\d+)?|半|一|两|二)\s*(片|粒|袋|支|单位)/) || [])[0] || '';
  const freq = (t.match(/(每日|每天|每晚|每早|一天|每周)\s*\d*\s*次?|早晚各?一?次|睡前/) || [])[0] || '';
  let name = t.split(/[\s,，]/)[0] || '';
  if (spec && name.includes(spec.replace(/\s/g, ''))) name = name.replace(spec.replace(/\s/g, ''), '');
  return {
    name: name.replace(/\d.*$/, '') || t.slice(0, 8),
    spec: spec.replace(/\s/g, ''),
    dose,
    freq: freq.replace('每天', '每日').replace('一天', '每日'),
  };
}

function currentPlan(s, pid) {
  return (s.plans[pid] || []).find(v => v.status === '当前有效') || null;
}

module.exports = {
  KEY_DRUGS,
  statusLabel,
  latestLab,
  openAlerts,
  blocksOf,
  latestBlock,
  dailyBP,
  nameOf,
  parseMed,
  currentPlan,
};
