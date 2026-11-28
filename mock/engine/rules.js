const { avg, round } = require('./utils');

const LEVELS = ['立即就医', '当日评估', '常规医学复核', '资料核查'];

const GUIDES = {
  '立即就医': '请立即拨打120，或由家人尽快送往最近的、能救治卒中的医院急诊。即使症状已经缓解，也要立即就医。不要自行开车，不要在家等待观察，请记下症状开始的时间。',
  '当日评估': '请在今天内联系负责团队；如联系不上，请使用备用联系方式或前往门诊、急诊就诊。按提示复测并把结果提交上来。',
  '常规医学复核': '已经记录，团队会核对资料并给出处理意见。请按计划继续测量和服药，有新的不适随时反馈。',
  '资料核查': '这条资料需要再核对一下，请检查单位、日期或照片是否清楚；也可以请工作人员协助。',
};

const PA_OPTIONS = {
  '立即就医': ['已拨打120', '家人已送医', '正在就医', '暂时无法就医'],
  '当日评估': ['已联系团队', '已复测', '已就诊', '无法联系团队'],
  '常规医学复核': ['已查看', '有疑问需要联系'],
  '资料核查': ['已重新核对', '需要工作人员协助'],
};

const SYMPTOM_GROUPS = [
  { level: '立即就医', title: '卒中警示症状（新出现或加重）', items: ['口角歪斜', '一侧肢体无力或麻木', '说话不清或听不懂话', '视物模糊或看不见', '走路不稳或平衡差'] },
  { level: '立即就医', title: '其他严重情况', items: ['突发剧烈头痛', '意识不清或抽搐', '胸痛或明显呼吸困难', '晕倒', '严重或止不住的出血', '严重过敏（喉咙发紧、嘴唇肿）', '误服或多服了高风险药物', '低血糖处理后仍意识模糊'] },
  { level: '当日评估', title: '需要今天评估', items: ['站起来时头晕眼前发黑', '新出现的出血（牙龈、鼻、皮下）', '头部摔伤或撞伤', '新出现的肌肉酸痛', '抗栓药或胰岛素停了或缺药', '心慌出汗手抖（可能低血糖）'] },
  { level: '常规医学复核', title: '其他不适', items: ['少量出血已停止或瘀斑', '偶尔漏服药物', '轻微头晕乏力', '其他不舒服'] },
];

const STROKE_KEYWORDS = ['口角', '嘴歪', '无力', '麻木', '发麻', '说话不清', '言语不清', '口齿不清', '说话含糊', '含糊不清', '听不懂', '看不见', '视物模糊', '重影', '走路不稳', '站不稳', '剧烈头痛', '抽搐', '昏迷', '意识不清', '胸痛', '呼吸困难', '晕倒', '喝水漏水', '饮水呛咳'];

function triageSymptoms(list = []) {
  for (const lv of LEVELS) {
    const hits = list.filter(x => SYMPTOM_GROUPS.some(g => g.level === lv && g.items.includes(x)));
    if (hits.length) return { level: lv, reason: hits.join('、'), hits };
  }
  return null;
}

function triageText(text = '') {
  const hits = STROKE_KEYWORDS.filter(k => String(text).includes(k));
  return hits.length ? { level: '立即就医', reason: `对话中提到：${hits.join('、')}`, hits } : null;
}

const UNSTABLE_SYM = ['胸痛或呼吸困难', '晕倒', '意识不清'];

function triageBP({ sbp, dbp, hr, symptoms = [], lower = 90, lowRecheck = false, hrRecheck = false, irregular = '' }) {
  const sym = symptoms.filter(s => s && s !== '无');
  const unstable = sym.filter(s => UNSTABLE_SYM.includes(s));
  const hrBad = Number.isFinite(hr) && (hr < 50 || hr > 120);
  if ((sbp >= 180 || dbp >= 120) && sym.length) return { level: '立即就医', reason: `血压 ${sbp}/${dbp} mmHg，伴${sym.join('、')}` };
  if ((hrBad || irregular) && unstable.length) return { level: '立即就医', reason: `${hrBad ? `心率 ${hr} 次/分` : '脉搏不规则'}，伴${unstable.join('、')}` };
  if (sbp >= 180 || dbp >= 120) return { level: '当日评估', reason: `血压 ${sbp}/${dbp} mmHg，无伴随症状`, tip: '请安静坐好至少1分钟后复测一次，并提交复测结果。' };
  if (sbp < lower && sym.length) return { level: '当日评估', reason: `收缩压 ${sbp} mmHg，低于个人下限 ${lower}，伴${sym.join('、')}` };
  if (sbp < 90 && lowRecheck) return { level: '当日评估', reason: `收缩压 ${sbp} mmHg，复测仍低于90` };
  if (sbp < 90) return { level: null, reason: '', tip: '收缩压低于90：请坐下或躺下休息几分钟后复测一次，并选择「复测」提交；复测仍低会通知团队。' };
  if (hrBad && hrRecheck) return { level: '当日评估', reason: `静息复测心率 ${hr} 次/分` };
  if (hrBad) return { level: null, reason: '', tip: `心率 ${hr} 次/分：请静坐5分钟后复测，并选择「复测」提交；复测仍异常会通知团队。` };
  if (irregular === '新发反复') return { level: '当日评估', reason: '新发且反复出现的脉搏不规则' };
  return null;
}

function toMmol(v, unit) {
  return unit === 'mg/dL' ? v / 18 : v;
}

const GLU_SEVERE_SYM = ['意识模糊', '不能吞咽或无法自行处理'];
const DKA_SYM = ['恶心呕吐', '呼吸深快', '明显乏力嗜睡'];

function triageGlucose({ value, unit, symptoms = [], hi = false, recheck = false, prevHigh = false, prevLowTreated = false, ketone = '', lows7 = 0 }) {
  const sym = symptoms.filter(s => s && s !== '无');
  const severe = sym.filter(s => GLU_SEVERE_SYM.includes(s));
  const dka = sym.filter(s => DKA_SYM.includes(s));
  const ketoBad = /血酮≥3\.0|尿酮≥2\+/.test(ketone);
  if (hi) return { level: '立即就医', reason: `血糖仪显示 HI（超出测量上限）${sym.length ? `，伴${sym.join('、')}` : ''}` };
  if (ketoBad) return { level: '立即就医', reason: `酮体阳性（${ketone}）${dka.length ? `，伴${dka.join('、')}` : ''}` };
  if (!Number.isFinite(value)) return null;
  if (unit === 'mmol/L' && value > 50) return { level: '资料核查', reason: `血糖 ${value} mmol/L 超出可能范围，疑似单位应为 mg/dL` };
  const g = round(toMmol(value, unit), 1);
  if (g >= 33.3) return { level: '立即就医', reason: `血糖 ${g} mmol/L，≥33.3` };
  if (g >= 16.7 && dka.length) return { level: '立即就医', reason: `血糖 ${g} mmol/L，伴${dka.join('、')}（疑似高血糖危象）` };
  if (g >= 16.7 && (recheck || prevHigh) && sym.length) return { level: '立即就医', reason: `血糖复测持续 ≥16.7（${g} mmol/L），伴${sym.join('、')}` };
  if (g < 3.9 && severe.length) return { level: '立即就医', reason: `血糖 ${g} mmol/L，伴${severe.length ? severe.join('、') : ''}` };
  if (g < 3.9 && recheck && prevLowTreated) return { level: '立即就医', reason: `低血糖经15克糖处理后复测仍为 ${g} mmol/L，未纠正` };
  if (g < 3.0) return { level: '当日评估', reason: `血糖 ${g} mmol/L，低于3.0`, tip: '请立即吃15克糖（约3到4块方糖或半杯果汁），15分钟后复测并选择「处理后复测」提交。' };
  if (g < 3.9) return { level: '当日评估', reason: `血糖 ${g} mmol/L，3.0-3.9${lows7 >= 1 ? `；近7天第${lows7 + 1}次低血糖（反复低血糖）` : ''}`, tip: '请立即吃15克糖（约3到4块方糖或半杯果汁），15分钟后复测并选择「处理后复测」提交。' };
  if (g >= 16.7 && (recheck || prevHigh)) return { level: '当日评估', reason: `血糖复测持续 ≥16.7（${g} mmol/L），暂无不适` };
  if (g >= 16.7) return { level: '当日评估', reason: `血糖 ${g} mmol/L，≥16.7`, tip: '请多喝水后复测并选择「复测」提交；如持续≥16.7或出现恶心呕吐、呼吸深快，请立即就医。' };
  if (ketone && ketone !== '未测' && ketone !== '阴性') return { level: '当日评估', reason: `酮体 ${ketone}` };
  return null;
}

function parseRef(ref = '') {
  const t = String(ref).replace(/\s/g, '');
  let m = t.match(/^([\d.]+)[-~]([\d.]+)$/);
  if (m) return { lo: Number(m[1]), hi: Number(m[2]) };
  m = t.match(/^[<≤]([\d.]+)$/);
  if (m) return { lo: null, hi: Number(m[1]) };
  m = t.match(/^[>≥]([\d.]+)$/);
  if (m) return { lo: Number(m[1]), hi: null };
  return null;
}

function labStatus(value, target) {
  if (!Number.isFinite(value)) return '待补齐';
  if (!Number.isFinite(target)) return '暂不可评价';
  return value < target ? '达标' : '未达标';
}

function triageLabs(items = [], { ldlTarget = null, ldlDrop = null, ldlUntreated = null, hba1cTarget = null, myalgia = false } = {}) {
  const out = [];
  const find = k => items.find(i => i.item === k);
  const ulnOf = it => {
    const r = parseRef(it.ref);
    return r && r.hi ? r.hi : null;
  };
  items.filter(i => i.critical).forEach(i => out.push({ level: '立即就医', reason: `检验机构报告危急值：${i.item} ${i.value} ${i.unit || ''}` }));
  const ck = find('CK');
  if (ck && ulnOf(ck)) {
    const x = ck.value / ulnOf(ck);
    if (x > 10) out.push({ level: '立即就医', reason: `CK ${ck.value} U/L，>10×ULN（${round(x, 1)}倍）` });
    else if (x > 4) out.push({ level: '当日评估', reason: `CK ${ck.value} U/L，4-10×ULN（${round(x, 1)}倍）` });
    else if (myalgia) out.push({ level: '当日评估', reason: `新发肌痛，CK ${ck.value} U/L` });
  }
  ['ALT', 'AST'].forEach(k => {
    const it = find(k);
    if (!it || !ulnOf(it)) return;
    const x = it.value / ulnOf(it);
    const tb = find('总胆红素') || find('TBIL');
    const tbHigh = tb && ulnOf(tb) && tb.value > ulnOf(tb);
    if (x >= 3 && tbHigh) out.push({ level: '当日评估', reason: `${k} ${it.value} U/L ≥3×ULN，伴胆红素升高（${tb.value}）` });
    else if (x >= 3) out.push({ level: '常规医学复核', reason: `${k} ${it.value} U/L ≥3×ULN，胆红素${tb ? '未升高' : '未提供'}` });
  });
  const ldl = find('LDL-C');
  if (ldl && Number.isFinite(ldlTarget)) {
    const abs = labStatus(ldl.value, ldlTarget);
    const drop = Number.isFinite(ldlUntreated) && ldlUntreated > 0 ? round((1 - ldl.value / ldlUntreated) * 100, 0) : null;
    const dropOk = Number.isFinite(ldlDrop) ? (drop === null ? null : drop > ldlDrop) : true;
    if (abs === '未达标' || dropOk === false) {
      out.push({
        level: '常规医学复核',
        reason: `LDL-C ${ldl.value} mmol/L：绝对值${abs}（目标 <${ldlTarget}）${Number.isFinite(ldlDrop) ? `；较未治疗基线降幅${drop === null ? '无法计算（缺可靠基线）' : `${drop}%`}，目标 >${ldlDrop}%` : ''}`,
      });
    }
  }
  const a1c = find('HbA1c');
  if (a1c && Number.isFinite(hba1cTarget) && labStatus(a1c.value, hba1cTarget) === '未达标') {
    out.push({ level: '常规医学复核', reason: `HbA1c ${a1c.value}%，未达个人目标 <${hba1cTarget}%` });
  }
  const handled = ['CK', 'ALT', 'AST', 'LDL-C', 'HbA1c'];
  items.filter(i => !handled.includes(i.item) && !i.critical).forEach(i => {
    const r = parseRef(i.ref);
    if (!r || !Number.isFinite(i.value)) return;
    if ((r.hi !== null && i.value > r.hi) || (r.lo !== null && i.value < r.lo)) {
      out.push({ level: '常规医学复核', reason: `${i.item} ${i.value} ${i.unit || ''}，超出参考范围 ${i.ref}` });
    }
  });
  return out;
}

function blockStats(readings = []) {
  const r = readings.filter(x => x.kind !== '症状加测' && !x.teaching);
  const days = new Set(r.map(x => x.date)).size;
  const mean = (arr, k) => Math.round(avg(arr.map(x => x[k])));
  const m = r.filter(x => x.period === '早');
  const e = r.filter(x => x.period === '晚');
  return {
    days,
    count: r.length,
    valid: days >= 3 && r.length >= 12,
    total: r.length ? [mean(r, 'sbp'), mean(r, 'dbp')] : null,
    morning: m.length ? [mean(m, 'sbp'), mean(m, 'dbp')] : null,
    evening: e.length ? [mean(e, 'sbp'), mean(e, 'dbp')] : null,
  };
}

const ASCVD_SEVERE = ['近1年内急性冠脉综合征', '既往心肌梗死', '缺血性卒中（本次或既往）', '症状性外周血管病'];
const ASCVD_HIGH = ['LDL-C≤1.8时仍再发ASCVD事件', '早发冠心病', '家族性高胆固醇血症或未治疗LDL-C≥4.9', '既往PCI或CABG', '糖尿病', '高血压', 'CKD 3-4期', '吸烟'];
function ascvdTier(sev, high) {
  if (sev >= 2 || (sev === 1 && high >= 2)) return '超高危';
  if (sev >= 1) return '极高危';
  return '按个体评估';
}
const LDL_TARGET = { '超高危': 1.4, '极高危': 1.8 };

const BP_TEMPLATES = [
  { k: '稳定期缺血性卒中/TIA', label: '<130/80', s: 130, d: 80 },
  { k: '症状性颅内动脉狭窄', label: '<140/90', s: 140, d: 90 },
  { k: '脑出血后', label: '≤130/80', s: 130, d: 80 },
  { k: '个体化范围', label: '个体化', s: null, d: null },
];
const HOME_TEMPLATES = [
  { label: '<135/85', s: 135, d: 85 },
  { label: '<130/80', s: 130, d: 80 },
];
const HBA1C_TEMPLATES = [
  { k: '一般成人糖尿病', v: 7.0, label: '<7.0%' },
  { k: '可安全实现的更严格目标', v: 6.5, label: '<6.5%' },
  { k: '老年健康较好', v: 7.5, label: '<7.5%（7.0%-7.5%内选定）' },
  { k: '老年复杂或中等健康', v: 8.0, label: '<8.0%' },
  { k: '健康很差', v: null, label: '记录个人血糖安全范围' },
  { k: '不适用', v: null, label: '不适用' },
];

const BASELINE_GROUPS = [
  '人口学信息', '本次事件与发生时间', '既往卒中及TIA', '病因分型（TOAST）', '血管病变', '心源性相关情况', '相关治疗及手术',
  '严重ASCVD事件与高危因素', '主要危险因素与其他合并症', '影响目标的特殊情况', '规范诊室血压与心率', '身高体重BMI',
  '血脂（含可靠未治疗LDL-C）', '糖代谢', '肾功能', '既有家庭血压', '实际用药与近7天执行', '过敏不耐受及既往出血',
  '吸烟饮酒活动饮食', '回答者与照护关系', '设备与测量条件', '使用与就诊条件', '标准mRS与功能分类', '既有NIHSS（条件项）',
];
const VERIFY_OPTIONS = ['已核实', '待核实', '有冲突', '不知道', '未检查', '报告未取得', '患者否认', '拒绝回答'];

module.exports = {
  LEVELS,
  GUIDES,
  PA_OPTIONS,
  SYMPTOM_GROUPS,
  STROKE_KEYWORDS,
  triageSymptoms,
  triageText,
  triageBP,
  toMmol,
  triageGlucose,
  parseRef,
  triageLabs,
  labStatus,
  blockStats,
  ASCVD_SEVERE,
  ASCVD_HIGH,
  ascvdTier,
  LDL_TARGET,
  BP_TEMPLATES,
  HOME_TEMPLATES,
  HBA1C_TEMPLATES,
  BASELINE_GROUPS,
  VERIFY_OPTIONS,
};
