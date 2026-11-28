const { TODAY, md, uid, nowTime } = require('./utils');
const { triageText, GUIDES } = require('./rules');
const { createAlert, addTimeline, completeTask, submitVisit, requestHelp, answererLabel } = require('./actions');
const { KEY_DRUGS, parseMed, currentPlan } = require('./common');
const { isActive } = require('./schedule');

const MED_STATES = ['按时服用', '偶尔漏服', '已停用', '缺药'];
const SYM_OPTS = ['没有', '轻微头晕或乏力', '站起来时头晕眼前发黑', '新出现出血（牙龈、鼻、皮下）', '口角歪斜、肢体无力或说话不清', '其他不舒服'];
const SCALE = ['1 很差', '2', '3', '4', '5 很好'];
const PHOTO_SAMPLES = ['苯磺酸氨氯地平片 5mg 每日1次 1片', '阿托伐他汀钙片 20mg 每晚1次 1片', '缬沙坦胶囊 80mg 每日1次 1粒', '硫酸氢氯吡格雷片 75mg 每日1次 1片'];
const VOICE_SAMPLES = {
  symText: '这两天下午有点头晕，休息一会儿就好了',
  visitText: '上周三去了社区医院开药，医生加了一种降压药',
  issue: '字再大一点就好了，上传报告要拍好几张',
  meds: '阿司匹林每天都吃，降压药忘了一次',
};

const SCRIPTS = {
  weekly: {
    title: '每周短对话',
    intro: p => `您好，我是随访助手。接下来用约3分钟核对${p.name}近7天的情况：用药、不适、外院就诊和执行困难。可以随时暂停，答错了可点「更正上一题」。如有紧急不适请直接拨打120。`,
    steps: [
      { k: 'meds', type: 'meds', q: '第1题：请逐个确认近7天每种药的服用情况。' },
      { k: 'sym', q: '第2题：近7天有没有新的不舒服？', opts: SYM_OPTS },
      { k: 'symText', type: 'text', q: '请简单描述不舒服的情况，以及大概从什么时候开始。', when: a => a.sym === '其他不舒服' || a.sym === '轻微头晕或乏力' },
      { k: 'visit', q: '第3题：近7天有没有去其他医院看病、急诊或住院？', opts: ['没有', '门诊', '急诊', '住院'] },
      { k: 'visitText', type: 'text', q: '请告诉我医院名称和就诊原因，有病历可以稍后在「健康记录」里拍照上传。', when: a => a.visit && a.visit !== '没有' },
      { k: 'diff', q: '第4题：按计划测量和服药，有没有困难？', opts: ['没有困难', '经常忘记', '血压计等设备有问题', '买药或费用困难', '不会操作小程序', '其他困难'] },
    ],
  },
  baseline: {
    title: '补齐基线资料',
    intro: () => '您好，在医生门诊核实前，我们先补充一些基本情况。不清楚的可以选「不知道」，不想回答可以选「拒绝回答」，医生会在门诊再核对。',
    steps: [
      { k: '吸烟饮酒活动饮食', q: '您现在吸烟吗？', opts: ['不吸烟', '已戒烟', '吸烟', '不知道', '拒绝回答'] },
      { k: '既有家庭血压', q: '家里以前测过血压吗？大多在什么范围？', opts: ['没测过', '测过，大多<140/90', '测过，常≥140/90', '不知道'] },
      { k: '实际用药与近7天执行', type: 'text', q: '请说出现在吃的药（也可以点下方相机拍药盒），近7天有没有漏服？' },
      { k: '过敏不耐受及既往出血', q: '有没有药物过敏，或以前出过血（如胃出血、脑出血）？', opts: ['没有', '有药物过敏', '以前有过出血', '不知道', '拒绝回答'] },
      { k: '设备与测量条件', q: '家里有什么血压计？', opts: ['上臂式电子血压计', '只有手腕式', '没有血压计', '不知道'] },
      { k: '使用与就诊条件', q: '使用小程序和来医院复诊方便吗？', opts: ['本人能独立使用，复诊方便', '需要家人帮忙使用', '复诊路途较远或困难', '不知道'] },
    ],
  },
  experience: {
    title: '体验访谈',
    intro: () => '想听听您使用这段时间的真实感受，大约1分钟，结果只用于改进服务。如不确定可选「无法判断」。',
    steps: [
      { k: 'ease', q: '用起来容易吗？', opts: ['5 很容易', '4 比较容易', '3 一般', '2 比较困难', '1 很困难', '无法判断'] },
      { k: 'help', q: '对管理病情有帮助吗？', opts: ['5 很有帮助', '4 比较有帮助', '3 一般', '2 帮助较少', '1 没有帮助', '无法判断'] },
      { k: 'burden', q: '测量和填写的负担重吗？', opts: ['1 很轻', '2 比较轻', '3 一般', '4 比较重', '5 很重', '无法判断'] },
      { k: 'remind', q: '提醒的频次怎么样？', opts: ['提醒及时', '合适', '提醒偏多', '提醒太多'] },
      { k: 'willing', q: '90天后还愿意继续使用吗？', opts: ['愿意', '不确定', '不愿意'] },
      { k: 'issue', type: 'text', q: '最希望我们改进的一点是什么？没有可以输入「无」。' },
    ],
  },
};

function chatOf(s, pid) {
  if (!s.chats[pid]) {
    const p = s.patients.find(x => x.id === pid);
    s.chats[pid] = {
      msgs: p ? [{ id: uid('msg'), from: 'ai', text: `您好，我是${p.name}的随访助手。我可以陪您完成每周短对话、补充资料，也可以把您的问题转给负责团队。我不能替代医生做诊断或调整用药。`, card: null, time: nowTime() }] : [],
      script: null,
      step: 0,
      answers: {},
      history: [],
      paused: false,
      emergency: null,
      taskId: null,
      deferred: [],
      qLen: 0,
    };
  }
  return s.chats[pid];
}

function push(c, from, text, card = null) {
  c.msgs.push({ id: uid('msg'), from, text, card, time: nowTime() });
}

function planMeds(s, p) {
  const pl = currentPlan(s, p.id);
  const names = pl ? pl.meds.filter(m => m.change !== '停用').map(m => m.name) : [];
  (s.aiMeds[p.id] || []).forEach(m => {
    if (!names.includes(m.name) && m.name !== '处方/药盒照片') names.push(m.name);
  });
  return names.map(n => ({ name: n, isKey: KEY_DRUGS.some(k => n.includes(k)), st: '按时服用' }));
}

function summaryRows(c) {
  const a = c.answers;
  if (c.script === 'weekly') {
    return [
      { k: '用药', v: (a.meds || []).map(m => `${m.name}：${m.st}`).join('；') || '—' },
      { k: '不适', v: `${a.sym || '—'}${a.symText ? `（${a.symText}）` : ''}` },
      { k: '外院就诊', v: `${a.visit || '—'}${a.visitText ? `（${a.visitText}）` : ''}` },
      { k: '执行困难', v: a.diff || '—' },
    ];
  }
  if (!c.script || !SCRIPTS[c.script]) return [];
  const labelMap = { ease: '易用性', help: '帮助程度', burden: '负担', remind: '提醒频次', willing: '继续意愿', issue: '改进建议' };
  return SCRIPTS[c.script].steps
    .filter(st => a[st.k] !== undefined)
    .map(st => ({ k: labelMap[st.k] || st.k.slice(0, 6), v: String(a[st.k]) }));
}

function ask(s, c, p) {
  const sc = SCRIPTS[c.script];
  let i = c.step;
  while (i < sc.steps.length && sc.steps[i].when && !sc.steps[i].when(c.answers)) i += 1;
  c.step = i;
  c.qLen = c.msgs.length;
  if (i >= sc.steps.length) {
    push(c, 'ai', '好的，所有问题都回答完了。请核对下面的汇总，确认无误后提交；如需修改可点「更正上一题」。', { type: 'summary', rows: summaryRows(c) });
    return;
  }
  const st = sc.steps[i];
  push(c, 'ai', st.q, st.type === 'meds' ? { type: 'meds', meds: planMeds(s, p), done: false } : null);
}

function startScript(s, pid, key, taskId = null) {
  const p = s.patients.find(x => x.id === pid);
  const c = chatOf(s, pid);
  let tid = taskId;
  if (!tid && key === 'weekly') {
    const t = s.tasks.find(x => x.pid === pid && x.type === '简短随访' && isActive(x));
    tid = t ? t.id : null;
  }
  Object.assign(c, { script: key, step: 0, answers: {}, history: [], paused: false, emergency: null, taskId: tid, deferred: [] });
  const t = tid && s.tasks.find(x => x.id === tid);
  push(c, 'sys', `开始「${SCRIPTS[key].title}」${t ? ` · ${t.node}` : ''} · 回答者：${answererLabel(s, pid)}`);
  push(c, 'ai', SCRIPTS[key].intro(p));
  ask(s, c, p);
  return c;
}

function emergency(s, c, p, reason) {
  const a = createAlert(s, { pid: p.id, level: '立即就医', trigger: reason, source: 'AI对话' });
  c.emergency = a.id;
  if (c.script) c.paused = true;
  push(c, 'ai', '您描述的情况可能是卒中或其他急症的警示信号，对话已暂停。', { type: 'emergency', aid: a.id, guide: GUIDES['立即就医'] });
}

function dayAlert(s, c, p, reason) {
  createAlert(s, { pid: p.id, level: '当日评估', trigger: reason, source: 'AI对话' });
  push(c, 'ai', `这个情况需要今天评估，已通知${p.team.doctor}和${p.team.student}，今天内会联系您。联系不上时：${p.team.backupPath}。我们先继续后面的问题。`);
}

function hook(s, c, p, st, v) {
  const who = answererLabel(s, p.id);
  if (st.k === 'meds') {
    const list = Array.isArray(v) ? v : [];
    const key = list.filter(m => ['已停用', '缺药'].includes(m.st) && KEY_DRUGS.some(k => m.name.includes(k)));
    if (key.length) dayAlert(s, c, p, `关键药物中断或缺药：${key.map(m => `${m.name}${m.st}`).join('、')}（每周对话，回答者：${who}）`);
    const other = list.filter(m => m.st !== '按时服用' && !key.includes(m));
    if (other.length) c.deferred.push({ k: 'meds', text: `用药执行：${other.map(m => `${m.name}${m.st}`).join('、')}` });
    return;
  }
  if (c.script !== 'weekly') return;
  if (st.k === 'sym') {
    if (v === '口角歪斜、肢体无力或说话不清') emergency(s, c, p, `每周对话报告：新出现口角歪斜、肢体无力或说话不清（回答者：${who}）`);
    else if (v === '站起来时头晕眼前发黑') dayAlert(s, c, p, `体位性低血压线索：站起来时头晕眼前发黑（每周对话，回答者：${who}）`);
    else if (v === '新出现出血（牙龈、鼻、皮下）') dayAlert(s, c, p, `新发可见出血：牙龈、鼻或皮下（每周对话，回答者：${who}）`);
  }
  if (st.k === 'symText' && !c.paused) c.deferred.push({ k: 'symText', text: `不适：${c.answers.sym}，${v}` });
  if (st.k === 'diff' && v !== '没有困难') c.deferred.push({ k: 'diff', text: `执行困难：${v}` });
}

function answer(s, c, p, v, display) {
  const sc = SCRIPTS[c.script];
  if (!sc) return;
  const st = sc.steps[c.step];
  if (!st) return;
  if (st.type === 'meds') {
    const lastMedsMsg = [...c.msgs].reverse().find(m => m.card && m.card.type === 'meds');
    if (lastMedsMsg) lastMedsMsg.card.done = true;
  }
  c.history.push({ step: c.step, len: c.qLen });
  push(c, 'me', display || v);
  c.answers[st.k] = v;
  if (typeof v === 'string' && !(st.opts && st.opts.includes(v))) {
    const t = triageText(v);
    if (t) {
      emergency(s, c, p, `${t.reason}（${sc.title}，回答者：${answererLabel(s, p.id)}）`);
      c.step += 1;
      return;
    }
  }
  hook(s, c, p, st, v);
  c.step += 1;
  if (!c.paused) ask(s, c, p);
}

function theme(text = '') {
  if (/字|看不清|操作|不会|按钮/.test(text)) return '操作';
  if (/拍|上传|照片/.test(text)) return '上传';
  if (/看不懂|不明白|图/.test(text)) return '理解';
  if (/频繁|太多|麻烦|时间|每天/.test(text)) return '时间负担';
  return '其他';
}

function finish(s, c, p) {
  const who = answererLabel(s, p.id);
  const task = c.taskId && s.tasks.find(t => t.id === c.taskId);
  const a = c.answers;
  if (c.script === 'weekly') {
    const summary = summaryRows(c).map(r => `${r.k}：${r.v}`).join('；');
    s.followups.unshift({ id: uid('f'), pid: p.id, date: TODAY, node: task ? task.node : '主动对话', method: 'AI对话', answerer: who, summary, verify: '待核实' });
    s.aiMeds[p.id] = s.aiMeds[p.id] || [];
    (a.meds || []).forEach(m => {
      const ex = s.aiMeds[p.id].find(x => x.name === m.name);
      const note = m.st === '按时服用' ? '' : `近7天${m.st}（${md(TODAY)}对话）`;
      if (ex) {
        ex.source = `AI对话 ${md(TODAY)}`;
        if (note) { ex.note = note; ex.verify = '待核实'; }
      } else {
        s.aiMeds[p.id].push({ id: uid('m'), name: m.name, spec: '', dose: '', freq: '', start: '', source: `AI对话 ${md(TODAY)}`, verify: '待核实', note });
      }
    });
    if (c.deferred.length) createAlert(s, { pid: p.id, level: '常规医学复核', trigger: `每周对话：${c.deferred.map(d => d.text).join('；')}`, source: 'AI对话' });
    if (a.visit && a.visit !== '没有') submitVisit(s, p.id, { date: '近7天内', type: a.visit, hospital: a.visitText || '未说明', reason: '详见对话描述', material: 'AI对话报告，材料待上传' });
    if (task && task.status !== '已完成') completeTask(s, task.id, 'AI对话', who);
    else addTimeline(s, p.id, '随访', `主动完成每周短对话（回答者：${who}）`);
    push(c, 'ai', `已提交，谢谢！汇总已转给${p.team.student}核对${c.deferred.length ? '，需要复核的内容团队会在3天内给出意见' : ''}。`);
  } else if (c.script === 'baseline') {
    p.baselineAnswers = { ...a };
    Object.entries(a).forEach(([g, v]) => {
      if (g in p.baseline) p.baseline[g] = ['不知道', '拒绝回答'].includes(v) ? v : '待核实';
    });
    p.baselineDone = true;
    if (a['吸烟饮酒活动饮食']) p.smoke0 = a['吸烟饮酒活动饮食'];
    addTimeline(s, p.id, '基线', `通过AI对话补充基线 ${Object.keys(a).length} 组（回答者：${who}），待门诊核实`);
    push(c, 'ai', `基线资料已提交，${p.team.doctor}会在门诊逐项核对后确认入组。`);
  } else if (c.script === 'experience') {
    const n = v => parseInt(v, 10) || null;
    s.experience.push({
      id: uid('x'),
      pid: p.id,
      node: task ? task.node : '随时',
      who: s.session.role === '照护者' ? '照护者' : '患者',
      ease: n(a.ease),
      help: n(a.help),
      burden: n(a.burden),
      willing: a.willing,
      remind: a.remind,
      issue: a.issue || '无',
      theme: theme(a.issue),
    });
    if (task) task.links.push('体验访谈');
    addTimeline(s, p.id, '随访', `完成体验访谈（回答者：${who}）`);
    push(c, 'ai', '感谢您的反馈，我们会认真改进。');
  }
  c.script = null;
  c.paused = false;
  c.emergency = null;
  c.history = [];
}

function freeText(s, c, p, text) {
  push(c, 'me', text);
  const t = triageText(text);
  if (t) {
    emergency(s, c, p, `${t.reason}（AI对话，回答者：${answererLabel(s, p.id)}）`);
    return;
  }
  if (/目标|多少合适|控制到/.test(text) && p.targets) {
    push(c, 'ai', `根据医生发布的计划：家庭血压目标 ${p.targets.home}，诊室血压目标 ${p.targets.office}，LDL-C 目标 <${p.targets.ldl} mmol/L。具体调整请以医生意见为准。`);
    return;
  }
  requestHelp(s, p.id, 'AI助手转问', text.slice(0, 40));
  push(c, 'ai', `这个问题需要医生或工作人员判断，我不能替代医生给建议。已转给${p.team.student}，会在${p.team.workHours}内回复。如出现新的不适，请点首页「我有不舒服」。`);
}

function getChatView(s, pid) {
  const p = s.patients.find(x => x.id === pid);
  if (!p) return null;
  const c = chatOf(s, pid);
  const sc = c.script && SCRIPTS[c.script];
  const st = sc && sc.steps[c.step];
  const lastAi = [...c.msgs].reverse().find(m => m.from === 'ai');
  const showOpts = !!(sc && !c.paused && st && st.opts && lastAi && lastAi.text === st.q);
  const totalSteps = sc ? sc.steps.filter(x => !x.when || x.when(c.answers)).length : 0;
  return {
    script: c.script,
    scriptTitle: sc ? sc.title : '',
    progressText: sc ? `${Math.min(c.history.length, totalSteps)}/${totalSteps}` : '',
    canUndo: c.history.length > 0,
    paused: c.paused,
    emergency: c.emergency,
    isSummary: !!(sc && c.step >= sc.steps.length),
    inputHint: sc && !c.paused && st && st.type === 'text' ? '请在下方输入回答，或点语音按钮' : '',
    placeholder: sc && st && st.type === 'text' ? '输入您的回答…' : '输入问题或描述不适…',
    options: showOpts ? st.opts : [],
    medStates: MED_STATES,
    msgs: c.msgs.map((m, idx) => {
      const live = idx === c.msgs.length - 1 || (m.card && m.card.type === 'photo' && !m.card.done);
      let alertActions = [];
      if (m.card && m.card.type === 'emergency') {
        const al = s.alerts.find(a => a.id === m.card.aid);
        alertActions = al ? al.patientActions.map(x => x.text) : [];
      }
      return { ...m, live, alertActions };
    }),
  };
}

function handleChatAction(s, pid, payload) {
  const p = s.patients.find(x => x.id === pid);
  const c = chatOf(s, pid);
  const { act } = payload;
  if (act === 'start') {
    startScript(s, pid, payload.key || (p.status === '待确认' ? 'baseline' : 'weekly'), payload.taskId || null);
  } else if (act === 'opt') {
    if (c.script && !c.paused) answer(s, c, p, payload.value);
  } else if (act === 'meds') {
    const meds = payload.meds || [];
    answer(s, c, p, meds, meds.map(m => `${m.name}：${m.st}`).join('；') || '暂无用药');
  } else if (act === 'send') {
    const text = String(payload.text || '').trim();
    if (!text) return getChatView(s, pid);
    const sc = c.script && SCRIPTS[c.script];
    const st = sc && sc.steps[c.step];
    if (sc && !c.paused && st && st.type !== 'meds') {
      answer(s, c, p, text);
    } else if (sc && !c.paused && st && st.type === 'meds') {
      push(c, 'me', text);
      const t = triageText(text);
      if (t) emergency(s, c, p, `${t.reason}（每周对话，回答者：${answererLabel(s, p.id)}）`);
      else push(c, 'ai', '收到。请在上方卡片中逐个确认每种药的情况，我会一起记录。');
    } else {
      freeText(s, c, p, text);
    }
  } else if (act === 'pause') {
    c.paused = true;
    push(c, 'sys', '已暂停，可随时回来继续');
  } else if (act === 'resume') {
    if (c.script) {
      c.paused = false;
      if (c.emergency) {
        c.emergency = null;
        push(c, 'ai', '好的，请务必按指引尽快就医。我们继续剩余的问题，不方便可以随时暂停。');
      }
      ask(s, c, p);
    }
  } else if (act === 'undo') {
    const h = c.history.pop();
    if (h && c.script) {
      const hadAlert = c.msgs.slice(h.len).some(m => m.card && m.card.type === 'emergency') || c.msgs.slice(h.len).some(m => /已通知/.test(m.text));
      c.msgs.length = h.len;
      const removed = SCRIPTS[c.script].steps.slice(h.step).map(st => st.k);
      removed.forEach(k => { delete c.answers[k]; });
      c.deferred = c.deferred.filter(d => !removed.includes(d.k));
      c.step = h.step;
      c.paused = false;
      c.emergency = null;
      push(c, 'sys', hadAlert ? '已更正上一题；已发出的提醒不会撤回，团队核对时会看到更正' : '已更正上一题，请重新回答');
      ask(s, c, p);
    }
  } else if (act === 'submit') {
    if (c.script) finish(s, c, p);
  } else if (act === 'photo') {
    const raw = PHOTO_SAMPLES[c.msgs.length % PHOTO_SAMPLES.length];
    push(c, 'me', '[拍摄了一张药盒照片]');
    push(c, 'ai', '我从照片中识别到以下信息，请核对：', { type: 'photo', raw, med: parseMed(raw), done: false });
  } else if (act === 'photoOk') {
    const m = c.msgs.find(x => x.id === payload.msgId);
    const f = payload.med || {};
    if (m && m.card) m.card.done = true;
    s.aiMeds[p.id] = s.aiMeds[p.id] || [];
    s.aiMeds[p.id].push({ id: uid('m'), name: f.name, spec: f.spec || '', dose: f.dose || '', freq: f.freq || '', start: TODAY, source: `AI拍照识别 ${md(TODAY)}（患者已核对）`, verify: '待核实', note: '' });
    addTimeline(s, p.id, '用药', `拍照识别并确认药物：${f.name} ${f.spec || ''} ${f.dose || ''} ${f.freq || ''}，待团队核对`);
  } else if (act === 'photoCancel') {
    c.msgs = c.msgs.filter(x => x.id !== payload.msgId);
    push(c, 'ai', '已放弃这次识别。可以重新拍摄，或直接用文字告诉我药名和吃法。');
  } else if (act === 'danger') {
    if (!c.script) startScript(s, p.id, p.status === '待确认' ? 'baseline' : 'weekly');
    const text = '今天早上突然说话不清，右手拿不住筷子，现在好一些了';
    const sc = SCRIPTS[c.script];
    const st = sc && sc.steps[c.step];
    if (st && st.type === 'text') answer(s, c, p, text);
    else {
      push(c, 'me', text);
      emergency(s, c, p, `${triageText(text).reason}（${sc ? sc.title : 'AI对话'}中主动描述）`);
    }
  } else if (act === 'voiceSample') {
    const sc = c.script && SCRIPTS[c.script];
    const st = sc && sc.steps[c.step];
    const sample = (st && (VOICE_SAMPLES[st.k] || (st.type === 'text' ? '阿司匹林、阿托伐他汀每天吃，这周漏了一次' : null))) || '我的血压目标是多少';
    return { ...getChatView(s, pid), voiceText: sample };
  }
  return getChatView(s, pid);
}

module.exports = {
  SCRIPTS,
  MED_STATES,
  startScript,
  getChatView,
  handleChatAction,
};
