const { TODAY, addDays, diffDays, uid, stamp, nowTime, num } = require('./utils');
const { genSchedule, recheckTask, isActive, extraBlock } = require('./schedule');
const { GUIDES, triageBP, triageGlucose, triageSymptoms, triageLabs, toMmol, blockStats, BASELINE_GROUPS, BP_TEMPLATES, HOME_TEMPLATES, HBA1C_TEMPLATES, LDL_TARGET } = require('./rules');

const SYM_MAP = {
  肢体无力或麻木: '一侧肢体无力或麻木',
  说话不清: '说话不清或听不懂话',
  视物模糊: '视物模糊或看不见',
  剧烈头痛: '突发剧烈头痛',
  胸痛或呼吸困难: '胸痛或明显呼吸困难',
  晕倒: '晕倒',
  意识不清: '意识不清或抽搐',
  站起时头晕眼黑: '站起来时头晕眼前发黑',
};

function pat(s, pid) {
  return s.patients.find(p => p.id === pid);
}

function relOf(p, user) {
  if (!p) return '本人';
  const c = (p.caregivers || []).find(x => x.name === user && x.status === '有效');
  return c ? c.relation : '本人';
}

function answererLabel(s, pid) {
  const p = pat(s, pid);
  const u = s.session.user;
  if (!p) return u;
  if (p.name === u) return `${u}（本人）`;
  const c = (p.caregivers || []).find(x => x.name === u && x.status === '有效');
  return c ? `${u}（${c.relation}）` : u;
}

function levelRank(l) {
  return ['立即就医', '当日评估', '常规医学复核', '资料核查'].indexOf(l);
}

function addTimeline(s, pid, type, text) {
  s.timeline.unshift({ id: uid('tl'), pid, date: TODAY, time: nowTime(), type, text });
}

function notifyPatient(s, pid, title, body, level = null) {
  s.notices.unshift({ id: uid('n'), pid, time: stamp(), title, body, level, read: false });
}

function createAlert(s, { pid, level, trigger, source, event = false }) {
  const p = pat(s, pid);
  const cg = (p.caregivers || []).filter(c => c.status === '有效' && c.perms.includes('提醒')).map(c => `${c.name}（照护者）`);
  const notified = level === '立即就医'
    ? [p.team.doctor, p.team.student, ...cg]
    : level === '当日评估'
      ? [`${p.team.doctor}（优先队列）`, p.team.student]
      : level === '常规医学复核'
        ? [p.team.student, p.team.doctor]
        : [p.team.student];
  const owner = level === '资料核查' ? p.team.student : p.team.doctor;
  const deadline = level === '立即就医' ? '立即' : level === '当日评估' ? `${TODAY} 17:30` : level === '常规医学复核' ? addDays(TODAY, 3) : addDays(TODAY, 2);
  const a = {
    id: uid('a'),
    pid,
    level,
    trigger,
    source,
    occurredAt: stamp(),
    owner,
    deadline,
    status: '已发送',
    notified,
    guideShown: GUIDES[level],
    patientActions: [],
    falseTrigger: null,
    event: !!event,
    steps: [{ time: stamp(), who: '系统', text: `按异常规则分流为「${level}」，已向患者显示行动指引；已通知：${notified.join('、')}` }],
  };
  if (p.notify && !p.notify.enabled && level !== '立即就医') {
    a.steps.push({ time: stamp(), who: '系统', text: '患者未开通消息通知，保留站内任务并转负责学生联系' });
  }
  s.alerts.unshift(a);
  addTimeline(s, pid, '异常', `${level}：${trigger}`);
  return a;
}

function linkActive(s, pid, types, label) {
  const linked = [];
  s.tasks.filter(t => t.pid === pid && types.includes(t.type) && isActive(t)).forEach(t => {
    t.links.push(label);
    linked.push(t);
  });
  return linked;
}

function plannedDays(s, pid) {
  const set = new Set();
  s.tasks.filter(t => t.pid === pid && t.type === '测量' && t.status !== '已终止').forEach(t => {
    for (let d = t.ws; d <= t.we; d = addDays(d, 1)) set.add(d);
  });
  return [...set].sort();
}

function homeReadings(s, pid) {
  return s.bp.filter(r => r.pid === pid && !r.teaching && r.kind !== '症状加测');
}

function arrAvg(a) {
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
}

function checkHomeBlock(s, p, date) {
  if (!p.targets || !Number.isFinite(p.targets.homeS)) return [];
  const out = [];
  const { homeS, homeD, lowerS } = p.targets;
  const rs = homeReadings(s, p.id);
  s.tasks.filter(t => t.pid === p.id && t.type === '测量' && t.ws !== t.we && t.ws <= date && t.we >= date && !t.blockAlerted).forEach(t => {
    const st = blockStats(rs.filter(r => r.date >= t.ws && r.date <= t.we));
    if (st.valid && (st.total[0] >= homeS || st.total[1] >= homeD)) {
      t.blockAlerted = true;
      out.push(createAlert(s, { pid: p.id, level: '常规医学复核', trigger: `${t.node}家庭血压监测块均值 ${st.total[0]}/${st.total[1]} mmHg（${st.days}天${st.count}次），未达家庭目标 <${homeS}/${homeD}`, source: '监测块汇总' }));
    }
  });
  const last3 = plannedDays(s, p.id).filter(d => d <= date).slice(-3);
  if (last3.length === 3 && !(p.devLast && p.devLast >= last3[0])) {
    const daily = last3.map(d => {
      const x = rs.filter(r => r.date === d);
      return x.length ? [arrAvg(x.map(r => r.sbp)), arrAvg(x.map(r => r.dbp))] : null;
    });
    if (daily.every(Boolean)) {
      const high = daily.every(([a, b]) => a >= homeS || b >= homeD);
      const low = Number.isFinite(lowerS) && daily.every(([a]) => a < lowerS);
      if (high || low) {
        p.devLast = date;
        out.push(createAlert(s, {
          pid: p.id,
          level: '常规医学复核',
          trigger: `连续3个计划测量日（${last3.map(d => d.slice(5)).join('、')}）家庭血压日均值持续${high ? `偏高（≥${homeS}/${homeD}）` : `偏低（<${lowerS}）`}：${daily.map(([a, b]) => `${Math.round(a)}/${Math.round(b)}`).join('、')}`,
          source: '监测块汇总',
        }));
      }
    }
  }
  return out;
}

function submitBP(s, pid, { date = TODAY, time = nowTime(), period = '晨起', readings, symptoms = [], kind = '常规', teaching = false, posture = '坐位', arm = '左臂', irregular = '无' }) {
  date = date || TODAY;
  time = time || nowTime();
  period = period || '晨起';
  const p = pat(s, pid);
  const sym = (symptoms || []).filter(x => x && x !== '无');
  const ans = `${s.session.user}（${relOf(p, s.session.user)}）`;
  const startSeq = s.bp.filter(r => r.pid === pid && r.date === date && r.period === period).length;
  const prior = s.bp.filter(r => r.pid === pid && r.date === date && !r.teaching);
  const recs = readings.map((r, i) => ({
    id: uid('bp'),
    pid,
    date,
    time,
    period,
    seq: startSeq + i + 1,
    sbp: Number(r.sbp),
    dbp: Number(r.dbp),
    hr: r.hr !== null && r.hr !== undefined && r.hr !== '' ? Number(r.hr) : null,
    posture,
    arm,
    irregular,
    symptom: sym.join('、') || '无',
    kind: kind || '常规',
    source: '小程序提交',
    answerer: ans,
    verify: '待核实',
    uploadAt: TODAY,
    teaching: !!teaching,
  }));
  s.bp.push(...recs);
  if (teaching) {
    addTimeline(s, pid, '教学', '使用教学：完成一次示范血压提交（教学数据，不进入评价）');
    const tt = s.tasks.find(x => x.pid === pid && x.type === '使用教学' && x.status === '待完成');
    if (tt) completeTask(s, tt.id, '示范提交', ans);
    return { alert: null, linked: [], recs, tip: '' };
  }
  let worst = null;
  const tips = [];
  const hrBad = x => Number.isFinite(x) && (x < 50 || x > 120);
  recs.forEach((r, i) => {
    const before = [...prior, ...recs.slice(0, i)];
    const t = triageBP({
      sbp: r.sbp,
      dbp: r.dbp,
      hr: r.hr,
      symptoms: sym,
      lower: p.targets ? p.targets.lowerS : 90,
      lowRecheck: kind === '复测' || before.some(x => x.sbp < 90),
      hrRecheck: kind === '复测' || before.some(x => hrBad(x.hr)),
      irregular: irregular === '无' ? '' : irregular,
    });
    if (!t) return;
    if (t.tip && !tips.includes(t.tip)) tips.push(t.tip);
    if (t.level && (!worst || levelRank(t.level) < levelRank(worst.level))) worst = t;
  });
  const linked = linkActive(s, pid, ['测量', '节点随访'], `家庭血压 ${date} ${period}`);
  let alert = worst ? createAlert(s, { pid, level: worst.level, trigger: worst.reason, source: '测量提交' }) : null;
  const tip = tips.join(' ');
  if (alert && tip) alert.tip = tip;

  const mapped = sym.map(x => SYM_MAP[x]).filter(Boolean);
  const symTriage = triageSymptoms(mapped);
  if (symTriage && (!alert || levelRank(symTriage.level) < levelRank(alert.level))) {
    alert = reportSymptoms(s, pid, { symptoms: mapped, desc: `测血压时伴${sym.join('、')}`, relieved: '', onset: `${date} ${time}`, source: '测量提交' });
  }

  addTimeline(s, pid, '测量', `家庭血压 ${recs.map(r => `${r.sbp}/${r.dbp}`).join('、')}（${period}，${posture}${arm}，回答者：${ans}）`);
  const blockAlerts = kind === '症状加测' ? [] : checkHomeBlock(s, p, date);
  return { alert: alert || blockAlerts[0] || null, linked, recs, tip };
}

function submitGlucose(s, pid, d) {
  const p = pat(s, pid);
  const gDate = d.date || TODAY;
  const mm = r => (r.hi ? 99 : toMmol(r.value, r.unit));
  const sameDay = s.glucose.filter(r => r.pid === pid && r.date === gDate && !r.teaching);
  const lows7 = s.glucose.filter(r => r.pid === pid && !r.teaching && !r.hi && r.date >= addDays(gDate, -6) && r.date <= gDate && mm(r) < 3.9 && r.point !== '处理后复测').length;
  const recheck = ['复测', '处理后复测'].includes(d.point);
  const val = d.hi ? null : Number(d.value);
  const sym = (d.symptoms || []).filter(x => x && x !== '无');
  const rec = {
    id: uid('g'),
    pid,
    date: gDate,
    time: d.time || nowTime(),
    value: val,
    unit: d.unit || 'mmol/L',
    hi: !!d.hi,
    point: d.point || '空腹',
    mealGap: d.mealGap || '不清楚',
    ketone: d.ketone || '未测',
    src: d.src || '指尖',
    symptom: sym.join('、') || '无',
    verify: '待核实',
    answerer: `${s.session.user}（${relOf(p, s.session.user)}）`,
  };
  s.glucose.push(rec);
  const t = triageGlucose({
    value: val,
    unit: rec.unit,
    symptoms: sym,
    hi: !!d.hi,
    recheck,
    prevHigh: sameDay.some(r => mm(r) >= 16.7),
    prevLowTreated: d.point === '处理后复测' && sameDay.some(r => mm(r) < 3.9),
    ketone: rec.ketone,
    lows7,
  });
  if (t && t.level === '资料核查') rec.verify = '有冲突';
  const alert = t ? createAlert(s, { pid, level: t.level, trigger: t.reason, source: '测量提交' }) : null;
  if (alert && t && t.tip) alert.tip = t.tip;
  const linked = linkActive(s, pid, ['测量', '节点随访'], `血糖 ${rec.date}`);
  addTimeline(s, pid, '测量', `血糖 ${d.hi ? 'HI' : `${val} ${rec.unit}`}（${rec.point}${rec.mealGap && rec.mealGap !== '不清楚' ? `，距进餐${rec.mealGap}` : ''}，${rec.src}${rec.ketone && rec.ketone !== '未测' ? `，酮体${rec.ketone}` : ''}）`);
  return { alert, linked, tip: t ? t.tip || '' : '', rec };
}

function submitWeight(s, pid, d) {
  const raw = Number(d.value);
  const unit = d.unit || 'kg';
  const kg = unit === '斤' ? Math.round(raw * 5) / 10 : raw;
  const rec = { id: uid('w'), pid, date: d.date || TODAY, rawValue: raw, rawUnit: unit, value: kg, unit: 'kg', src: d.src || '家庭体重秤', verify: '待核实' };
  s.weight.push(rec);
  const linked = linkActive(s, pid, ['节点随访'], `体重 ${rec.date}`);
  addTimeline(s, pid, '测量', `体重 ${raw} ${unit}${unit === 'kg' ? '' : `（折算 ${kg} kg）`}`);
  return { alert: null, linked, rec };
}

const ITEM_GROUP = { 'LDL-C': '血脂', TC: '血脂', TG: '血脂', 'HDL-C': '血脂', HbA1c: 'HbA1c', ALT: '肝酶', AST: '肝酶', 总胆红素: '肝酶', CK: 'CK', 肌酐: '肾功能' };

function submitReport(s, pid, { title, sampleDate, items }) {
  const p = pat(s, pid);
  const labIds = [];
  const cleanItems = (items || []).map(it => ({
    item: String(it.item || '').trim(),
    value: Number(it.value),
    unit: String(it.unit || '').trim(),
    ref: String(it.ref || '').trim(),
    critical: !!it.critical,
  })).filter(it => it.item && Number.isFinite(it.value));
  cleanItems.forEach(it => {
    const l = { id: uid('lb'), pid, item: it.item, value: it.value, unit: it.unit, ref: it.ref, critical: it.critical, sampleDate, uploadDate: TODAY, verify: '待核实', source: '患者上传报告', original: null };
    s.labs.push(l);
    labIds.push(it.item);
  });
  s.reports.unshift({ id: uid('r'), pid, title, sampleDate, uploadDate: TODAY, verify: '待核实', items: labIds, source: `${s.session.user}上传` });
  const groups = [...new Set(labIds.map(i => ITEM_GROUP[i]).filter(Boolean))];
  const linked = [];
  s.tasks.filter(t => t.pid === pid && t.type === '复查与报告' && t.status === '待完成' && groups.some(g => (t.item || t.title).includes(g))).forEach(t => {
    t.status = '已完成';
    t.actual = sampleDate;
    t.method = '报告上传';
    t.links.push(title);
    linked.push(t);
  });
  linked.push(...linkActive(s, pid, ['节点随访'], `报告 ${title}`));
  const myalgia = s.alerts.some(a => a.pid === pid && /肌肉酸痛|肌痛/.test(a.trigger) && a.occurredAt.slice(0, 10) >= addDays(TODAY, -14));
  const res = triageLabs(cleanItems, {
    ldlTarget: p.targets ? p.targets.ldl : null,
    ldlDrop: p.targets ? p.targets.ldlDrop : null,
    ldlUntreated: p.base ? p.base.ldlUntreated : null,
    hba1cTarget: p.targets ? p.targets.hba1c : null,
    myalgia,
  });
  let alert = null;
  res.forEach(r => {
    const a = createAlert(s, { pid, level: r.level, trigger: `${r.reason}（采样 ${sampleDate}）`, source: '报告提交' });
    if (!alert || levelRank(a.level) < levelRank(alert.level)) alert = a;
  });
  addTimeline(s, pid, '报告', `上传「${title}」，采样日期 ${sampleDate}，待核实`);
  return { alert, linked };
}

function submitMed(s, pid, { note, date, name, src = '药盒' }) {
  s.aiMeds[pid] = s.aiMeds[pid] || [];
  const fullNote = src && !String(note || '').startsWith(src) ? `${src}：${note || '见照片'}` : (note || '见照片');
  s.aiMeds[pid].push({ id: uid('m'), name: name || '处方/药盒照片', spec: '', dose: '', freq: '', start: date || TODAY, source: `照片 ${TODAY}`, verify: '待核实', note: fullNote });
  const alert = createAlert(s, { pid, level: '资料核查', trigger: `上传处方/药盒照片：${fullNote}`, source: '处方提交' });
  addTimeline(s, pid, '用药', `上传处方或药盒照片，实际开始或变更日期 ${date || TODAY}`);
  return { alert, linked: [] };
}

function submitVisit(s, pid, { date, type, hospital, reason, material, admitDate = '', dischargeDate = '' }) {
  const stay = type === '住院' && (admitDate || dischargeDate) ? `，入院 ${admitDate || '未知'}，出院 ${dischargeDate || '未出院/未知'}` : '';
  const alert = createAlert(s, { pid, level: '常规医学复核', trigger: `报告${type}：${date || TODAY} ${hospital}，原因：${reason}${stay}（${material || '暂无材料'}）`, source: '就诊住院报告', event: true });
  const a = s.alerts.find(x => x.id === (alert && alert.id));
  if (a) Object.assign(a, { admitDate, dischargeDate });
  addTimeline(s, pid, '就诊', `${type}：${hospital}，${reason}${stay}`);
  return { alert, linked: [] };
}

function reportSymptoms(s, pid, { symptoms = [], desc = '', relieved = '仍在持续', onset = '', lastNormal = '', helper = '', source = '不适反馈' }) {
  const t = triageSymptoms(symptoms) || { level: '常规医学复核', reason: desc || '其他不适' };
  const extra = [
    onset ? `开始时间：${onset}` : '',
    lastNormal ? `最后正常：${lastNormal}` : '',
    helper ? `协助：${helper}` : '',
  ].filter(Boolean).join('；');
  const text = `${t.reason}${relieved === '已缓解' ? '（已缓解）' : relieved === '部分缓解' ? '（部分缓解）' : ''}${desc && desc !== t.reason ? `；描述：${desc}` : ''}${extra ? `；${extra}` : ''}`;
  return createAlert(s, { pid, level: t.level, trigger: text, source });
}

function patientAction(s, aid, text) {
  const a = s.alerts.find(x => x.id === aid);
  if (!a) return null;
  a.patientActions.push({ time: stamp(), text });
  a.steps.push({ time: stamp(), who: `${s.session.user}（患者端）`, text: `回传行动：${text}` });
  if (['已读', '已发送'].includes(a.status)) a.status = '已回复';
  if (/已就诊|已复测|正在就医|已拨打120/.test(text)) a.status = '已执行';
  return a;
}

function taskUnable(s, tid, reason, note = '') {
  const t = s.tasks.find(x => x.id === tid);
  if (!t) return null;
  t.status = '暂时无法完成';
  t.reason = `${reason}${note ? `：${note}` : ''}`;
  addTimeline(s, t.pid, '任务', `「${t.title.slice(0, 16)}…」暂时无法完成：${t.reason}，转${t.owner}追踪`);
  return t;
}

function completeTask(s, tid, method, who = '') {
  const t = s.tasks.find(x => x.id === tid);
  if (!t) return null;
  t.status = '已完成';
  t.actual = TODAY;
  t.method = method;
  t.answerer = who || '';
  addTimeline(s, t.pid, '任务', `完成：${t.title.slice(0, 24)}（${method}）`);
  return t;
}

function requestHelp(s, pid, kind, note = '') {
  const p = pat(s, pid);
  const task = {
    id: uid('t'),
    pid,
    type: '求助',
    node: '求助',
    title: `患者端求助：${kind}${note ? `（${note}）` : ''}`,
    planDate: TODAY,
    ws: TODAY,
    we: addDays(TODAY, 1),
    deadline: addDays(TODAY, 1),
    owner: p.team.student,
    status: '待完成',
    links: [],
  };
  s.tasks.push(task);
  addTimeline(s, pid, '求助', `${s.session.user} 请求：${kind}，已进入${p.team.student}联系待办`);
  return task;
}

function planFeedback(s, pid, type, date = '', note = '') {
  const v = (s.plans[pid] || []).find(x => x.status === '当前有效');
  if (!v) return null;
  v.viewed = true;
  v.feedback.push({ time: stamp(), type, date: date || '', note: note || '' });
  if (type === '看明白了') v.understood = '看明白了';
  if (type === '已开始' && date) {
    v.actualStart = date;
    v.rechecks.forEach(r => {
      if (/实际开始/.test(r.basis)) {
        r.date = addDays(date, 35);
        r.basis = `实际开始（${date.slice(5)}）后约5周（4-6周）`;
        s.tasks.filter(t => t.pid === pid && t.item === r.item && t.status === '待完成').forEach(t => {
          t.planDate = r.date;
          t.ws = addDays(r.date, -3);
          t.we = addDays(r.date, 7);
          t.deadline = t.we;
        });
      }
    });
  }
  if (['需要解释', '需要帮助', '尚未开始'].includes(type)) requestHelp(s, pid, `计划反馈：${type}`, note);
  addTimeline(s, pid, '计划', `患者反馈计划 v${v.version}：${type}${date ? ` ${date}` : ''}`);
  return v;
}

function createPending(s, d) {
  const id = uid('p');
  const baseline = {};
  BASELINE_GROUPS.forEach(g => { baseline[g] = '待核实'; });
  ['不知道', '报告未取得'].forEach((st, i) => { baseline[BASELINE_GROUPS[12 + i]] = st; });
  if (!d.meds) baseline['实际用药与近7天执行'] = '不知道';
  const p = {
    id,
    code: `XW-2026-00${20 + s.patients.length}`,
    name: d.name,
    gender: d.gender || '男',
    birth: d.birth,
    phone: d.phone || '未填写',
    edu: '—',
    d0: null,
    scanAt: TODAY,
    status: '待确认',
    consent: d.consent,
    onset: d.onset || '不知道',
    onsetPrecision: d.precision || '未知',
    event: '待确认',
    diagnosis: '待医生确认',
    toast: '待确认',
    comorb: d.comorb || [],
    caregivers: d.caregiver ? [{ id: uid('c'), name: s.session.user, relation: d.relation || '家属', status: '有效', perms: d.perms || ['查看', '代填', '提醒'] }] : [],
    special: '无',
    smoke0: '待核实',
    confirmedBy: null,
    targets: null,
    answerer: d.caregiver ? `照护者（${d.relation}）` : '本人',
    base: {},
    eval: {},
    baseline,
    mrs0: null,
    func: { selfcare: '待评估', walk: '待评估', bed: '待评估' },
    contact: '可联系',
    life: '存活',
    evalDone: false,
    requests: [],
    notify: { enabled: true, receivers: ['患者本人'], freq: '每日汇总', dnd: '22:00-07:00' },
    team: { student: '李同学', doctor: '张医生', backup: '周医生', workHours: '工作日 08:00-17:30', backupPath: '非工作时段请拨打神经内科病房 010-8319-8000，或直接前往急诊' },
    medsText: d.meds || '',
  };
  s.patients.push(p);
  s.screening.push({
    id: uid('sc'),
    date: TODAY,
    name: d.name,
    eligible: true,
    invited: true,
    result: d.consent === '拒绝' ? '拒绝' : d.consent === '同意' ? '接受' : '待办理',
    reason: d.consent === '拒绝' ? '患者拒绝授权' : '',
  });
  addTimeline(s, id, '建档', `扫码建档（${d.caregiver ? `${s.session.user}代办理` : '本人办理'}），知情状态：${d.consent}`);
  if (d.teaching) {
    addTimeline(s, id, '教学', '使用教学完成：示范提交已标记为教学数据');
    if (d.demoBP && /^\d{2,3}\/\d{2,3}$/.test(d.demoBP)) {
      const [sbp, dbp] = d.demoBP.split('/').map(Number);
      s.bp.push({ id: uid('bp'), pid: id, date: TODAY, time: nowTime(), period: '早', seq: 1, sbp, dbp, hr: 72, symptom: '无', kind: '常规', source: '建档教学示范', answerer: s.session.user, verify: '已核实', uploadAt: TODAY, teaching: true });
    }
  }
  return p;
}

function buildTargets(f) {
  const bp = BP_TEMPLATES.find(x => x.k === f.bpTier) || BP_TEMPLATES[0];
  const indS = num(f.officeS);
  const indD = num(f.officeD);
  const officeS = bp.s ?? indS;
  const officeD = bp.d ?? indD;
  if (!officeS || !officeD) return { error: '个体化血压范围请填写收缩压与舒张压' };
  const home = HOME_TEMPLATES.find(x => x.label === f.home) || HOME_TEMPLATES[1];
  const ldl = f.ldlTier === '按个体评估' ? num(f.ldlCustom) : LDL_TARGET[f.ldlTier];
  if (!ldl) return { error: 'LDL-C 按个体评估时请填写目标值' };
  const h = HBA1C_TEMPLATES.find(x => x.k === f.hba1cKey) || HBA1C_TEMPLATES[5];
  return {
    office: bp.s ? bp.label : `<${officeS}/${officeD}`,
    officeS,
    officeD,
    bpTier: bp.k,
    home: home.label,
    homeS: home.s,
    homeD: home.d,
    lowerS: num(f.lowerS) || 90,
    ldlTier: f.ldlTier || '极高危',
    ldl,
    ldlDrop: num(f.ldlDrop) || 50,
    hba1cKey: h.k,
    hba1c: h.v,
    note: f.tnote || f.note || '',
  };
}

function confirmEnroll(s, pid, d) {
  const p = pat(s, pid);
  const staff = s.ui.doctor.staff;
  p.d0 = d.d0;
  p.status = '管理中';
  p.confirmedBy = staff;
  p.confirmedAt = TODAY;
  p.diagnosis = d.diagnosis;
  p.event = d.event;
  p.toast = d.toast;
  p.special = d.special || '无';
  p.targets = d.targets;
  p.base = { ...p.base, sbp0: d.sbp0, dbp0: d.dbp0 };
  p.mrs0 = d.mrs0;
  const ts = genSchedule(p);
  s.tasks.push(...ts);
  BASELINE_GROUPS.filter(g => p.baseline[g] !== '已核实').forEach(g => s.tasks.push({
    id: uid('t'),
    pid,
    type: '资料补齐',
    node: '基线补齐',
    title: `补齐基线：${g}（当前：${p.baseline[g]}）`,
    planDate: addDays(d.d0, 7),
    ws: d.d0,
    we: addDays(d.d0, 14),
    deadline: addDays(d.d0, 14),
    owner: p.team.student,
    status: '待完成',
    links: [],
  }));
  s.plans[pid] = [{
    id: uid('pl'),
    version: 1,
    status: '当前有效',
    stage: '初始评估',
    publishedBy: staff,
    publishedAt: TODAY,
    effective: d.d0,
    reason: '正式入组初始计划',
    targets: { ...d.targets },
    meds: d.meds || [],
    monitoring: ['家庭血压：首周及D30、D60、D90前连续7天，早晚各测2遍；稳定期每周2天'],
    rechecks: [],
    lifestyle: ['每日盐摄入<5克', '每日活动30分钟，量力分次完成'],
    caregiverHelp: '协助按时测量与服药',
    orderDate: TODAY,
    viewed: false,
    understood: null,
    actualStart: null,
    difficulty: '',
    feedback: [],
  }];
  const sc = s.screening.find(x => x.name === p.name);
  if (sc) sc.result = '接受';
  addTimeline(s, pid, '入组', `正式入组（D0=${d.d0}），生成初始计划、首周任务与使用教学安排；确认人：${staff}`);
  notifyPatient(s, pid, '已正式入组', `负责团队：${p.team.doctor}、${p.team.student}。初始计划已生效，请查看首个任务。`);
  return p;
}

function shiftD0(s, pid, newD0, reason) {
  const p = pat(s, pid);
  const delta = diffDays(newD0, p.d0);
  if (!delta) return 0;
  s.tasks.filter(t => t.pid === pid && !['复查与报告', '医生补问', '资料补齐', '求助'].includes(t.type)).forEach(t => {
    t.planDate = addDays(t.planDate, delta);
    t.ws = addDays(t.ws, delta);
    t.we = addDays(t.we, delta);
    t.deadline = t.we;
  });
  addTimeline(s, pid, '更正', `D0由 ${p.d0} 更正为 ${newD0}（${reason}），相关任务日期同步调整 ${delta > 0 ? '+' : ''}${delta} 天`);
  p.d0 = newD0;
  return delta;
}

function publishPlan(s, pid, draft, decisions) {
  const p = pat(s, pid);
  const list = s.plans[pid] || (s.plans[pid] = []);
  const old = list.find(v => v.status === '当前有效');
  list.forEach(v => {
    if (v.status === '当前有效' || v.status === '草稿') v.status = v.status === '草稿' ? '已作废草稿' : '历史';
  });
  const version = Math.max(0, ...list.map(v => v.version || 0)) + 1;
  const oldNames = old ? old.meds.filter(m => m.change !== '停用').map(m => m.name) : [];
  draft.meds.forEach(m => {
    const prev = old && old.meds.find(x => x.name === m.name && x.change !== '停用');
    m.change = !prev ? '新增' : (prev.spec !== m.spec || prev.dose !== m.dose || prev.freq !== m.freq) ? '调整' : '';
  });
  const stopped = oldNames.filter(n => !draft.meds.some(m => m.name === n)).map(n => ({ name: n, spec: '', dose: '', freq: '', change: '停用' }));
  const v = {
    id: uid('pl'),
    version,
    status: '当前有效',
    publishedBy: s.ui.doctor.staff,
    publishedAt: TODAY,
    orderDate: TODAY,
    viewed: false,
    understood: null,
    actualStart: null,
    difficulty: '',
    feedback: [],
    ...draft,
    meds: [...draft.meds, ...stopped],
  };
  list.unshift(v);
  p.targets = { ...draft.targets };
  Object.entries(decisions || {}).forEach(([tid, dec]) => {
    const t = s.tasks.find(x => x.id === tid);
    if (t && dec !== '继续') {
      t.status = '已终止';
      t.reason = `计划 v${version} ${dec}`;
    }
  });
  (v.rechecks || []).forEach(r => s.tasks.push(recheckTask(p, r, version)));
  if (draft.extraBlock && draft.extraBlock !== '不需要') {
    const start = draft.effective && draft.effective > TODAY ? draft.effective : TODAY;
    s.tasks.push(...extraBlock(p, start, draft.extraBlock));
    v.monitoring = [...(v.monitoring || []), `${draft.extraBlock}：${start} 起连续7天，早晚各测2遍（计入监测块）`];
  }
  const changes = v.meds.filter(m => m.change).map(m => `${m.change}：${m.name}`).join('；') || '目标或监测安排调整';
  addTimeline(s, pid, '计划', `${s.ui.doctor.staff} 发布计划 v${version}：${draft.reason}`);
  notifyPatient(s, pid, `您的计划已更新（v${version}）`, changes);
  return v;
}

function logContact(s, pid, d) {
  const who = s.ui.doctor.staff;
  s.contacts.unshift({ id: uid('ct'), pid, date: TODAY, who, ...d });
  const p = pat(s, pid);
  if (d.result === '无法联系') p.contact = '无法联系';
  else p.contact = '可联系';
  p.lastVerified = TODAY;
  addTimeline(s, pid, '联系', `${who} ${d.method}联系 ${d.minutes} 分钟：${d.result}${d.note ? `，${d.note}` : ''}`);
}

function askPatient(s, pid, question, alertId = null) {
  const p = pat(s, pid);
  const who = s.ui.doctor.staff;
  const t = {
    id: uid('t'),
    pid,
    type: '医生补问',
    node: '补问',
    title: `${who}补问：${question}`,
    planDate: TODAY,
    ws: TODAY,
    we: addDays(TODAY, 2),
    deadline: addDays(TODAY, 2),
    owner: p.team.student,
    status: '待完成',
    links: alertId ? [alertId] : [],
  };
  s.tasks.unshift(t);
  notifyPatient(s, pid, `${who}向您补问`, question);
  addTimeline(s, pid, '补问', `${who}发起补问：${question}`);
  if (alertId) {
    const a = s.alerts.find(x => x.id === alertId);
    if (a) a.steps.push({ time: stamp(), who, text: `补问患者：${question}` });
  }
  return t;
}

function recordOutcome(s, pid, f, a = null) {
  const p = pat(s, pid);
  const who = s.ui.doctor.staff;
  if (f.type !== '非事件（排除）') {
    s.events.push({ id: uid('e'), pid, type: f.type, date: f.date || TODAY, basis: f.basis, confirmedBy: who, status: '已确认' });
  }
  if (a) {
    a.eventResult = `${who}确认：${f.type}，发生日期${f.date || TODAY}（${f.basis}）`;
    a.steps.push({ time: stamp(), who, text: `结局核实：${f.type}（${f.basis}）` });
    if (a.status === '已发送') a.status = '已读';
  }
  if (f.type === '死亡') {
    p.status = '死亡';
    p.life = '死亡';
    p.deathDate = f.date || TODAY;
    if (p.d0 && (f.date || TODAY) <= addDays(p.d0, 90)) {
      p.eval = p.eval || {};
      p.eval.mrs90 = 6;
      p.eval.missing = '';
    }
    s.tasks.filter(t => t.pid === pid && ['待完成', '暂时无法完成'].includes(t.status)).forEach(t => {
      t.status = '已终止';
      t.reason = '患者死亡';
    });
  }
  addTimeline(s, pid, '事件', `${who} 核实结局：${f.type}（${f.date || TODAY}，${f.basis}）`);
}

module.exports = {
  SYM_MAP,
  pat,
  relOf,
  answererLabel,
  levelRank,
  addTimeline,
  notifyPatient,
  createAlert,
  plannedDays,
  submitBP,
  submitGlucose,
  submitWeight,
  submitReport,
  submitMed,
  submitVisit,
  reportSymptoms,
  patientAction,
  taskUnable,
  completeTask,
  requestHelp,
  planFeedback,
  createPending,
  buildTargets,
  confirmEnroll,
  shiftD0,
  publishPlan,
  logContact,
  askPatient,
  recordOutcome,
};
