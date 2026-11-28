const {
  TODAY,
  STAFF,
  commit,
  getState,
  me,
  myRole,
  staffRole,
  visiblePatients,
  visibleIds,
  can,
  currentPlan,
} = require('./store');
const { addDays, dayIndex, md, uid, stamp, num, ageOf, pct } = require('./engine/utils');
const {
  LEVELS,
  GUIDES,
  VERIFY_OPTIONS,
  BASELINE_GROUPS,
  ASCVD_SEVERE,
  ASCVD_HIGH,
  ascvdTier,
  LDL_TARGET,
  BP_TEMPLATES,
  HOME_TEMPLATES,
  HBA1C_TEMPLATES,
  labStatus,
} = require('./engine/rules');
const {
  levelRank,
  addTimeline,
  notifyPatient,
  completeTask,
  taskUnable,
  buildTargets,
  confirmEnroll,
  shiftD0,
  publishPlan,
  logContact,
  askPatient,
  recordOutcome,
} = require('./engine/actions');
const { taskState, isActive } = require('./engine/schedule');
const { KEY_DRUGS, statusLabel, latestLab, openAlerts, latestBlock, dailyBP, nameOf, parseMed } = require('./engine/common');
const {
  LAYERS,
  CALS,
  METRICS,
  EVAL_ITEMS,
  isGone,
  isDue,
  evalDate,
  checkOfficeBp,
  control0,
  etiology,
  layerOf,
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
  buildTables,
  rowsToCsv,
} = require('./engine/evalcalc');

const TASK_TYPES = ['节点随访', '简短随访', '测量', '复查与报告', '资料补齐', '求助', '医生补问', '使用教学'];
const OUTCOMES = ['卒中复发', 'TIA', '心肌梗死', '非计划住院', '死亡', '非事件（排除）'];

function staffHeader(s) {
  const who = me(s);
  const role = myRole(s);
  const ids = visibleIds(s);
  const unreadAlerts = s.alerts.filter(a => ids.has(a.pid) && a.status !== '处理完成').length;
  return {
    today: TODAY,
    staff: who,
    staffRole: role,
    staffList: STAFF,
    unreadAlerts,
    perms: {
      canExport: can(s, 'export'),
      canIdentity: can(s, 'identity'),
      canClinical: can(s, 'clinical'),
      canVerify: can(s, 'verify'),
      canDraft: can(s, 'draft'),
      canAssign: can(s, 'assign'),
      isPI: role === '主PI',
    },
  };
}

function switchStaff(body) {
  return commit(s => {
    const st = STAFF.find(x => x.name === body.staff);
    if (!st) return { code: 404, message: '人员不存在' };
    s.ui.doctor.staff = st.name;
    return {
      code: 200,
      data: {
        ...staffHeader(s),
        userInfo: {
          id: `staff_${st.name}`,
          role: 'doctor',
          name: st.name,
          phone: st.phone,
          staffName: st.name,
          title: st.role,
          desc: st.desc,
        },
      },
    };
  });
}

function buildReminders(s) {
  const ps = visiblePatients(s);
  const live = ps.filter(p => ['管理中', '暂停'].includes(p.status) && !p.evalDone);
  const ids = new Set(ps.map(p => p.id));
  const shortage = [];
  Object.entries(s.aiMeds).forEach(([pid, ms]) => {
    if (!ids.has(pid)) return;
    (ms || []).filter(m => /缺药|停药|停了|买不到/.test(m.note || '') || m.verify === '有冲突').forEach(m => {
      shortage.push({ pid, patientName: nameOf(s, pid), text: `${m.name}：${m.note || m.verify}`, targetPage: 'patient', pidParam: pid, tabParam: '用药' });
    });
  });
  const due = s.tasks.filter(t => ids.has(t.pid) && t.type === '复查与报告' && t.status === '待完成' && t.ws <= addDays(TODAY, 7));
  const missRep = s.tasks.filter(t => ids.has(t.pid) && t.type === '复查与报告' && t.status === '待完成' && t.we < TODAY);
  const pendRep = s.reports.filter(r => ids.has(r.pid) && r.verify === '待核实');
  return [
    {
      k: '待确认入组',
      items: ps.filter(p => p.status === '待确认').map(p => ({ pid: p.id, patientName: p.name, text: `扫码 ${md(p.scanAt)} · 知情 ${p.consent}`, targetPage: 'enroll', pidParam: p.id })),
    },
    {
      k: '未确认目标',
      items: live.filter(p => !p.targets || ((s.plans[p.id] || []).find(v => v.status === '当前有效') || {}).understood === null).map(p => ({
        pid: p.id,
        patientName: p.name,
        text: p.targets ? '患者尚未确认看懂当前计划' : '个人目标未确认',
        targetPage: 'patient',
        pidParam: p.id,
        tabParam: '计划',
      })),
    },
    { k: '停药缺药', items: shortage },
    {
      k: '到期检查',
      items: due.map(t => ({ pid: t.pid, patientName: nameOf(s, t.pid), text: `${t.item || t.title} · ${md(t.planDate)}`, targetPage: 'patient', pidParam: t.pid, tabParam: '计划' })),
    },
    {
      k: '缺失报告',
      items: [
        ...missRep.map(t => ({ pid: t.pid, patientName: nameOf(s, t.pid), text: `${t.item || t.title} 已超窗未回收`, targetPage: 'patient', pidParam: t.pid, tabParam: '资料' })),
        ...pendRep.map(r => ({ pid: r.pid, patientName: nameOf(s, r.pid), text: `报告待核实：${r.title}`, targetPage: 'patient', pidParam: r.pid, tabParam: '资料' })),
      ],
    },
    {
      k: 'D90待评价',
      items: live.filter(p => p.d0 && dayIndex(p) >= 76).map(p => ({ pid: p.id, patientName: p.name, text: `D${dayIndex(p)} · D90 ${md(addDays(p.d0, 90))}`, targetPage: 'evalcard', pidParam: p.id })),
    },
  ];
}

function workTasksOf(s, scope) {
  const ids = visibleIds(s);
  const horizon = addDays(TODAY, 3);
  const who = me(s);
  return s.tasks
    .filter(t => ids.has(t.pid) && TASK_TYPES.includes(t.type) && (t.status === '暂时无法完成' || (t.status === '待完成' && t.ws <= horizon)))
    .filter(t => (scope === '我的' ? t.owner === who : scope === '超窗' ? taskState(t) === '超窗' : true))
    .sort((a, b) => (taskState(a) === '超窗' ? -1 : 0) - (taskState(b) === '超窗' ? -1 : 0) || a.we.localeCompare(b.we))
    .map(t => ({
      ...t,
      patientName: nameOf(s, t.pid),
      stateText: taskState(t),
      isMine: t.owner === who,
      wsMd: md(t.ws),
      weMd: md(t.we),
    }));
}

function getWork(query = {}) {
  const s = getState();
  const scope = query.taskTab || s.ui.doctor.taskTab || '我的';
  s.ui.doctor.taskTab = scope;
  const ps = visiblePatients(s);
  const ids = visibleIds(s);
  const who = me(s);
  const openAl = s.alerts
    .filter(a => ids.has(a.pid) && a.status !== '处理完成')
    .sort((a, b) => levelRank(a.level) - levelRank(b.level) || String(a.deadline).localeCompare(String(b.deadline)) || (a.owner === who ? -1 : 1))
    .map(a => ({ ...a, patientName: nameOf(s, a.pid), isMine: a.owner === who }));
  const levelCounts = LEVELS.map(lv => ({ level: lv, count: openAl.filter(a => a.level === lv).length }));
  const reminders = buildReminders(s);
  const tasks = workTasksOf(s, scope);
  const myTasks = workTasksOf(s, '我的');
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      summary: {
        visibleCount: ps.length,
        managingCount: ps.filter(p => p.status === '管理中' && !p.evalDone).length,
        myTodoCount: myTasks.length,
      },
      levelCounts,
      topAlerts: openAl.slice(0, 4),
      reminders,
      taskTab: scope,
      tasks,
      taskPatientCount: new Set(tasks.map(t => t.pid)).size,
    },
  };
}

function postWorkTask(body) {
  return commit(s => {
    const { act, taskId, pid } = body;
    const who = me(s);
    const t = taskId ? s.tasks.find(x => x.id === taskId) : null;
    if (act === 'claim') {
      if (!t) return { code: 404, message: '任务不存在' };
      const from = t.owner;
      t.owner = who;
      addTimeline(s, t.pid, '任务', `${who} 领取任务（原负责 ${from}）：${t.title.slice(0, 18)}…`);
      return { code: 200, data: { ok: true } };
    }
    if (act === 'transfer') {
      if (!t) return { code: 404, message: '任务不存在' };
      const from = t.owner;
      t.owner = body.to;
      addTimeline(s, t.pid, '任务', `${who} 将「${t.title.slice(0, 18)}」由 ${from} 转交 ${body.to}${body.note ? `：${body.note}` : ''}`);
      return { code: 200, data: { ok: true } };
    }
    if (act === 'contact') {
      const targetPid = pid || (t && t.pid);
      if (!targetPid) return { code: 400, message: '缺少患者ID' };
      logContact(s, targetPid, { method: body.method || '电话', minutes: Number(body.minutes) || 5, result: body.result || '已联系', note: body.note || '' });
      if (t) {
        t.progress = `${body.method || '电话'}${body.result || '已联系'}（${md(TODAY)}）`;
        t.links.push(`联系 ${TODAY} ${body.result || '已联系'}`);
      }
      return { code: 200, data: { ok: true } };
    }
    if (act === 'progress') {
      if (!t) return { code: 404, message: '任务不存在' };
      if (body.state === '已完成') completeTask(s, t.id, body.method || '电话补访', who);
      else if (body.state === '暂时无法完成') taskUnable(s, t.id, body.reason || '无法联系', body.note || '');
      else {
        t.progress = body.note || '处理中';
        addTimeline(s, t.pid, '任务', `${who} 更新进度：${t.title.slice(0, 18)}…（${t.progress}）`);
      }
      return { code: 200, data: { ok: true } };
    }
    return { code: 400, message: '未知操作' };
  });
}

function getPatients(query = {}) {
  const s = getState();
  const statusFilter = query.status || '全部';
  const q = String(query.keyword || '').trim();
  const list = visiblePatients(s)
    .filter(p => (statusFilter === '全部' || statusLabel(p) === statusFilter) && (!q || [p.name, p.code, p.diagnosis].some(x => (x || '').includes(q))))
    .map(p => {
      const al = openAlerts(s, p.id).slice().sort((a, b) => levelRank(a.level) - levelRank(b.level));
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        gender: p.gender,
        age: ageOf(p.birth),
        d0: p.d0,
        d0Md: p.d0 ? md(p.d0) : '—',
        dayIndex: dayIndex(p),
        statusText: statusLabel(p),
        rawStatus: p.status,
        diagnosis: p.diagnosis,
        team: p.team,
        topAlertLevel: al[0] ? al[0].level : '',
      };
    });
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      statusOptions: ['全部', '待确认', '管理中', '90天评价已完成', '暂停', '已退出', '死亡'],
      list,
    },
  };
}

function medLine(m) {
  return `${m.name} ${m.spec || ''} ${m.dose || ''} ${m.freq || ''}`.replace(/\s+/g, ' ').trim();
}

function diffMeds(oldM, newM) {
  const out = [];
  (newM || []).forEach(m => {
    const o = (oldM || []).find(x => x.name === m.name && x.change !== '停用');
    if (!o) out.push({ kind: '新增', text: medLine(m) });
    else if (medLine(o) !== medLine(m)) out.push({ kind: '调整', text: `${medLine(o)} → ${medLine(m)}` });
  });
  (oldM || []).filter(o => o.change !== '停用' && !(newM || []).some(m => m.name === o.name)).forEach(o => out.push({ kind: '停用', text: medLine(o) }));
  return out;
}

function getPatientDetail(query = {}) {
  const s = getState();
  const p = s.patients.find(x => x.id === query.id);
  if (!p) return { code: 404, message: '患者不存在' };
  const ob = s.officeBP.filter(o => o.pid === p.id).slice(-1)[0] || null;
  const blk = latestBlock(s, p);
  const ldl = latestLab(s, p.id, 'LDL-C');
  const a1c = latestLab(s, p.id, 'HbA1c');
  const t = p.targets;
  const targetComparison = t ? [
    {
      label: '诊室血压',
      target: t.office,
      value: ob ? `${ob.mean[0]}/${ob.mean[1]} (${md(ob.date)})` : '-',
      status: ob ? (checkOfficeBp(ob.mean[0], ob.mean[1], t) ? '达标' : '未达标') : '待补齐',
    },
    {
      label: '家庭血压',
      target: t.home,
      value: blk && blk.stats.total ? `${blk.stats.total[0]}/${blk.stats.total[1]} (${blk.stats.days}天${blk.stats.count}次${blk.stats.valid ? '' : '·不足'})` : '—',
      status: blk && blk.stats.total ? (blk.stats.total[0] < t.homeS && blk.stats.total[1] < t.homeD ? '达标' : '未达标') : '待补齐',
    },
    {
      label: 'LDL-C',
      target: `<${t.ldl}（${t.ldlTier}）`,
      value: ldl ? `${ldl.value} (${md(ldl.sampleDate)})` : '—',
      status: labStatus(ldl ? ldl.value : NaN, t.ldl),
    },
    {
      label: 'HbA1c',
      target: t.hba1c ? `<${t.hba1c}%` : t.hba1cKey,
      value: a1c ? `${a1c.value}%` : '—',
      status: t.hba1c ? labStatus(a1c ? a1c.value : NaN, t.hba1c) : '不适用',
    },
  ] : [];

  const curPl = currentPlan(s, p.id);
  const planMeds = curPl ? curPl.meds.filter(m => m.change !== '停用') : [];
  const realMeds = s.aiMeds[p.id] || [];
  const keyFn = n => String(n || '').replace(/(肠溶|钙|片|胶囊|硫酸氢|苯磺酸|盐酸).*/g, '').slice(0, 4);
  const decoratedPlanMeds = planMeds.map(m => ({
    ...m,
    missingInReal: realMeds.length > 0 && !realMeds.some(r => keyFn(r.name) === keyFn(m.name) || r.name.includes(m.name.slice(0, 3))),
  }));
  const decoratedRealMeds = realMeds.map(r => ({
    ...r,
    isKey: KEY_DRUGS.some(k => r.name.includes(k)),
    outOfPlan: !planMeds.some(m => keyFn(r.name) === keyFn(m.name) || r.name.includes(m.name.slice(0, 3))),
  }));

  const plansAll = s.plans[p.id] || [];
  const drafts = plansAll.filter(v => v.status === '草稿').map(d => {
    const changes = diffMeds(curPl ? curPl.meds : [], d.meds);
    const ot = curPl ? curPl.targets || {} : {};
    const dt = d.targets || {};
    const targetDiffs = [
      ['诊室血压', ot.office, dt.office],
      ['家庭血压', ot.home, dt.home],
      ['收缩压下限', ot.lowerS, dt.lowerS],
      ['LDL-C', ot.ldl, dt.ldl],
      ['HbA1c', ot.hba1cKey, dt.hba1cKey],
    ].filter(x => String(x[1] ?? '') !== String(x[2] ?? '')).map(([k, a, b]) => `${k}：${a ?? '—'} → ${b}`);
    return { ...d, medDiffs: changes, targetDiffs };
  });
  const historyPlans = plansAll.filter(v => ['历史', '已作废草稿'].includes(v.status));
  const pendingPlanTasks = s.tasks.filter(tk => tk.pid === p.id && tk.status === '待完成' && ['复查与报告', '测量'].includes(tk.type));

  return {
    code: 200,
    data: {
      ...staffHeader(s),
      verifyOptions: VERIFY_OPTIONS,
      bpTemplates: BP_TEMPLATES,
      homeTemplates: HOME_TEMPLATES,
      hba1cTemplates: HBA1C_TEMPLATES,
      patient: {
        ...p,
        age: ageOf(p.birth),
        dayIndex: dayIndex(p),
        statusText: statusLabel(p),
        rawStatus: p.status,
      },
      targetComparison,
      series: p.d0 ? dailyBP(s, p, 30) : null,
      openAlerts: openAlerts(s, p.id),
      pendingRequests: (p.requests || []).map((r, idx) => ({ ...r, idx })).filter(r => r.status === '待团队确认'),
      activeTasks: s.tasks.filter(tk => tk.pid === p.id && ['待完成', '暂时无法完成'].includes(tk.status) && tk.ws <= TODAY).map(tk => ({ ...tk, stateText: taskState(tk) })),
      baselineItems: BASELINE_GROUPS.map(g => ({ group: g, status: p.baseline[g] || '待核实' })),
      bpRecords: s.bp.filter(r => r.pid === p.id && (r.verify !== '已核实' || r.date >= TODAY)).slice(-10).reverse(),
      officeBP: s.officeBP.filter(o => o.pid === p.id),
      glucoseRecords: s.glucose.filter(r => r.pid === p.id).slice(-8).reverse(),
      labRecords: s.labs.filter(l => l.pid === p.id).slice().sort((a, b) => b.sampleDate.localeCompare(a.sampleDate)),
      reportRecords: s.reports.filter(r => r.pid === p.id),
      followupRecords: s.followups.filter(f => f.pid === p.id),
      planMeds: decoratedPlanMeds,
      realMeds: decoratedRealMeds,
      currentPlan: curPl,
      drafts,
      historyPlans,
      pendingPlanTasks,
      timeline: s.timeline.filter(tl => tl.pid === p.id),
    },
  };
}

function postPatientAction(body) {
  return commit(s => {
    const { act, pid } = body;
    const p = s.patients.find(x => x.id === pid);
    if (!p) return { code: 404, message: '患者不存在' };
    const who = me(s);

    if (act === 'verifyRecord') {
      if (!can(s, 'verify')) return { code: 403, message: '当前身份无核实权限（需临床医生或负责学生）' };
      const { kind, id, verify, adopt, basis, note } = body;
      let item = null;
      if (kind === 'aiMeds') item = (s.aiMeds[pid] || []).find(x => x.id === id);
      else if (s[kind]) item = s[kind].find(x => x.id === id);
      if (!item) return { code: 404, message: '记录不存在' };
      const orig = kind === 'bp' ? `${item.sbp}/${item.dbp}` : kind === 'labs' ? `${item.value}` : kind === 'glucose' ? `${item.value} ${item.unit}` : kind === 'aiMeds' ? `${item.name} ${item.spec || ''} ${item.dose || ''}`.trim() : (item.title || item.summary || '');
      item.verify = verify;
      item.verifiedBy = who;
      item.verifiedAt = stamp();
      item.verifyBasis = basis || '门诊核对';
      item.verifyNote = note || '';
      if (adopt && adopt !== orig) {
        if (kind === 'labs' && num(adopt) !== null) {
          item.original = item.value;
          item.value = num(adopt);
        } else if (kind === 'bp' && /^\d+\/\d+$/.test(adopt)) {
          item.original = orig;
          const [ns, nd] = adopt.split('/').map(Number);
          item.sbp = ns;
          item.dbp = nd;
        } else {
          item.original = orig;
          item.adopted = adopt;
        }
      }
      addTimeline(s, pid, '核实', `${who} 核实${kind === 'aiMeds' ? '用药' : '资料'}：${orig} → ${verify}${adopt ? `，采用值 ${adopt}` : ''}（${basis || '门诊核对'}）`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'verifyBaseline') {
      if (!can(s, 'verify')) return { code: 403, message: '当前身份无基线核实权限' };
      const { group, status, note } = body;
      p.baseline[group] = status;
      if (status === '已核实') {
        s.tasks.filter(t => t.pid === pid && t.type === '资料补齐' && t.title.includes(group) && t.status === '待完成').forEach(t => {
          t.status = '已完成';
          t.actual = TODAY;
          t.method = '资料核对';
        });
      }
      addTimeline(s, pid, '核实', `基线「${group}」标记为${status}${note ? `：${note}` : ''}`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'addOfficeBP') {
      if (!can(s, 'clinical')) return { code: 403, message: '规范诊室血压需由临床医生录入' };
      const rs = [body.r1, body.r2].filter(x => /^\d+\/\d+$/.test(String(x || '').trim())).map(x => String(x).trim().split('/').map(Number));
      if (rs.length < 2) return { code: 400, message: '请按「收缩压/舒张压」格式填写两次读数，如 138/84' };
      const mean = [Math.round((rs[0][0] + rs[1][0]) / 2), Math.round((rs[0][1] + rs[1][1]) / 2)];
      s.officeBP.push({ id: uid('ob'), pid, date: body.date || TODAY, readings: rs, hr: num(body.hr), mean, method: body.method || '静息5分钟，坐位，右上臂', who });
      addTimeline(s, pid, '测量', `规范诊室血压 ${mean.join('/')} mmHg（${who}）`);
      return { code: 200, data: { mean } };
    }

    if (act === 'handover') {
      if (!can(s, 'assign')) return { code: 403, message: '团队交接需由临床医生或主PI操作' };
      const old = { ...p.team };
      p.team.doctor = body.doctor;
      p.team.student = body.student;
      p.team.backup = body.backup;
      s.tasks.filter(t => t.pid === pid && ['待完成', '暂时无法完成'].includes(t.status)).forEach(t => {
        if (t.owner === old.student) t.owner = body.student;
        if (t.owner === old.doctor) t.owner = body.doctor;
      });
      s.alerts.filter(a => a.pid === pid && a.status !== '处理完成').forEach(a => {
        if (a.owner === old.doctor) a.owner = body.doctor;
        if (a.owner === old.student) a.owner = body.student;
      });
      addTimeline(s, pid, '交接', `团队交接：医生 ${old.doctor}→${body.doctor}，学生 ${old.student}→${body.student}，备份 ${body.backup}${body.note ? `；${body.note}` : ''}`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'verifyCg') {
      if (!can(s, 'verify')) return { code: 403, message: '当前身份无照护核实权限' };
      const cg = (p.caregivers || []).find(x => x.id === body.cgId);
      if (!cg) return { code: 404, message: '照护记录不存在' };
      cg.relation = body.relation || cg.relation;
      cg.perms = body.perms && body.perms.length ? body.perms : cg.perms;
      cg.status = body.approved ? '有效' : '已解除';
      addTimeline(s, pid, '照护', `${who} 核实照护关系：${cg.name}（${cg.relation}）${cg.status}`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'shiftD0') {
      if (!can(s, 'clinical')) return { code: 403, message: '更正 D0 需临床医生权限' };
      if (!p.d0) return { code: 400, message: '患者尚未正式入组' };
      const delta = shiftD0(s, pid, body.newD0, body.reason || '确认日期录入错误');
      return { code: 200, data: { delta } };
    }

    if (act === 'ask') {
      if (!can(s, 'verify')) return { code: 403, message: '当前身份无补问权限' };
      if (!body.question) return { code: 400, message: '请填写补问内容' };
      askPatient(s, pid, body.question);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'handleRequest') {
      if (!can(s, 'clinical')) return { code: 403, message: '审批暂停或退出申请需由临床医生操作' };
      const r = (p.requests || [])[body.reqIdx];
      if (!r) return { code: 404, message: '申请不存在' };
      const ok = !!body.approve;
      r.status = ok ? '已同意' : '不同意';
      r.by2 = who;
      if (ok && r.kind === '申请暂停') p.status = '暂停';
      if (ok && r.kind === '退出照护或更换照护者') {
        const cg = (p.caregivers || []).find(c => c.name === r.by && c.status !== '已解除');
        if (cg) cg.status = '已解除';
      }
      if (ok && r.kind === '退出管理') {
        p.status = '已退出';
        p.exitDate = TODAY;
        p.exitReason = r.reason;
        p.contact = '已退出不再联系';
        s.tasks.filter(t => t.pid === pid && ['待完成', '暂时无法完成'].includes(t.status)).forEach(t => {
          t.status = '已终止';
          t.reason = '患者退出';
        });
      }
      addTimeline(s, pid, '状态', `${who} ${ok ? '同意' : '未同意'}「${r.kind}」：${r.reason}`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'savePlanDraft') {
      if (!can(s, 'draft')) return { code: 403, message: '当前身份无起草计划权限' };
      if (!body.reason) return { code: 400, message: '请填写调整原因' };
      const targets = buildTargets(body.targetsForm || {});
      if (targets.error) return { code: 400, message: targets.error };
      const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
      const rechecks = lines(body.rechecksText).map(l => {
        const [item, date, basis] = l.split('|').map(x => (x || '').trim());
        return { item, date, basis: basis || '医生安排' };
      });
      if (rechecks.some(r => !r.item || !/^\d{4}-\d{2}-\d{2}$/.test(r.date))) {
        return { code: 400, message: '复查格式请按：项目|YYYY-MM-DD|依据' };
      }
      const draftData = {
        stage: body.stage || '方案新启用或调整',
        reason: body.reason,
        targets,
        meds: lines(body.medsText).map(l => ({ ...parseMed(l), change: '' })),
        monitoring: lines(body.monitoringText),
        rechecks,
        lifestyle: lines(body.lifestyleText),
        caregiverHelp: body.caregiverHelp || '',
        effective: body.effective || TODAY,
        extraBlock: body.extraBlock || '不需要',
      };
      const arr = s.plans[pid] || (s.plans[pid] = []);
      const ex = body.draftId && arr.find(v => v.id === body.draftId);
      if (ex) Object.assign(ex, draftData, { savedAt: TODAY, author: who });
      else arr.push({ id: uid('pd'), status: '草稿', author: who, savedAt: TODAY, ...draftData });
      return { code: 200, data: { ok: true } };
    }

    if (act === 'publishPlanDraft') {
      if (!can(s, 'clinical')) return { code: 403, message: '仅临床医生可审核发布个人计划' };
      const arr = s.plans[pid] || [];
      const idx = arr.findIndex(v => v.id === body.draftId);
      if (idx < 0) return { code: 404, message: '草稿不存在' };
      const [dr] = arr.splice(idx, 1);
      const { id, status, author, savedAt, ...draft } = dr;
      const published = publishPlan(s, pid, draft, body.decisions || {});
      return { code: 200, data: { version: published.version } };
    }

    return { code: 400, message: '不支持的操作' };
  });
}

function getEnrollDetail(query = {}) {
  const s = getState();
  const p = s.patients.find(x => x.id === query.id);
  if (!p) return { code: 404, message: '患者不存在' };
  const idOk = !!p.identityChecked && p.consent === '同意';
  const vDone = BASELINE_GROUPS.filter(g => p.baseline[g] === '已核实').length;
  const unresolved = BASELINE_GROUPS.filter(g => ['待核实', '有冲突'].includes(p.baseline[g])).length;
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      patient: { ...p, age: ageOf(p.birth), statusText: statusLabel(p) },
      idOk,
      vDone,
      totalGroups: BASELINE_GROUPS.length,
      unresolved,
      baselineItems: BASELINE_GROUPS.map(g => ({ group: g, status: p.baseline[g] || '待核实' })),
      verifyOptions: VERIFY_OPTIONS,
      ascvdSevere: ASCVD_SEVERE,
      ascvdHigh: ASCVD_HIGH,
      bpTemplates: BP_TEMPLATES,
      homeTemplates: HOME_TEMPLATES,
      hba1cTemplates: HBA1C_TEMPLATES,
    },
  };
}

function postEnrollAction(body) {
  return commit(s => {
    const p = s.patients.find(x => x.id === body.pid);
    if (!p) return { code: 404, message: '患者不存在' };
    const who = me(s);
    const { act } = body;

    if (act === 'checkIdentity') {
      if (!can(s, 'verify')) return { code: 403, message: '无身份核对权限' };
      if (body.match !== '一致') return { code: 400, message: '身份信息不一致，请先更正建档资料' };
      p.identityChecked = `${body.how || '身份证原件'} · ${who}`;
      p.consent = body.consent || p.consent;
      const sc = s.screening.find(x => x.name === p.name);
      if (sc && p.consent === '拒绝') {
        sc.result = '拒绝';
        sc.reason = body.note || '拒绝授权';
      }
      addTimeline(s, p.id, '核对', `${who} 核对身份（${body.how || '身份证原件'}），知情状态：${p.consent}`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'saveBaseline') {
      if (!can(s, 'verify')) return { code: 403, message: '无基线核实权限' };
      if (body.markAllPending) {
        BASELINE_GROUPS.forEach(g => {
          if (p.baseline[g] === '待核实') p.baseline[g] = '已核实';
        });
      } else if (body.baselineMap) {
        Object.assign(p.baseline, body.baselineMap);
      }
      addTimeline(s, p.id, '核实', `${who} 核实基线资料`);
      return { code: 200, data: { ok: true } };
    }

    if (act === 'confirmEnroll') {
      if (!can(s, 'clinical')) return { code: 403, message: '临床确认入组需由临床医生操作' };
      if (!p.identityChecked || p.consent !== '同意') {
        return { code: 400, message: '需先完成身份核对，且知情同意状态为「同意」' };
      }
      if (!body.diagnosis) return { code: 400, message: '请填写临床诊断' };
      const sbp0 = num(body.sbp0);
      const dbp0 = num(body.dbp0);
      if (!sbp0 || !dbp0) return { code: 400, message: '请填写基线收缩压与舒张压' };
      const targets = buildTargets(body.targetsForm || {});
      if (targets.error) return { code: 400, message: targets.error };
      const meds = String(body.medsText || '').split('\n').map(x => x.trim()).filter(Boolean).map(l => ({ ...parseMed(l), change: '' }));
      confirmEnroll(s, p.id, {
        d0: body.d0 || TODAY,
        diagnosis: body.diagnosis,
        event: body.event || '缺血性卒中',
        toast: body.toast || '原因未明',
        special: body.special || '无',
        targets,
        sbp0,
        dbp0,
        mrs0: Number(body.mrs0 || 1),
        meds,
      });
      return { code: 200, data: { ok: true, d0: body.d0 || TODAY } };
    }

    return { code: 400, message: '不支持的入组操作' };
  });
}

function getAlerts(query = {}) {
  const s = getState();
  const levelFilter = query.level || '全部';
  const statusFilter = query.status || '未完成';
  const ids = visibleIds(s);
  const list = s.alerts
    .filter(a => ids.has(a.pid)
      && (levelFilter === '全部' || a.level === levelFilter)
      && (statusFilter === '全部' || (statusFilter === '处理完成' ? a.status === '处理完成' : a.status !== '处理完成')))
    .sort((a, b) => levelRank(a.level) - levelRank(b.level) || b.occurredAt.localeCompare(a.occurredAt))
    .map(a => ({ ...a, patientName: nameOf(s, a.pid) }));
  const counts = LEVELS.map(lv => ({
    level: lv,
    count: s.alerts.filter(a => ids.has(a.pid) && a.level === lv && a.status !== '处理完成').length,
  }));
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      counts,
      list,
    },
  };
}

function getAlertDetail(query = {}) {
  const s = getState();
  const a = s.alerts.find(x => x.id === query.id);
  if (!a) return { code: 404, message: '异常记录不存在' };
  const p = s.patients.find(x => x.id === a.pid);
  const transferOpts = [
    p.team.backup,
    ...STAFF.filter(x => x.role === '临床医生' && x.name !== a.owner).map(x => x.name),
  ].filter((v, i, arr) => v && v !== a.owner && arr.indexOf(v) === i);
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      alert: a,
      guideText: GUIDES[a.level],
      outcomes: OUTCOMES,
      transferOpts,
      patient: {
        id: p.id,
        name: p.name,
        code: p.code,
        diagnosis: p.diagnosis,
        targets: p.targets,
        team: p.team,
        caregivers: (p.caregivers || []).filter(c => c.status === '有效'),
      },
    },
  };
}

function postAlertHandle(body) {
  return commit(s => {
    const a = s.alerts.find(x => x.id === body.id);
    if (!a) return { code: 404, message: '异常记录不存在' };
    const who = me(s);
    const role = myRole(s);
    const addStep = (text, status) => {
      a.steps.push({ time: stamp(), who, text });
      if (status) a.status = status;
      else if (a.status === '已发送') a.status = '已读';
    };

    if (body.act === 'ask') {
      if (!can(s, 'verify')) return { code: 403, message: '无补问权限' };
      if (!body.question) return { code: 400, message: '请填写补问内容' };
      askPatient(s, a.pid, body.question, a.id);
      if (a.status === '已发送') a.status = '已读';
      return { code: 200, data: { alert: a } };
    }

    if (body.act === 'opinion') {
      if (!can(s, 'clinical')) return { code: 403, message: '医生处理意见需由临床医生填写' };
      if (!body.opinion) return { code: 400, message: '请填写处理意见' };
      a.opinion = body.opinion;
      addStep(`医生意见：${body.opinion}`, '等待结果');
      if (body.notify !== false) notifyPatient(s, a.pid, `${who}对异常的处理意见`, body.opinion, a.level);
      addTimeline(s, a.pid, '异常', `${who} 给出处理意见`);
      return { code: 200, data: { alert: a } };
    }

    if (body.act === 'track') {
      if (!can(s, 'verify')) return { code: 403, message: '无追踪记录权限' };
      addStep(`追踪：${body.execStatus || '等待结果'}${body.note ? `，${body.note}` : ''}`, body.execStatus || '等待结果');
      return { code: 200, data: { alert: a } };
    }

    if (body.act === 'contact') {
      if (!can(s, 'verify')) return { code: 403, message: '无联系记录权限' };
      const mins = Number(body.minutes) || 5;
      logContact(s, a.pid, { method: body.method || '电话', minutes: mins, result: body.result || '已联系', note: body.note || '' });
      addStep(`${body.method || '电话'}联系 ${mins} 分钟：${body.result || '已联系'}${body.note ? `，${body.note}` : ''}`, body.result === '无法联系' ? '无法联系' : null);
      return { code: 200, data: { alert: a } };
    }

    if (body.act === 'transfer') {
      const old = a.owner;
      a.owner = body.to;
      if (!a.notified.includes(body.to)) a.notified.push(body.to);
      addStep(`由 ${old} 转交 ${body.to}（${body.reason || '本人不在岗'}）`);
      return { code: 200, data: { alert: a } };
    }

    if (body.act === 'outcome') {
      if (!can(s, 'clinical')) return { code: 403, message: '结局核实需由临床医生完成' };
      if (!body.basis) return { code: 400, message: '请填写核实依据（如急诊病历、出院小结）' };
      recordOutcome(s, a.pid, { type: body.outcomeType, date: body.date || TODAY, basis: body.basis }, a);
      return { code: 200, data: { alert: a } };
    }

    if (body.act === 'close') {
      if (!(role === '临床医生' || (a.level === '资料核查' && role === '负责学生'))) {
        return { code: 403, message: a.level === '资料核查' ? '当前身份无完成处理权限' : '医学异常处理完成需由临床医生确认' };
      }
      if (a.event && !a.eventResult) {
        return { code: 400, message: '该异常标记为疑似事件，请先完成「结局核实」再关闭处理' };
      }
      if (body.isFalseTrigger && !body.falseReason) {
        return { code: 400, message: '选择误触发时请填写误触发原因' };
      }
      if (body.isFalseTrigger) a.falseTrigger = body.falseReason;
      a.closedBy = who;
      a.closedAt = stamp();
      addStep(`完成处理${body.note ? `：${body.note}` : ''}${body.isFalseTrigger ? `（误触发：${body.falseReason}）` : ''}`, '处理完成');
      addTimeline(s, a.pid, '异常', `${a.level} 处理完成（${who}）`);
      return { code: 200, data: { alert: a } };
    }

    return { code: 400, message: '不支持的异常处理操作' };
  });
}

function getFollow(query = {}) {
  const s = getState();
  const f = query.filter || '全部';
  const ids = visibleIds(s);
  const horizon = addDays(TODAY, 7);
  const fuTypes = ['节点随访', '简短随访'];
  const base = s.tasks.filter(t => ids.has(t.pid) && fuTypes.includes(t.type) && ['待完成', '暂时无法完成'].includes(t.status) && t.ws <= horizon);
  const d90List = visiblePatients(s)
    .filter(p => p.d0 && ['管理中', '暂停'].includes(p.status) && !p.evalDone && dayIndex(p) >= 76)
    .map(p => ({
      id: p.id,
      name: p.name,
      code: p.code,
      dayIndex: dayIndex(p),
      d90Date: addDays(p.d0, 90),
      wsMd: md(addDays(p.d0, 76)),
      weMd: md(addDays(p.d0, 104)),
      student: p.team.student,
    }));
  const counts = {
    全部: base.length,
    进行中: base.filter(isActive).length,
    超窗: base.filter(t => taskState(t) === '超窗').length,
    暂时无法完成: base.filter(t => t.status === '暂时无法完成').length,
    D90评价: d90List.length,
  };
  const filteredTasks = (f === '进行中' ? base.filter(isActive) : f === '超窗' ? base.filter(t => taskState(t) === '超窗') : f === '暂时无法完成' ? base.filter(t => t.status === '暂时无法完成') : base)
    .slice()
    .sort((a, b) => a.we.localeCompare(b.we))
    .map(t => {
      const p = s.patients.find(x => x.id === t.pid);
      return {
        ...t,
        patientName: p ? p.name : '—',
        stateText: taskState(t),
        wsMd: md(t.ws),
        weMd: md(t.we),
        answererOpts: ['患者本人', ...((p && p.caregivers) || []).filter(c => c.status === '有效').map(c => `${c.name}（${c.relation}）`)],
      };
    });
  const recent = s.followups.filter(x => ids.has(x.pid)).slice(0, 6).map(r => ({ ...r, patientName: nameOf(s, r.pid), dateMd: md(r.date) }));
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      counts,
      filter: f,
      tasks: filteredTasks,
      d90List,
      recent,
    },
  };
}

function postFollowAction(body) {
  return commit(s => {
    if (!can(s, 'verify')) return { code: 403, message: '当前身份无随访录入权限' };
    const t = s.tasks.find(x => x.id === body.taskId);
    if (!t) return { code: 404, message: '任务不存在' };
    const who = me(s);
    if (body.act === 'entry') {
      if (!body.summary) return { code: 400, message: '请填写随访摘要' };
      s.followups.unshift({
        id: uid('f'),
        pid: t.pid,
        date: body.date || TODAY,
        node: t.node,
        method: body.method || '电话',
        answerer: body.answerer || '患者本人',
        summary: body.summary,
        verify: '已核实',
        taskId: t.id,
        by: who,
      });
      logContact(s, t.pid, { method: body.method || '电话', minutes: Number(body.minutes) || 10, result: '已联系', note: `${t.node}补访` });
      completeTask(s, t.id, `补访（${body.method || '电话'}）`, body.answerer || '患者本人');
      return { code: 200, data: { ok: true } };
    }
    if (body.act === 'unable') {
      taskUnable(s, t.id, body.reason || '无法联系', body.note || '');
      return { code: 200, data: { ok: true } };
    }
    return { code: 400, message: '未知随访操作' };
  });
}

function getEvalCard(query = {}) {
  const s = getState();
  const p = s.patients.find(x => x.id === query.pid);
  if (!p) return { code: 404, message: '患者不存在' };
  const items = EVAL_ITEMS.map(it => {
    const ap = it.applies(p);
    const val = ap ? it.get(p.eval || {}, p) : null;
    const lab = it.lab ? latestLab(s, p.id, it.lab) : null;
    return {
      k: it.k,
      label: it.label,
      applies: ap,
      value: val,
      status: !ap ? '不适用' : val === null ? '缺项' : '已取得',
      opts: it.opts || null,
      hint: it.hint || '',
      withDate: it.withDate || '',
      latestLabText: lab && ap && val === null ? `最近结果 ${lab.value}（${md(lab.sampleDate)}）` : '',
      defaultVal: lab && ap && val === null ? String(lab.value) : (val !== null ? String(val) : ''),
    };
  });
  const missingCount = items.filter(x => x.applies && x.value === null).length;
  return {
    code: 200,
    data: {
      ...staffHeader(s),
      patient: {
        id: p.id,
        name: p.name,
        code: p.code,
        d0: p.d0,
        d90: p.d0 ? addDays(p.d0, 90) : '—',
        dayIndex: dayIndex(p),
        statusText: statusLabel(p),
        rawStatus: p.status,
        evalDone: !!p.evalDone,
        missingNote: (p.eval && p.eval.missing) || '',
        base: p.base || {},
        mrs0: p.mrs0,
        smoke0: p.smoke0,
      },
      items,
      missingCount,
    },
  };
}

function postEvalCard(body) {
  return commit(s => {
    const p = s.patients.find(x => x.id === body.pid);
    if (!p) return { code: 404, message: '患者不存在' };
    const who = me(s);

    if (body.act === 'item') {
      if (!can(s, 'verify')) return { code: 403, message: '无评价录入权限' };
      const it = EVAL_ITEMS.find(x => x.k === body.key);
      if (!it) return { code: 400, message: '未知评价项' };
      const v = String(body.value ?? '').trim();
      if (!v) return { code: 400, message: '请填写或选择结果' };
      if (it.k === 'bp90' && !/^\d+\/\d+$/.test(v)) return { code: 400, message: '请按「收缩压/舒张压」填写，如 128/78' };
      if (['homeS90', 'ldl90', 'hba1c90', 'weight90'].includes(it.k) && num(v) === null) return { code: 400, message: '请填写有效数值' };
      p.eval = p.eval || {};
      if (it.k === 'bp90') {
        const [a, d] = v.split('/').map(Number);
        p.eval.sbp90 = a;
        p.eval.dbp90 = d;
      } else if (it.opts) {
        p.eval[it.k] = it.k === 'mrs90' ? Number(v) : v;
      } else if (it.k === 'meds90') {
        p.eval[it.k] = v;
      } else {
        p.eval[it.k] = num(v);
      }
      if (it.withDate) p.eval[`${it.k}Date`] = body.valueDate || TODAY;
      if (it.k === 'life90' && v === '死亡') p.eval.mrs90 = 6;
      addTimeline(s, p.id, '评价', `D90评价录入 ${it.label}：${v}（${body.src || 'D90门诊实测'}）`);
      return { code: 200, data: { ok: true } };
    }

    if (body.act === 'done') {
      if (!can(s, 'clinical')) return { code: 403, message: '完成 90 天评价需由临床医生确认' };
      const missing = EVAL_ITEMS.filter(it => it.applies(p) && it.get(p.eval || {}, p) === null).map(it => it.label);
      p.evalDone = true;
      p.evalBy = who;
      p.evalAt = TODAY;
      p.eval = p.eval || {};
      if (missing.length) p.eval.missing = `${missing.join('、')}（${body.why || '报告未取得'}）`;
      s.tasks.filter(t => t.pid === p.id && t.node === 'D90' && t.status === '待完成').forEach(t => {
        t.status = '已完成';
        t.actual = TODAY;
        t.method = 'D90评价';
      });
      addTimeline(s, p.id, '评价', `${who} 完成90天评价${missing.length ? `，缺项：${missing.join('、')}` : ''}${body.next ? `；后续：${body.next}` : ''}`);
      return { code: 200, data: { ok: true } };
    }

    if (body.act === 'status') {
      if (!can(s, 'clinical')) return { code: 403, message: '管理状态变更需临床医生权限' };
      if (!body.reason) return { code: 400, message: '请填写原因或核实依据' };
      if (body.to === '死亡') {
        recordOutcome(s, p.id, { type: '死亡', date: body.date || TODAY, basis: body.reason });
        return { code: 200, data: { ok: true } };
      }
      if (body.to === '暂停') p.status = '暂停';
      if (body.to === '恢复管理') p.status = '管理中';
      if (body.to === '退出') {
        p.status = '已退出';
        p.exitDate = body.date || TODAY;
        p.exitReason = body.reason;
        p.contact = '已退出不再联系';
        s.tasks.filter(t => t.pid === p.id && ['待完成', '暂时无法完成'].includes(t.status)).forEach(t => {
          t.status = '已终止';
          t.reason = '患者退出';
        });
        p.eval = p.eval || {};
        p.eval.missing = `已退出（D${dayIndex(p)}，${body.reason}）`;
      }
      addTimeline(s, p.id, '状态', `${who} 将管理状态变更为「${body.to}」：${body.reason}`);
      return { code: 200, data: { ok: true } };
    }

    return { code: 400, message: '未知操作' };
  });
}

function byStaff(p, staff) {
  return staff === '全部' || [p.team.doctor, p.team.student, p.team.backup].includes(staff);
}
function byEval(p, st) {
  if (st === '已完成') return !!p.evalDone;
  if (st === '未完成') return !p.evalDone && !isGone(p);
  if (st === '死亡或退出') return isGone(p);
  return true;
}

function getEvalStats(query = {}) {
  const s = getState();
  const evalStaff = query.evalStaff || '全部';
  const evalStatus = query.evalStatus || '全部';
  const evalCal = query.evalCal || CALS[0];
  const evalLayer = query.evalLayer || '不分层';

  const all = visiblePatients(s).filter(p => p.d0).filter(p => byStaff(p, evalStaff)).filter(p => byEval(p, evalStatus));
  const ps = all.filter(p => p.evalDone && isDue(p));
  const due = all.filter(isDue);
  const gone = all.filter(isGone);
  const following = all.filter(p => !isDue(p) && !isGone(p));

  let metricsView = [];
  if (evalLayer === '不分层') {
    metricsView = METRICS.map(m => {
      const st = metricStat(s, ps, m, evalCal);
      return { k: m.k, label: m.label, ...st, rows: undefined };
    });
  } else {
    metricsView = METRICS.map(m => ({
      k: m.k,
      label: m.label,
      groups: groupBy(ps, evalLayer).map(([g, gp]) => {
        const st = metricStat(s, gp, m, evalCal);
        return { groupName: `${g}（${gp.length}人）`, ...st, rows: undefined };
      }),
    }));
  }

  const sbpAll = change(ps, sbpChange);
  const sbpByControl = [...new Set(ps.map(control0))].map(g => ({ label: g, ...change(ps.filter(p => control0(p) === g), sbpChange) }));
  const sbpByEtiology = [...new Set(ps.map(etiology))].map(g => ({ label: g, ...change(ps.filter(p => etiology(p) === g), sbpChange) }));
  const otherChanges = [
    { label: '规范诊室舒张压变化（mmHg）', ...change(ps, dbpChange) },
    { label: '家庭收缩压变化（D90前块-基线块，mmHg）', ...change(ps, homeChange) },
    { label: '家庭舒张压变化（D90前块-基线块，mmHg）', ...change(ps, homeDChange) },
    { label: 'LDL-C 绝对变化（mmol/L）', ...change(ps, ldlChange) },
    { label: 'HbA1c 变化（百分点）', ...change(ps, hba1cChange) },
    { label: '体重变化（kg）', ...change(ps, weightChange) },
    { label: 'BMI 变化（kg/m²）', ...change(ps, bmiChange) },
  ];

  const mrs = mrsStats(ps);
  const func = funcStats(ps);
  const events = eventStats(s, ps);
  const process = processStats(s, all);

  const ids = new Set(all.map(p => p.id));
  const expList = s.experience.filter(x => ids.has(x.pid));
  const expThemes = [...new Set(expList.map(x => x.theme))].map(t => ({
    label: t,
    count: expList.filter(x => x.theme === t).length,
  }));

  const ai = s.aiIssues.filter(a => ids.has(a.pid));
  const sc = s.screening;
  const funnel = [
    { label: '筛查', count: sc.length, pct: '100%' },
    { label: '符合条件', count: sc.filter(x => x.eligible).length, pct: pct(sc.filter(x => x.eligible).length / Math.max(1, sc.length)) },
    { label: '已邀请', count: sc.filter(x => x.invited).length, pct: pct(sc.filter(x => x.invited).length / Math.max(1, sc.filter(x => x.eligible).length)) },
    { label: '接受', count: sc.filter(x => x.result === '接受').length, pct: pct(sc.filter(x => x.result === '接受').length / Math.max(1, sc.filter(x => x.invited).length)) },
  ];

  const permRows = STAFF.filter(x => x.role !== '主PI').map(x => ({
    name: x.name,
    role: x.role,
    export: !!s.perms.export[x.name],
    identity: !!s.perms.identity[x.name],
  }));

  return {
    code: 200,
    data: {
      ...staffHeader(s),
      staffOpts: ['全部', ...STAFF.filter(x => x.role !== '主PI').map(x => x.name)],
      statusOpts: ['全部', '已完成', '未完成', '死亡或退出'],
      cals: CALS,
      layers: LAYERS,
      filters: { evalStaff, evalStatus, evalCal, evalLayer },
      batchSummary: {
        enrolled: all.length,
        following: following.length,
        due104: due.length,
        evalDone: ps.length,
        gone: gone.length,
      },
      metricsView,
      changes: {
        sbpAll,
        sbpByControl,
        sbpByEtiology,
        otherChanges,
      },
      mrs,
      func,
      events,
      process,
      experience: {
        total: expList.length,
        all: expStats(expList),
        patient: expStats(expList.filter(x => x.who === '患者')),
        caregiver: expStats(expList.filter(x => x.who === '照护者')),
        themes: expThemes,
      },
      aiAudit: {
        issuesCount: ai.length,
        checkedTotal: s.meta.aiFieldsChecked,
        rate: pct(ai.length / s.meta.aiFieldsChecked),
        omittedCount: ai.filter(x => x.type === '遗漏').length,
        items: ai.map(x => ({ ...x, dateMd: md(x.date) })),
      },
      funnel,
      notEnrolledReasons: sc.filter(x => x.reason).map(x => x.reason).join('；'),
      permRows,
      recentExports: s.meta.exports || [],
    },
  };
}

function getEvalDrill(query = {}) {
  const s = getState();
  const m = METRICS.find(x => x.k === query.metricKey);
  if (!m) return { code: 400, message: '指标不存在' };
  const cal = query.evalCal || CALS[0];
  const all = visiblePatients(s).filter(p => p.d0 && p.evalDone && isDue(p));
  const showName = can(s, 'identity');
  const rows = all
    .map(p => ({ p, ...stateOf(s, p, m, cal) }))
    .filter(r => r.st !== '不适用')
    .map(({ p, st, t }) => {
      const v = m.v(p);
      return {
        pid: p.id,
        code: p.code,
        name: showName ? p.name : '',
        target: m.tg(t),
        control0: layerOf(p, '入组控制状态'),
        etiology: etiology(p),
        value: v === null ? '-' : String(v),
        status: st,
        missing: v === null && p.eval.missing ? p.eval.missing : '',
      };
    });
  return {
    code: 200,
    data: {
      label: m.label,
      cal,
      showName,
      rows,
    },
  };
}

function postTogglePerm(body) {
  return commit(s => {
    if (myRole(s) !== '主PI') return { code: 403, message: '仅主PI可变更数据导出与身份信息权限' };
    const { permKey, staffName } = body;
    s.perms[permKey][staffName] = !s.perms[permKey][staffName];
    return { code: 200, data: { enabled: s.perms[permKey][staffName] } };
  });
}

function postExportCsv(body) {
  return commit(s => {
    if (!can(s, 'export')) return { code: 403, message: '无数据导出权限（需主PI授权）' };
    const tables = body.tables || [];
    if (!tables.length) return { code: 400, message: '请至少选择一类数据表' };
    if (body.from && body.to && body.from > body.to) return { code: 400, message: '起始日期不能晚于截止日期' };
    const idOk = can(s, 'identity');
    const withName = idOk && !!body.includeName;
    const ps = visiblePatients(s)
      .filter(p => p.d0)
      .filter(p => byStaff(p, body.staff || '全部'))
      .filter(p => (body.stage || '全部') === '全部' || statusLabel(p) === body.stage)
      .filter(p => byEval(p, body.evst || '全部'));
    const built = buildTables(s, ps, withName, body.from || '', body.to || '');
    let totalRows = 0;
    const files = tables.map(name => {
      const r = built[name] || [[]];
      totalRows += Math.max(0, r.length - 1);
      return {
        name: `${name}_${TODAY}.csv`,
        tableName: name,
        rowCount: Math.max(0, r.length - 1),
        csv: rowsToCsv(r),
      };
    });
    s.meta.exports = s.meta.exports || [];
    s.meta.exports.unshift({
      id: uid('ex'),
      who: me(s),
      time: stamp(),
      rows: totalRows,
      identity: withName,
      tables: tables.join('、'),
      filter: `${body.staff || '全部'}/${body.stage || '全部'}/${body.evst || '全部'}/${body.from || '—'}~${body.to || '—'}`,
    });
    return { code: 200, data: { totalRows, withName, files } };
  });
}

module.exports = {
  switchStaff,
  getWork,
  postWorkTask,
  getPatients,
  getPatientDetail,
  postPatientAction,
  getEnrollDetail,
  postEnrollAction,
  getAlerts,
  getAlertDetail,
  postAlertHandle,
  getFollow,
  postFollowAction,
  getEvalCard,
  postEvalCard,
  getEvalStats,
  getEvalDrill,
  postTogglePerm,
  postExportCsv,
};
