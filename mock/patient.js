const {
  TODAY,
  USERS,
  commit,
  getState,
  sessionPatients,
  curPatient,
  answererLabel,
  currentPlan,
} = require('./store');
const { dayIndex, md, uid, stamp, nowTime, num, addDays } = require('./engine/utils');
const { GUIDES, PA_OPTIONS, SYMPTOM_GROUPS, labStatus, triageText, blockStats } = require('./engine/rules');
const {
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
  createAlert,
  addTimeline,
} = require('./engine/actions');
const { statusLabel, latestLab, openAlerts, blocksOf, latestBlock, dailyBP } = require('./engine/common');
const { getChatView, handleChatAction } = require('./engine/chat');

const REPORT_PRESETS = {
  血脂四项: [['LDL-C', '1.9', 'mmol/L', '<3.4'], ['TC', '3.8', 'mmol/L', '<5.2'], ['TG', '1.5', 'mmol/L', '<1.7'], ['HDL-C', '1.1', 'mmol/L', '>1.0']],
  '血脂四项+肝酶+CK': [['LDL-C', '1.6', 'mmol/L', '<3.4'], ['TC', '3.5', 'mmol/L', '<5.2'], ['TG', '1.4', 'mmol/L', '<1.7'], ['ALT', '31', 'U/L', '9-50'], ['AST', '26', 'U/L', '15-40'], ['CK', '168', 'U/L', '50-310']],
  肝功能: [['ALT', '28', 'U/L', '9-50'], ['AST', '24', 'U/L', '15-40']],
  CK: [['CK', '150', 'U/L', '50-310']],
  HbA1c: [['HbA1c', '7.2', '%', '4.0-6.0']],
  肾功能: [['肌酐', '80', 'μmol/L', '57-111']],
  其他: [['', '', '', '']],
};

function patientTasks(s, pid) {
  return s.tasks.filter(t => t.pid === pid && !['求助', '资料补齐'].includes(t.type));
}

function todayTasks(s, pid) {
  return patientTasks(s, pid)
    .filter(t => (t.status === '待完成' && t.ws <= TODAY && t.we >= TODAY) || (t.status === '暂时无法完成' && t.we >= TODAY))
    .sort((a, b) => (a.type === '医生补问' ? -1 : 0) - (b.type === '医生补问' ? -1 : 0) || a.we.localeCompare(b.we));
}

function upcomingTasks(s, pid, n = 4) {
  return patientTasks(s, pid)
    .filter(t => t.status === '待完成' && t.ws > TODAY)
    .sort((a, b) => a.ws.localeCompare(b.ws))
    .slice(0, n);
}

function stageText(d) {
  if (d === null || d === undefined) return '待入组';
  if (d <= 7) return '首周建立';
  if (d <= 30) return 'D30 阶段';
  if (d <= 60) return 'D60 阶段';
  if (d <= 90) return 'D90 阶段';
  return '90 天后';
}

function buildTopBar(s) {
  const list = sessionPatients(s);
  const p = curPatient(s);
  return {
    today: TODAY,
    elder: !!s.ui.elder,
    voice: !!s.ui.voice,
    sessionUser: s.session.user,
    sessionRole: s.session.role,
    hasPatient: !!p,
    patient: p ? {
      id: p.id,
      name: p.name,
      code: p.code,
      status: statusLabel(p),
      rawStatus: p.status,
      d0: p.d0,
      dayIndex: dayIndex(p),
      answerer: answererLabel(s, p.id),
      team: p.team,
    } : null,
    managedPatients: list.map(x => ({
      id: x.id,
      name: x.name,
      code: x.code,
      status: statusLabel(x),
      answerer: answererLabel(s, x.id),
      active: !!(p && p.id === x.id),
    })),
    unreadCount: p ? s.notices.filter(n => n.pid === p.id && !n.read).length : 0,
    draftCount: p ? s.drafts.filter(dr => dr.pid === p.id).length : 0,
  };
}

function home() {
  const s = getState();
  const top = buildTopBar(s);
  const p = curPatient(s);
  if (!p) {
    return {
      code: 200,
      data: {
        ...top,
        mode: 'welcome',
        users: USERS,
      },
    };
  }

  if (p.status === '待确认') {
    const teachDone = p.baseline && (s.bp.some(r => r.pid === p.id && r.teaching) || s.timeline.some(t => t.pid === p.id && t.type === '教学'));
    const steps = [
      { label: '扫码建档', done: true },
      { label: `知情授权（${p.consent}）`, done: p.consent === '同意' },
      { label: `照护关系（${(p.caregivers || []).length ? `${p.caregivers.length}人` : '本人使用'}）`, done: true },
      { label: '补齐基线资料', done: !!p.baselineDone },
      { label: '使用教学（示范提交）', done: !!teachDone },
      { label: '医生确认正式入组（D0）', done: false },
    ];
    return {
      code: 200,
      data: {
        ...top,
        mode: 'pending',
        pendingInfo: {
          scanAt: p.scanAt,
          consent: p.consent,
          onset: p.onset,
          onsetPrecision: p.onsetPrecision,
          steps,
        },
      },
    };
  }

  const d = dayIndex(p);
  const pl = currentPlan(s, p.id);
  const blk = latestBlock(s, p);
  const ob = s.officeBP.filter(o => o.pid === p.id).slice(-1)[0] || null;
  const ldl = latestLab(s, p.id, 'LDL-C');
  const hba1c = latestLab(s, p.id, 'HbA1c');
  const t = p.targets || {};

  const homeBpOk = blk && blk.stats.total && t.homeS
    ? (blk.stats.total[0] < t.homeS && blk.stats.total[1] < t.homeD ? '达标' : '未达标')
    : '待测';
  const officeInclusive = t.bpTier === '脑出血后' || String(t.office || '').startsWith('≤');
  const officeBpOk = ob && t.officeS
    ? ((officeInclusive ? ob.mean[0] <= t.officeS && ob.mean[1] <= t.officeD : ob.mean[0] < t.officeS && ob.mean[1] < t.officeD) ? '达标' : '未达标')
    : '待测';
  const ldlOk = ldl && t.ldl ? labStatus(ldl.value, t.ldl) : '待补齐';
  const hba1cOk = t.hba1c ? (hba1c ? labStatus(hba1c.value, t.hba1c) : '待补齐') : '不适用';

  const alerts = openAlerts(s, p.id);
  const tTasks = todayTasks(s, p.id);
  const uTasks = upcomingTasks(s, p.id, 4);
  const myDrafts = s.drafts.filter(dr => dr.pid === p.id);

  return {
    code: 200,
    data: {
      ...top,
      mode: 'active',
      progress: {
        stage: stageText(d),
        day: d,
        pct: Math.min(100, Math.max(4, Math.round((d / 90) * 100))),
        doctor: p.team.doctor,
        student: p.team.student,
        planVersion: pl ? pl.version : null,
        planUnread: !!(pl && !pl.viewed),
        paused: p.status === '暂停',
        exited: p.status === '已退出',
        dead: p.status === '死亡' || p.life === '死亡',
      },
      drafts: myDrafts,
      openAlerts: alerts,
      todayTasks: tTasks,
      upcomingTasks: uTasks,
      targetsCard: p.targets ? {
        homeTarget: t.home,
        homeValue: blk && blk.stats.total ? `${blk.stats.total[0]}/${blk.stats.total[1]} mmHg` : '待测量',
        homeMeta: blk ? `${blk.task.node} · ${blk.stats.days}天${blk.stats.count}次` : '',
        homeStatus: homeBpOk,
        officeTarget: t.office,
        officeValue: ob ? `${ob.mean[0]}/${ob.mean[1]} mmHg` : '—',
        officeStatus: officeBpOk,
        ldlTarget: `<${t.ldl} mmol/L（${t.ldlTier}）`,
        ldlValue: ldl ? `${ldl.value} mmol/L（${md(ldl.sampleDate)}）` : '待复查',
        ldlStatus: ldlOk,
        hba1cShow: !!t.hba1c,
        hba1cTarget: t.hba1c ? `<${t.hba1c}%` : t.hba1cKey,
        hba1cValue: hba1c ? `${hba1c.value}%` : '待复查',
        hba1cStatus: hba1cOk,
        lowerS: t.lowerS,
        note: t.note,
      } : null,
    },
  };
}

function switchPatient(body) {
  return commit(s => {
    const list = sessionPatients(s);
    const target = list.find(x => x.id === body.patientId);
    if (!target) return { code: 404, message: '无权访问该患者档案' };
    s.session.currentPid = target.id;
    return { code: 200, data: { currentPid: target.id, name: target.name, draftCount: s.drafts.filter(dr => dr.pid === target.id).length } };
  });
}

function switchIdentity(body) {
  return commit(s => {
    const u = USERS.find(x => x.user === body.user);
    if (!u) return { code: 404, message: '演示身份不存在' };
    let role = u.role;
    if (role === '新用户') {
      if (s.patients.some(p => p.name === u.user)) role = '本人';
      else if (s.patients.some(p => (p.caregivers || []).some(c => c.name === u.user && c.status === '有效'))) role = '照护者';
    }
    s.session = { user: u.user, role, currentPid: null, appRole: 'patient' };
    const cp = curPatient(s);
    return {
      code: 200,
      data: {
        userInfo: {
          id: `user_${u.user}`,
          role: 'patient',
          name: u.user,
          phone: u.phone,
          relation: role,
          currentPid: cp ? cp.id : null,
          desc: u.desc,
        },
      },
    };
  });
}

function togglePref(body) {
  return commit(s => {
    if (typeof body.elder === 'boolean') s.ui.elder = body.elder;
    if (typeof body.voice === 'boolean') s.ui.voice = body.voice;
    const p = curPatient(s);
    if (p) {
      if (!p.notify) p.notify = { enabled: true, receivers: ['患者本人'], freq: '每日汇总', dnd: '22:00-07:00' };
      if (typeof body.notifyEnabled === 'boolean') p.notify.enabled = body.notifyEnabled;
      if (body.freq) p.notify.freq = body.freq;
      if (body.dnd) p.notify.dnd = body.dnd;
      if (Array.isArray(body.receivers)) p.notify.receivers = body.receivers;
    }
    return { code: 200, data: { elder: s.ui.elder, voice: s.ui.voice } };
  });
}

function enrollCheck(body) {
  const s = getState();
  const { mode, name, birth } = body;
  if (!name) return { code: 400, message: '请填写患者姓名' };
  if (!birth) return { code: 400, message: '请选择出生日期，用于核查重复档案' };
  if (mode === '本人办理' && name !== s.session.user) {
    return { code: 400, message: `本人办理时姓名需与当前微信用户（${s.session.user}）一致` };
  }
  const dup = s.patients.find(p => p.name === name && p.birth === birth) || null;
  return {
    code: 200,
    data: {
      duplicate: dup ? { id: dup.id, code: dup.code, name: dup.name, status: statusLabel(dup) } : null,
    },
  };
}

function enrollJoinCaregiver(body) {
  return commit(s => {
    const p = s.patients.find(x => x.id === body.patientId);
    if (!p) return { code: 404, message: '未找到档案' };
    const user = s.session.user;
    if (!p.caregivers.some(c => c.name === user && c.status !== '已解除')) {
      p.caregivers.push({ id: uid('c'), name: user, relation: body.relation || '待确认', status: '申请加入', perms: ['查看'] });
    }
    addTimeline(s, p.id, '照护', `${user} 扫码申请加入照护关系，待患者或团队确认`);
    return { code: 200, data: { ok: true } };
  });
}

function enrollSubmit(body) {
  return commit(s => {
    if (body.consent === '拒绝') {
      s.screening.push({ id: uid('sc'), date: TODAY, name: body.name, eligible: true, invited: true, result: '拒绝', reason: '扫码后拒绝授权' });
      return { code: 200, data: { rejected: true } };
    }
    const np = createPending(s, {
      name: body.name,
      gender: body.gender,
      birth: body.birth,
      phone: body.phone || '未填写',
      consent: body.consent === '稍后办理' ? '待办理' : body.consent,
      onset: body.onset || '不知道',
      precision: body.onset ? body.precision : '未知',
      caregiver: body.mode === '代他人办理',
      relation: body.relation,
      perms: body.perms,
      comorb: body.comorb || [],
      meds: body.meds || '',
      teaching: !!body.teaching,
      demoBP: body.demoBP || '',
    });
    s.session.role = body.mode === '代他人办理' ? '照护者' : '本人';
    s.session.currentPid = np.id;
    return { code: 200, data: { rejected: false, patient: { id: np.id, code: np.code, name: np.name } } };
  });
}

function getPlan() {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 200, data: { top: buildTopBar(s), current: null, history: [] } };
    const list = s.plans[p.id] || [];
    const cur = list.find(v => v.status === '当前有效') || null;
    if (cur && !cur.viewed) cur.viewed = true;
    const history = list.filter(v => v.status === '历史');
    return {
      code: 200,
      data: {
        top: buildTopBar(s),
        current: cur,
        history,
      },
    };
  });
}

function submitPlanFeedback(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 400, message: '当前无患者档案' };
    const v = planFeedback(s, p.id, body.type, body.date, body.note);
    return { code: 200, data: { plan: v } };
  });
}

function getRecords() {
  const s = getState();
  const p = curPatient(s);
  if (!p) return { code: 200, data: { top: buildTopBar(s), empty: true } };
  const bpList = s.bp.filter(r => r.pid === p.id).slice().sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const byDayMap = new Map();
  bpList.forEach(r => {
    if (!byDayMap.has(r.date)) byDayMap.set(r.date, []);
    byDayMap.get(r.date).push(r);
  });
  const bpDays = [...byDayMap.entries()].map(([date, list]) => {
    const clean = list.filter(x => !x.teaching);
    const meanS = clean.length ? Math.round(clean.reduce((a, x) => a + x.sbp, 0) / clean.length) : list[0].sbp;
    const meanD = clean.length ? Math.round(clean.reduce((a, x) => a + x.dbp, 0) / clean.length) : list[0].dbp;
    return {
      date,
      md: md(date),
      count: list.length,
      mean: `${meanS}/${meanD}`,
      teachingOnly: !clean.length,
      items: list.slice().sort((a, b) => a.time.localeCompare(b.time)),
    };
  });
  const series = p.d0 ? dailyBP(s, p, 30) : null;
  const blk = latestBlock(s, p);
  let blockCard = null;
  if (blk) {
    const st = blk.stats;
    const t = p.targets || {};
    const ok = st.valid && t.homeS ? (st.total[0] < t.homeS && st.total[1] < t.homeD ? '达标' : '未达标') : null;
    blockCard = {
      node: blk.task.node,
      ws: md(blk.task.ws),
      we: md(blk.task.we),
      days: st.days,
      count: st.count,
      valid: st.valid,
      morning: st.morning ? `${st.morning[0]}/${st.morning[1]}` : '—',
      evening: st.evening ? `${st.evening[0]}/${st.evening[1]}` : '—',
      total: st.total ? `${st.total[0]}/${st.total[1]}` : '—',
      status: st.valid ? (ok || '合格块') : '读数不足',
    };
  }
  const curPl = currentPlan(s, p.id);
  return {
    code: 200,
    data: {
      top: buildTopBar(s),
      targets: p.targets,
      series,
      blockCard,
      bpDays,
      glucose: s.glucose.filter(r => r.pid === p.id).slice().reverse(),
      weight: s.weight.filter(r => r.pid === p.id).slice().reverse(),
      labs: s.labs.filter(r => r.pid === p.id).slice().sort((a, b) => b.sampleDate.localeCompare(a.sampleDate)),
      reports: s.reports.filter(r => r.pid === p.id),
      planMeds: curPl ? curPl.meds : [],
      aiMeds: s.aiMeds[p.id] || [],
      followups: s.followups.filter(f => f.pid === p.id),
      timeline: s.timeline.filter(t => t.pid === p.id),
    },
  };
}

function getMeasureMeta() {
  const s = getState();
  const p = curPatient(s);
  return {
    code: 200,
    data: {
      top: buildTopBar(s),
      today: TODAY,
      nowTime: nowTime(),
      reportPresets: REPORT_PRESETS,
      targets: p ? p.targets : null,
    },
  };
}

function postMeasure(body) {
  const s0 = getState();
  const p0 = curPatient(s0);
  if (!p0) return { code: 400, message: '请先建档或选择患者' };
  const { category } = body;

  if (category === 'bp_draft') {
    return commit(s => {
      const dr = {
        id: uid('dr'),
        pid: p0.id,
        kind: 'bp',
        label: `家庭血压 ${(body.readings || []).map(r => `${r.sbp}/${r.dbp}`).join('、')}（${body.period}）`,
        time: stamp(),
        data: body,
      };
      s.drafts.push(dr);
      return { code: 200, data: { draftSaved: true, draft: dr } };
    });
  }

  if (category === 'bp') {
    const readings = (body.readings || []).map(r => ({ sbp: num(r.sbp), dbp: num(r.dbp), hr: num(r.hr) })).filter(r => r.sbp !== null || r.dbp !== null);
    if (!readings.length) return { code: 400, message: '请至少填写1遍收缩压和舒张压' };
    for (const r of readings) {
      if (r.sbp === null || r.dbp === null) return { code: 400, message: '每一遍都需要同时填写收缩压和舒张压' };
      if (r.sbp < 60 || r.sbp > 260 || r.dbp < 30 || r.dbp > 160) return { code: 400, message: `读数 ${r.sbp}/${r.dbp} 超出可能范围，请核对` };
      if (r.sbp <= r.dbp) return { code: 400, message: '收缩压应大于舒张压，请检查是否填反' };
      if (r.hr !== null && (r.hr < 30 || r.hr > 200)) return { code: 400, message: `心率 ${r.hr} 超出可能范围，请核对` };
    }
    const dup = !body.teaching && s0.bp.some(r => r.pid === p0.id && r.date === body.date && r.period === body.period && readings.some(x => x.sbp === r.sbp && x.dbp === r.dbp));
    if (dup && !body.forceDuplicate) {
      return { code: 409, data: { confirmType: 'duplicate', message: '这一时段已有相同读数，可能是重复提交。仍要提交吗？' } };
    }
    if (!body.teaching && readings.length === 1 && (body.kind || '常规') === '常规' && !body.forceSingle) {
      return { code: 409, data: { confirmType: 'single', message: '规范测量需要测2遍。确认只提交1遍吗？' } };
    }
    return commit(s => {
      const res = submitBP(s, p0.id, { ...body, readings });
      return {
        code: 200,
        data: {
          title: body.teaching ? '示范提交完成' : '血压已提交',
          success: `${readings.map(r => `${r.sbp}/${r.dbp}`).join('、')} mmHg`,
          aid: res.alert ? res.alert.id : null,
          alert: res.alert,
          linked: res.linked.map(t => t.title.split('：')[0]),
          teaching: !!body.teaching,
          tip: res.tip || '',
        },
      };
    });
  }

  if (category === 'glucose') {
    const hi = !!body.hi;
    const value = num(body.value);
    if (!hi && (value === null || value <= 0)) return { code: 400, message: '请填写血糖数值，或勾选「显示 HI」' };
    return commit(s => {
      const res = submitGlucose(s, p0.id, { ...body, hi, value: hi ? null : value });
      return {
        code: 200,
        data: {
          title: '血糖已提交',
          success: `${hi ? 'HI' : `${value} ${body.unit || 'mmol/L'}`}（${body.point || '空腹'}）`,
          aid: res.alert ? res.alert.id : null,
          alert: res.alert,
          linked: res.linked.map(t => t.title.split('：')[0]),
          tip: res.tip || '',
        },
      };
    });
  }

  if (category === 'weight') {
    const raw = num(body.value);
    if (raw === null) return { code: 400, message: '请填写体重' };
    const unit = body.unit || 'kg';
    const kg = unit === '斤' ? Math.round((raw / 2) * 10) / 10 : raw;
    if (kg < 25 || kg > 200) return { code: 400, message: `体重 ${kg} kg 超出可能范围，请核对单位` };
    return commit(s => {
      const res = submitWeight(s, p0.id, { date: body.date || TODAY, value: raw, unit, src: body.src || '家庭体重秤' });
      return {
        code: 200,
        data: {
          title: '体重已提交',
          success: `${raw} ${unit}${unit === 'kg' ? '' : `（${kg} kg）`}`,
          aid: null,
          linked: res.linked.map(t => t.title.split('：')[0]),
          tip: '',
        },
      };
    });
  }

  if (category === 'report') {
    if (!body.sampleDate) return { code: 400, message: '请选择报告上的采样日期' };
    const items = (body.items || []).filter(r => r.item && num(r.value) !== null).map(r => ({ ...r, value: num(r.value) }));
    if (!items.length) return { code: 400, message: '请至少填写一项检验结果' };
    if (!body.checked) return { code: 400, message: '请先勾选「已对照原报告逐项核对」' };
    const dup = s0.reports.some(r => r.pid === p0.id && r.sampleDate === body.sampleDate && r.title === body.title);
    if (dup && !body.forceDuplicate) {
      return { code: 409, data: { confirmType: 'duplicate', message: '同一采样日期已上传过同类报告，可能重复。仍要提交吗？' } };
    }
    return commit(s => {
      const res = submitReport(s, p0.id, { title: body.title, sampleDate: body.sampleDate, items });
      return {
        code: 200,
        data: {
          title: '报告已提交',
          success: `${body.title}（采样 ${md(body.sampleDate)}），待团队核实`,
          aid: res.alert ? res.alert.id : null,
          alert: res.alert,
          linked: res.linked.map(t => t.title.split('：')[0]),
          tip: '',
        },
      };
    });
  }

  if (category === 'med') {
    if (!body.hasPhoto && !body.name && !body.note) return { code: 400, message: '请拍照或填写药名、实际服法' };
    return commit(s => {
      const res = submitMed(s, p0.id, { name: body.name, note: body.note, src: body.src || '外院处方', date: body.date || TODAY });
      return {
        code: 200,
        data: {
          title: '已提交用药资料',
          success: '团队会核对实际用药与计划是否一致',
          aid: res.alert ? res.alert.id : null,
          alert: res.alert,
          linked: [],
          tip: '',
        },
      };
    });
  }

  if (category === 'visit') {
    if (!body.hospital || !body.reason) return { code: 400, message: '请填写医院名称和就诊原因' };
    if (body.admitDate && body.dischargeDate && body.dischargeDate < body.admitDate) {
      return { code: 400, message: '出院日期不能早于入院日期' };
    }
    return commit(s => {
      const res = submitVisit(s, p0.id, {
        date: body.date || TODAY,
        type: body.type || '门诊',
        hospital: body.hospital,
        reason: body.reason,
        material: body.material || '暂无材料',
        admitDate: body.type === '住院' ? body.admitDate || '' : '',
        dischargeDate: body.type === '住院' ? body.dischargeDate || '' : '',
      });
      return {
        code: 200,
        data: {
          title: '就诊信息已提交',
          success: `${body.type || '门诊'} · ${body.hospital}`,
          aid: res.alert ? res.alert.id : null,
          alert: res.alert,
          linked: [],
          tip: '',
        },
      };
    });
  }

  return { code: 400, message: '未知提交类别' };
}

function retryDraft(body) {
  return commit(s => {
    const d = s.drafts.find(x => x.id === body.draftId);
    if (!d) return { code: 404, message: '草稿不存在' };
    const readings = (d.data.readings || []).map(r => ({ sbp: num(r.sbp), dbp: num(r.dbp), hr: num(r.hr) })).filter(r => r.sbp !== null && r.dbp !== null);
    const res = submitBP(s, d.pid, { ...d.data, readings });
    s.drafts = s.drafts.filter(x => x.id !== d.id);
    return {
      code: 200,
      data: {
        title: '草稿已重新提交',
        success: d.label,
        aid: res.alert ? res.alert.id : null,
        linked: res.linked.map(t => t.title.split('：')[0]),
        teaching: !!d.data.teaching,
        tip: res.tip || '',
      },
    };
  });
}

function deleteDraft(body) {
  return commit(s => {
    s.drafts = s.drafts.filter(x => x.id !== body.draftId);
    return { code: 200, data: { ok: true } };
  });
}

function handleTaskAction(body) {
  return commit(s => {
    const p = curPatient(s);
    const t = body.taskId ? s.tasks.find(x => x.id === body.taskId) : null;
    const { act } = body;
    if (act === 'unable') {
      if (!t) return { code: 404, message: '任务不存在' };
      taskUnable(s, t.id, body.reason, body.note);
      return { code: 200, data: { openSymptom: body.reason === '身体不适' } };
    }
    if (act === 'recheckMark') {
      if (!t) return { code: 404, message: '任务不存在' };
      t.links.push(`${body.statusText} ${TODAY}`);
      addTimeline(s, t.pid, '任务', `${t.title}：${body.statusText}`);
      return { code: 200, data: { ok: true } };
    }
    if (act === 'replyDoctor') {
      if (!t) return { code: 404, message: '任务不存在' };
      const text = [body.quick, body.answer].filter(Boolean).join('；');
      if (!text) return { code: 400, message: '请选择或填写回复内容' };
      const who = answererLabel(s, t.pid);
      t.answer = { text, time: stamp(), who };
      completeTask(s, t.id, '患者回复', who);
      addTimeline(s, t.pid, '随访', `回复医生补问：${text}`);
      const tt = triageText(text);
      let aid = null;
      if (tt) aid = createAlert(s, { pid: t.pid, level: tt.level, trigger: tt.reason, source: '补问回复' }).id;
      if (body.quick === '需要帮助') requestHelp(s, t.pid, '补问回复需要帮助', body.answer || '');
      return { code: 200, data: { aid } };
    }
    if (act === 'finishTeaching') {
      const tt = t || (p && s.tasks.find(x => x.pid === p.id && x.type === '使用教学' && x.status === '待完成'));
      if (tt) completeTask(s, tt.id, '小程序教学', answererLabel(s, p.id));
      else if (p) addTimeline(s, p.id, '教学', '完成使用教学阅读');
      return { code: 200, data: { ok: true } };
    }
    if (act === 'bookNodeVisit') {
      if (!t) return { code: 404, message: '任务不存在' };
      requestHelp(s, t.pid, `预约${t.node}门诊补访`, body.note || '');
      return { code: 200, data: { ok: true } };
    }
    return { code: 400, message: '不支持的任务操作' };
  });
}

function getDiscomfortMeta() {
  const s = getState();
  return {
    code: 200,
    data: {
      top: buildTopBar(s),
      symptomGroups: SYMPTOM_GROUPS,
    },
  };
}

function postDiscomfort(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 400, message: '请先选择患者' };
    const symptoms = body.symptoms || [];
    const desc = String(body.desc || '').trim();
    if (!symptoms.length && !desc) return { code: 400, message: '请勾选症状或填写描述' };
    let a = reportSymptoms(s, p.id, {
      symptoms,
      desc,
      relieved: body.relieved || '仍在持续',
      onset: body.onset || '',
      lastNormal: body.lastNormal || '',
      helper: body.helper || '',
      source: '不适反馈',
    });
    const tt = desc ? triageText(desc) : null;
    if (tt && a.level !== '立即就医') {
      a = createAlert(s, { pid: p.id, level: '立即就医', trigger: tt.reason, source: '不适反馈' });
    }
    return {
      code: 200,
      data: {
        title: '已提交不适反馈',
        success: '已按规则分流，请按下方指引行动',
        aid: a.id,
        alert: a,
      },
    };
  });
}

function getGuide(query) {
  const s = getState();
  const a = query.aid ? s.alerts.find(x => x.id === query.aid) : null;
  const p = a ? s.patients.find(x => x.id === a.pid) : curPatient(s);
  return {
    code: 200,
    data: {
      elder: !!s.ui.elder,
      voice: !!s.ui.voice,
      alert: a || null,
      guideText: a ? GUIDES[a.level] : '',
      paOptions: a ? PA_OPTIONS[a.level] || [] : [],
      patient: p ? { id: p.id, name: p.name, team: p.team } : null,
    },
  };
}

function postAlertAction(body) {
  return commit(s => {
    const a = patientAction(s, body.aid, body.actionText);
    if (!a) return { code: 404, message: '未找到异常记录' };
    return { code: 200, data: { alert: a } };
  });
}

function getNotices() {
  const s = getState();
  const p = curPatient(s);
  return {
    code: 200,
    data: {
      top: buildTopBar(s),
      list: p ? s.notices.filter(n => n.pid === p.id) : [],
    },
  };
}

function readNotices(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 200, data: { ok: true } };
    s.notices.filter(n => n.pid === p.id && (!body.id || n.id === body.id)).forEach(n => { n.read = true; });
    return { code: 200, data: { ok: true } };
  });
}

function getChat(query) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 200, data: { top: buildTopBar(s), chat: null } };
    if (query && query.startKey) {
      handleChatAction(s, p.id, { act: 'start', key: query.startKey, taskId: query.taskId || null });
    }
    return {
      code: 200,
      data: {
        top: buildTopBar(s),
        chat: getChatView(s, p.id),
      },
    };
  });
}

function postChat(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 400, message: '当前无患者档案' };
    const chat = handleChatAction(s, p.id, body);
    return {
      code: 200,
      data: {
        top: buildTopBar(s),
        chat,
      },
    };
  });
}

function getMine() {
  const s = getState();
  const p = curPatient(s);
  const cgs = p ? (p.caregivers || []).map(c => ({
    ...c,
    permsText: Array.isArray(c.perms) ? c.perms.join('、') : (c.perms || ''),
  })) : [];
  const proxyCandidates = p
    ? (p.caregivers || []).filter(c => c.status === '有效' && c.perms.includes('代填') && c.name !== s.session.user)
    : [];
  const notify = p ? {
    enabled: true,
    receivers: ['患者本人'],
    freq: '每日汇总',
    dnd: '22:00-07:00',
    ...(p.notify || {}),
  } : null;
  return {
    code: 200,
    data: {
      top: buildTopBar(s),
      users: USERS,
      patient: p ? {
        id: p.id,
        name: p.name,
        code: p.code,
        status: statusLabel(p),
        d0: p.d0,
        consent: p.consent,
        team: p.team,
        notify,
        caregivers: cgs,
        requests: p.requests || [],
      } : null,
      proxyCandidates,
    },
  };
}

function postHelp(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 400, message: '请先选择患者' };
    const { kind, note, who, timeSlot, topic } = body;
    if (kind === '请人代填') {
      const targetWho = who || '工作人员电话代填';
      requestHelp(s, p.id, '请人代填', targetWho);
      if (targetWho !== '工作人员电话代填') {
        s.notices.unshift({ id: uid('n'), pid: p.id, time: stamp(), title: '代填请求', body: `${s.session.user} 请 ${targetWho} 帮忙代填今日任务`, level: null, read: false });
      }
      return { code: 200, data: { ok: true } };
    }
    if (kind === '请团队联系') {
      const detail = `${topic || '操作问题'}，${timeSlot || '尽快'}${note ? `，${note}` : ''}`;
      requestHelp(s, p.id, '请团队联系', detail);
      return { code: 200, data: { ok: true } };
    }
    requestHelp(s, p.id, kind || '需要帮助', note || '');
    return { code: 200, data: { ok: true } };
  });
}

function manageCaregiver(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 400, message: '请先选择患者' };
    const { act } = body;
    if (act === 'invite') {
      if (!body.name) return { code: 400, message: '请填写被邀请人姓名' };
      const perms = body.perms && body.perms.length ? body.perms : ['查看', '提醒'];
      p.caregivers.push({ id: uid('c'), name: body.name, relation: body.relation || '家属', status: '邀请中', perms });
      addTimeline(s, p.id, '照护', `${s.session.user} 邀请 ${body.name}（${body.relation || '家属'}）成为照护者，权限 ${perms.join('、')}`);
      return { code: 200, data: { caregivers: p.caregivers } };
    }
    const cg = p.caregivers.find(x => x.id === body.cgId);
    if (!cg) return { code: 404, message: '未找到照护记录' };
    if (act === 'approve') {
      cg.status = '有效';
      addTimeline(s, p.id, '照护', `${s.session.user} 确认照护者 ${cg.name}（${cg.relation}）生效`);
    } else if (act === 'remove') {
      cg.status = '已解除';
      addTimeline(s, p.id, '照护', `${s.session.user} 解除照护关系：${cg.name}，访问与代填权限已收回`);
    }
    const nextCur = curPatient(s);
    return { code: 200, data: { caregivers: p.caregivers, currentPid: nextCur ? nextCur.id : null } };
  });
}

function postStatusRequest(body) {
  return commit(s => {
    const p = curPatient(s);
    if (!p) return { code: 400, message: '请先选择患者' };
    const { kind, reason, until, note } = body;
    const fullReason = `${reason || '外出或住院'}${until ? `，预计 ${until} 恢复` : ''}${note ? `，${note}` : ''}`;
    p.requests = p.requests || [];
    p.requests.push({ date: TODAY, kind: kind || '申请暂停', reason: fullReason, status: '待团队确认', by: answererLabel(s, p.id) });
    requestHelp(s, p.id, kind || '申请暂停', fullReason);
    return { code: 200, data: { requests: p.requests } };
  });
}

module.exports = {
  home,
  switchPatient,
  switchIdentity,
  togglePref,
  enrollCheck,
  enrollJoinCaregiver,
  enrollSubmit,
  getPlan,
  submitPlanFeedback,
  getRecords,
  getMeasureMeta,
  postMeasure,
  retryDraft,
  deleteDraft,
  handleTaskAction,
  getDiscomfortMeta,
  postDiscomfort,
  getGuide,
  postAlertAction,
  getNotices,
  readNotices,
  getChat,
  postChat,
  getMine,
  postHelp,
  manageCaregiver,
  postStatusRequest,
};
