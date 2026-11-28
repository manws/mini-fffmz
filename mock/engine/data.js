const { TODAY, addDays, uid } = require('./utils');
const { genSchedule, recheckTask } = require('./schedule');
const { BASELINE_GROUPS } = require('./rules');

const HOURS = { workHours: '工作日 08:00-17:30', backupPath: '非工作时段请拨打神经内科病房 010-8319-8000，或直接前往急诊' };
const TZ = { student: '李同学', doctor: '张医生', backup: '周医生' };
const TW = { student: '王同学', doctor: '周医生', backup: '张医生' };

const USERS = [
  { user: '王丽', phone: '13800138001', role: '照护者', desc: '王建国的女儿、刘秀英的儿媳（同时照护两位患者）' },
  { user: '王建国', phone: '13800138002', role: '本人', desc: '患者本人，D26，超高危' },
  { user: '周海涛', phone: '13800138003', role: '本人', desc: '患者本人（周医生团队），今晨血压184/112' },
  { user: '孙磊', phone: '13800138004', role: '照护者', desc: '孙美华的儿子，已进入D90评价窗口' },
  { user: '吴敏', phone: '13800138005', role: '照护者', desc: '吴桂兰的女儿，阿司匹林缺药' },
  { user: '钱立新', phone: '13800138006', role: '本人', desc: '已扫码建档，等待医生确认入组' },
  { user: '陈静', phone: '13800138007', role: '新用户', desc: '首次进入小程序，演示扫码建档' },
];

const STAFF = [
  { name: '张医生', phone: '13900139001', role: '临床医生', desc: '神经内科防复发门诊（负责 p1/p2/p3/p4/p7/p8/p9/p10）' },
  { name: '周医生', phone: '13900139002', role: '临床医生', desc: '神经内科防复发门诊（负责 p5/p6/p11/p12）' },
  { name: '李同学', phone: '13900139003', role: '负责学生', desc: '张医生团队随访学生' },
  { name: '王同学', phone: '13900139004', role: '负责学生', desc: '周医生团队随访学生' },
  { name: '刘主任', phone: '13900139005', role: '主PI', desc: '主PI（全院可见 + 导出与身份权限管控）' },
];

function T(o) {
  return {
    office: '<130/80', officeS: 130, officeD: 80, bpTier: '稳定期缺血性卒中/TIA',
    home: '<130/80', homeS: 130, homeD: 80, lowerS: 90,
    ldlTier: '极高危', ldl: 1.8, ldlDrop: 50,
    hba1cKey: '不适用', hba1c: null, note: '',
    ...o,
  };
}

function P(o) {
  const baseline = {};
  BASELINE_GROUPS.forEach(g => { baseline[g] = o.d0 ? '已核实' : '待核实'; });
  return {
    phone: '138****0000', edu: '初中', consent: '同意', caregivers: [], status: '管理中', evalDone: false, contact: '可联系', life: '存活',
    onsetPrecision: '日', comorb: [], special: '无', smoke0: '不吸烟', confirmedBy: '张医生', confirmedAt: o.d0, scanAt: o.d0,
    func: { selfcare: '完全自理', walk: '独立行走', bed: '无需卧床' }, answerer: '本人', eval: {}, base: {}, baseline,
    notify: { enabled: true, receivers: ['患者本人'], freq: '每日汇总', dnd: '22:00-07:00' }, requests: [],
    ...o,
    team: { ...(o.team || TZ), ...HOURS },
  };
}

function patients() {
  return [
    P({ id: 'p1', code: 'XW-2026-0012', name: '王建国', gender: '男', birth: '1958-03-12', phone: '138****2211', edu: '高中', d0: '2026-11-02', onset: '2026-10-18', event: '缺血性卒中', diagnosis: '缺血性卒中（左侧MCA供血区）', toast: '大动脉粥样硬化', vessel: '左侧大脑中动脉M1段狭窄约60%（CTA，2026-10-20）', comorb: ['高血压', '2型糖尿病', '血脂异常'], caregivers: [{ id: 'c1', name: '王丽', relation: '女儿', status: '有效', perms: ['查看', '代填', '提醒'] }], special: '体位变化后偶有头晕；家庭收缩压安全下限110', mrs0: 2, func: { selfcare: '基本自理，洗澡需协助', walk: '独立行走', bed: '无需卧床' }, smoke0: '既往吸烟（已戒3年）', answerer: '本人与女儿', targets: T({ lowerS: 110, ldlTier: '超高危', ldl: 1.4, hba1cKey: '一般成人糖尿病', hba1c: 7.0, note: '起身时动作放慢；收缩压低于110或头晕时复测并反馈' }), base: { sbp0: 152, dbp0: 91, ldl0: 3.4, ldlUntreated: 3.4, hba1c0: 7.6, weight0: 72.5, height: 170 }, notify: { enabled: true, receivers: ['患者本人', '王丽（女儿）'], freq: '每日汇总', dnd: '22:00-07:00' } }),
    P({ id: 'p2', code: 'XW-2026-0015', name: '刘秀英', gender: '女', birth: '1950-07-02', phone: '139****6730', edu: '小学', d0: '2026-11-05', onset: '2026-10-30', event: 'TIA', diagnosis: 'TIA（右侧颈内动脉系统）', toast: 'TIA，病因评估中', vessel: '右侧颈内动脉起始部斑块，狭窄约50%（颈动脉超声，2026-11-01）', comorb: ['高血压'], caregivers: [{ id: 'c2', name: '王丽', relation: '儿媳', status: '有效', perms: ['查看', '代填', '提醒'] }, { id: 'c3', name: '张强', relation: '儿子', status: '待确认', perms: ['查看'] }], special: '听力下降，需大字体与语音播报', mrs0: 1, answerer: '照护者（儿媳）', targets: T({ home: '<135/85', homeS: 135, homeD: 85 }), base: { sbp0: 146, dbp0: 86, ldl0: 2.9, ldlUntreated: 2.9, hba1c0: 5.8, weight0: 58, height: 156 } }),
    P({ id: 'p3', code: 'XW-2026-0003', name: '赵志强', gender: '男', birth: '1962-05-21', d0: '2026-08-10', onset: '2026-08-01', event: '缺血性卒中', diagnosis: '缺血性卒中（左侧基底节腔隙性梗死）', toast: '小动脉闭塞', vessel: '未见责任大血管狭窄', comorb: ['高血压', '血脂异常'], mrs0: 2, evalDone: true, targets: T({}), base: { sbp0: 148, dbp0: 88, ldl0: 3.1, ldlUntreated: 3.6, hba1c0: 5.6, weight0: 78, height: 175, homeS0: 142, homeD0: 86 }, eval: { sbp90: 128, dbp90: 78, ldl90: 1.6, hba1c90: null, mrs90: 1, weight90: 76.5, adherence: '无偏离', smoke90: null, homeS90: 126, homeD90: 77, selfcare90: '独立', walk90: '独立', bed90: '独立' } }),
    P({ id: 'p4', code: 'XW-2026-0007', name: '孙美华', gender: '女', birth: '1955-01-09', d0: '2026-08-20', onset: '2026-08-12', event: '缺血性卒中', diagnosis: '缺血性卒中（右侧MCA供血区，房颤相关）', toast: '心源性栓塞', vessel: '未见明显狭窄', comorb: ['房颤', '高血压', '2型糖尿病'], mrs0: 3, func: { selfcare: '部分依赖', walk: '需他人搀扶', bed: '无需卧床' }, caregivers: [{ id: 'c4', name: '孙磊', relation: '儿子', status: '有效', perms: ['查看', '代填', '提醒'] }], answerer: '照护者（儿子）', targets: T({ ldlTier: '超高危', ldl: 1.4, hba1cKey: '老年健康较好', hba1c: 7.5 }), base: { sbp0: 150, dbp0: 84, ldl0: 2.7, ldlUntreated: 3.0, hba1c0: 7.9, weight0: 64, height: 158 } }),
    P({ id: 'p5', code: 'XW-2026-0009', name: '周海涛', gender: '男', birth: '1968-11-30', phone: '137****4410', d0: '2026-09-20', onset: '2026-09-12', event: '缺血性卒中', diagnosis: '缺血性卒中（症状性颅内动脉狭窄）', toast: '大动脉粥样硬化', vessel: '基底动脉狭窄约70%（DSA，2026-09-15）', comorb: ['高血压', '血脂异常'], mrs0: 1, smoke0: '吸烟', team: TW, confirmedBy: '周医生', targets: T({ office: '<140/90', officeS: 140, officeD: 90, bpTier: '症状性颅内动脉狭窄', home: '<135/85', homeS: 135, homeD: 85, ldlTier: '超高危', ldl: 1.4, note: '避免血压过低，收缩压<110伴头晕及时反馈' }), base: { sbp0: 158, dbp0: 96, ldl0: 3.6, ldlUntreated: 3.6, hba1c0: 5.9, weight0: 82, height: 176 } }),
    P({ id: 'p6', code: 'XW-2026-0010', name: '吴桂兰', gender: '女', birth: '1948-04-16', d0: '2026-10-01', onset: '2026-09-25', event: 'TIA', diagnosis: 'TIA（椎基底动脉系统）', toast: 'TIA，病因评估中', vessel: '左侧椎动脉V4段轻度狭窄', comorb: ['高血压', '慢性肾病3期'], mrs0: 2, team: TW, confirmedBy: '周医生', caregivers: [{ id: 'c5', name: '吴敏', relation: '女儿', status: '有效', perms: ['查看', '代填', '提醒'] }], answerer: '照护者（女儿）', targets: T({ home: '<135/85', homeS: 135, homeD: 85 }), base: { sbp0: 144, dbp0: 82, ldl0: 2.5, ldlUntreated: 2.8, hba1c0: 5.7, weight0: 55, height: 152 } }),
    P({ id: 'p7', code: 'XW-2026-0002', name: '郑国庆', gender: '男', birth: '1960-09-03', d0: '2026-08-01', onset: '2026-07-24', event: '缺血性卒中', diagnosis: '缺血性卒中（右侧放射冠）', toast: '大动脉粥样硬化', comorb: ['高血压', '2型糖尿病', '冠心病'], mrs0: 3, smoke0: '吸烟', evalDone: true, targets: T({ ldlTier: '超高危', ldl: 1.4, hba1cKey: '一般成人糖尿病', hba1c: 7.0 }), base: { sbp0: 156, dbp0: 92, ldl0: 2.9, ldlUntreated: 3.2, hba1c0: 7.8, weight0: 70, height: 168, homeS0: 148, homeD0: 90 }, eval: { sbp90: 134, dbp90: 82, ldl90: 1.3, hba1c90: 7.1, mrs90: 2, weight90: 69, adherence: '有偏离', smoke90: '未吸烟', homeS90: 132, homeD90: 81, selfcare90: '部分协助', walk90: '需辅助器具或人员', bed90: '独立' } }),
    P({ id: 'p8', code: 'XW-2026-0018', name: '钱立新', gender: '男', birth: '1966-02-14', phone: '136****9087', d0: null, scanAt: '2026-11-27', status: '待确认', consent: '待办理', onset: '2026-11', onsetPrecision: '月', event: '缺血性卒中（待确认）', diagnosis: '待医生确认', toast: '待确认', comorb: ['高血压'], mrs0: null, confirmedBy: null, targets: null, answerer: '本人' }),
    P({ id: 'p9', code: 'XW-2026-0001', name: '冯淑珍', gender: '女', birth: '1957-12-01', d0: '2026-07-20', onset: '2026-07-11', event: '缺血性卒中', diagnosis: '缺血性卒中（左侧枕叶）', toast: '原因未明', comorb: ['高血压', '2型糖尿病'], mrs0: 1, evalDone: true, targets: T({ hba1cKey: '一般成人糖尿病', hba1c: 7.0 }), base: { sbp0: 142, dbp0: 86, ldl0: 2.6, ldlUntreated: null, hba1c0: 6.9, weight0: 61, height: 160, homeS0: 136, homeD0: 83 }, eval: { sbp90: 126, dbp90: 76, ldl90: 1.7, hba1c90: 6.6, mrs90: 1, weight90: 60, adherence: '无偏离', smoke90: null, homeS90: 124, homeD90: 75, selfcare90: '独立', walk90: '独立', bed90: '独立' } }),
    P({ id: 'p10', code: 'XW-2026-0004', name: '陈志明', gender: '男', birth: '1953-06-18', d0: '2026-07-28', onset: '2026-07-20', event: '缺血性卒中', diagnosis: '缺血性卒中（大面积右侧MCA）', toast: '心源性栓塞', comorb: ['房颤', '心衰'], mrs0: 4, status: '死亡', life: '死亡', deathDate: '2026-10-06', evalDone: true, targets: T({}), base: { sbp0: 150, dbp0: 88, ldl0: 2.4, ldlUntreated: 2.6, weight0: 69, height: 171 }, eval: { mrs90: 6, missing: '死亡（D70，2026-10-08核实）' } }),
    P({ id: 'p11', code: 'XW-2026-0005', name: '褚红梅', gender: '女', birth: '1964-10-27', d0: '2026-08-05', onset: '2026-07-29', event: 'TIA', diagnosis: 'TIA（左侧颈内动脉系统）', toast: 'TIA', comorb: ['血脂异常'], mrs0: 0, team: TW, confirmedBy: '周医生', status: '已退出', exitDate: '2026-09-19', exitReason: '搬迁外地，自愿退出', contact: '已退出不再联系', targets: T({}), base: { sbp0: 138, dbp0: 84, ldl0: 3.3, ldlUntreated: 3.3, weight0: 66, height: 162 }, eval: { missing: '已退出（D45，搬迁外地）' } }),
    P({ id: 'p12', code: 'XW-2026-0008', name: '卫国平', gender: '男', birth: '1959-08-08', d0: '2026-08-12', onset: '2026-08-03', event: '缺血性卒中', diagnosis: '缺血性卒中（症状性颅内动脉狭窄）', toast: '大动脉粥样硬化', vessel: '右侧MCA狭窄约70%', comorb: ['高血压', '血脂异常'], mrs0: 2, smoke0: '吸烟', team: TW, confirmedBy: '周医生', evalDone: true, targets: T({ office: '<140/90', officeS: 140, officeD: 90, bpTier: '症状性颅内动脉狭窄', home: '<135/85', homeS: 135, homeD: 85 }), base: { sbp0: 160, dbp0: 95, ldl0: 3.8, ldlUntreated: 4.1, weight0: 80, height: 172, homeS0: 152, homeD0: 92 }, eval: { sbp90: 142, dbp90: 88, ldl90: 2.2, mrs90: 2, weight90: 79, adherence: '未知', smoke90: '吸烟', homeS90: 140, homeD90: 86, selfcare90: '独立', walk90: '独立', bed90: '独立' } }),
  ];
}

const MEDS = {
  p1v1: [
    { name: '阿司匹林肠溶片', spec: '100mg', dose: '1片', freq: '每日1次', change: '' },
    { name: '阿托伐他汀钙片', spec: '20mg', dose: '1片', freq: '每晚1次', change: '' },
    { name: '苯磺酸氨氯地平片', spec: '5mg', dose: '1片', freq: '每日1次', change: '' },
    { name: '盐酸二甲双胍片', spec: '0.5g', dose: '1片', freq: '每日2次', change: '' },
  ],
  common: [
    { name: '硫酸氢氯吡格雷片', spec: '75mg', dose: '1片', freq: '每日1次', change: '' },
    { name: '瑞舒伐他汀钙片', spec: '10mg', dose: '1片', freq: '每晚1次', change: '' },
    { name: '缬沙坦胶囊', spec: '80mg', dose: '1粒', freq: '每日1次', change: '' },
  ],
};

function plan(p, o) {
  const t = p.targets;
  return {
    id: uid('pl'), version: 1, status: '当前有效', stage: '初始评估', publishedBy: p.confirmedBy, publishedAt: p.d0, effective: p.d0, reason: '正式入组初始计划',
    targets: { ...t }, meds: MEDS.common.map(m => ({ ...m })),
    monitoring: ['家庭血压：首周及D30、D60、D90前连续7天，早晚各测2遍；稳定期每周2天'],
    rechecks: [], lifestyle: ['每日盐摄入<5克', '每日活动30分钟，量力分次完成'], caregiverHelp: '协助按时测量与服药',
    orderDate: p.d0, viewed: true, understood: '看明白了', actualStart: p.d0, difficulty: '', feedback: [{ time: `${p.d0} 16:00`, type: '看明白了' }],
    ...o,
  };
}

function plans(ps) {
  const out = {};
  ps.filter(p => p.d0 && p.targets).forEach(p => { out[p.id] = [plan(p, {})]; });
  const p1 = ps.find(p => p.id === 'p1');
  out.p1 = [
    plan(p1, {
      version: 2, stage: '方案新启用或调整', publishedAt: '2026-11-10', effective: '2026-11-10', orderDate: '2026-11-10', actualStart: '2026-11-12',
      reason: 'LDL-C 3.4 mmol/L，超高危目标<1.4且较基线降幅>50%，在阿托伐他汀基础上加用依折麦布',
      meds: [...MEDS.p1v1.slice(0, 2).map(m => ({ ...m })), { name: '依折麦布片', spec: '10mg', dose: '1片', freq: '每日1次', change: '新增' }, ...MEDS.p1v1.slice(2).map(m => ({ ...m }))],
      monitoring: ['家庭血压：首周及D30、D60、D90前连续7天，早晚各测2遍；稳定期每周2天', '血糖：每周3天空腹指尖血糖'],
      rechecks: [{ item: '血脂四项+肝酶+CK', date: '2026-12-17', basis: '依折麦布实际开始（11-12）后约5周（4-6周）' }, { item: 'HbA1c', date: '2027-01-28', basis: '未达标，约3个月复查' }],
      lifestyle: ['维持戒烟', '每日步行30分钟，可分次完成', '每日盐<5克，少吃咸菜腌制品'],
      caregiverHelp: '王丽每周检查一次药盒；协助洗澡；陪同复查',
      feedback: [{ time: '2026-11-10 16:20', type: '看明白了' }, { time: '2026-11-12 09:00', type: '已开始', date: '2026-11-12' }],
    }),
    { ...plan(p1, { meds: MEDS.p1v1.map(m => ({ ...m })), rechecks: [{ item: '血脂四项', date: '2026-12-02', basis: '入组后约4周评估他汀疗效' }], caregiverHelp: '王丽协助每周检查药盒' }), status: '历史' },
  ];
  return out;
}

function bp(pid, d0, from, to, base, answerer) {
  const out = [];
  for (let d = from; d <= to; d += 1) {
    const date = addDays(d0, d);
    if (date > TODAY) break;
    ['早', '晚'].forEach((per, pi) => {
      if (date === TODAY && per === '晚') return;
      for (let s = 1; s <= 2; s += 1) {
        const drift = -(d - from) * 0.7;
        const sbp = Math.round(base[0] + drift + (pi ? -3 : 2) + (s === 2 ? -2 : 0) + ((d * 7 + s * 3) % 5));
        const dbp = Math.round(base[1] + drift / 2 + (pi ? -2 : 1) + ((d * 3 + s) % 3));
        out.push({ id: uid('bp'), pid, date, time: per === '早' ? `07:1${s}` : `20:3${s}`, period: per, seq: s, sbp, dbp, hr: 68 + ((d + s) % 9), symptom: '无', kind: '常规', source: '小程序提交', answerer, verify: '已核实', uploadAt: date });
      }
    });
  }
  return out;
}

function lab(pid, item, value, unit, sampleDate, ref, verify = '已核实', uploadDate) {
  return { id: uid('lb'), pid, item, value, unit, ref, sampleDate, uploadDate: uploadDate || sampleDate, verify, source: '患者上传报告', original: null };
}

function tasksFor(ps, planMap) {
  const all = [];
  ps.filter(p => p.d0).forEach(p => {
    const ts = genSchedule(p);
    (planMap[p.id] || []).filter(v => v.status === '当前有效').forEach(v => v.rechecks.forEach(r => ts.push(recheckTask(p, r, v.version))));
    ts.forEach(t => {
      const stopDate = p.deathDate || p.exitDate;
      if (stopDate && t.planDate > stopDate) {
        t.status = '已终止';
        t.reason = p.deathDate ? '患者死亡' : '患者退出';
        return;
      }
      if (t.we < TODAY) {
        t.status = '已完成';
        t.actual = t.planDate;
        t.method = t.type === '测量' ? '小程序提交' : 'AI对话';
      }
    });
    all.push(...ts);
  });
  const p5w = all.find(t => t.pid === 'p5' && t.node === '第9周');
  if (p5w) { p5w.status = '暂时无法完成'; p5w.reason = '不会操作：语音输入不会用'; p5w.actual = null; }
  const p4d60 = all.find(t => t.pid === 'p4' && t.node === 'D60');
  if (p4d60) { p4d60.method = '电话补访'; }
  all.push({ id: uid('t'), pid: 'p1', type: '医生补问', node: '补问', title: '张医生补问：最近站起来时头晕几次？头晕时有没有测血压？', planDate: TODAY, ws: TODAY, we: addDays(TODAY, 2), deadline: addDays(TODAY, 2), owner: '李同学', status: '待完成', links: [] });
  return all;
}

function alerts() {
  return [
    { id: 'a1', pid: 'p5', level: '当日评估', trigger: '家庭血压 184/112 mmHg（07:12 第1遍），无伴随症状；已提示静坐复测，复测 176/108', source: '测量提交', occurredAt: '2026-11-28 07:15', owner: '周医生', deadline: '2026-11-28 17:30', status: '已读', notified: ['周医生（优先队列）', '王同学'], guideShown: '当日评估指引 + 复测提示', patientActions: [], falseTrigger: null, event: false, steps: [{ time: '2026-11-28 07:15', who: '系统', text: '按异常规则分流为「当日评估」，已向患者显示行动指引与复测提示' }, { time: '2026-11-28 07:52', who: '王同学', text: '已读，准备电话联系患者核实用药' }] },
    { id: 'a2', pid: 'p2', level: '常规医学复核', trigger: '首周家庭血压监测块：7天28次，总体均值 141/85 mmHg，高于个人家庭目标 <135/85', source: '监测块计算', occurredAt: '2026-11-13 09:00', owner: '张医生', deadline: '2026-11-16', status: '等待结果', notified: ['李同学', '张医生'], guideShown: '常规复核说明', patientActions: [{ time: '2026-11-14 10:20', text: '已查看团队意见' }], falseTrigger: null, event: false, steps: [{ time: '2026-11-13 09:00', who: '系统', text: '监测块均值未达个人目标，生成常规医学待办' }, { time: '2026-11-13 15:10', who: '李同学', text: '补问：近7天按时服药，无不适，测量方法正确' }, { time: '2026-11-14 09:30', who: '张医生', text: '意见：暂维持方案，D23-D29监测块复评；如仍未达标调整降压药' }, { time: '2026-11-14 10:20', who: '李同学', text: '追踪：照护者已查看意见，等待D30前监测块结果' }] },
    { id: 'a3', pid: 'p1', level: '资料核查', trigger: '血糖读数 126，单位填写 mmol/L，超出可能范围，疑似应为 mg/dL', source: '测量提交', occurredAt: '2026-11-26 07:40', owner: '李同学', deadline: '2026-11-28', status: '已发送', notified: ['李同学'], guideShown: '资料核对提示', patientActions: [], falseTrigger: null, event: false, steps: [{ time: '2026-11-26 07:40', who: '系统', text: '单位与数值冲突，生成资料核查任务' }] },
    { id: 'a4', pid: 'p6', level: '当日评估', trigger: '照护者在每周对话中报告：阿司匹林缺药2天（11-26起），社区医院暂无药', source: 'AI对话', occurredAt: '2026-11-28 08:30', owner: '周医生', deadline: '2026-11-28 17:30', status: '已发送', notified: ['周医生（优先队列）', '王同学'], guideShown: '当日联系与就诊路径', patientActions: [], falseTrigger: null, event: false, steps: [{ time: '2026-11-28 08:30', who: '系统', text: '关键药物缺药，分流为「当日评估」' }] },
    { id: 'a5', pid: 'p4', level: '立即就医', trigger: '照护者报告：晨起突发说话不清约30分钟，已缓解', source: '不适反馈', occurredAt: '2026-11-02 08:20', owner: '张医生', deadline: '立即', status: '处理完成', notified: ['张医生', '李同学', '孙磊（照护者）'], guideShown: '急救指引 + 120拨号', patientActions: [{ time: '2026-11-02 08:24', text: '已拨打120' }, { time: '2026-11-02 09:40', text: '已就诊：宣武医院急诊' }], falseTrigger: null, event: true, eventResult: '医生确认：TIA（急诊MRI未见新发梗死），发生日期2026-11-02', steps: [{ time: '2026-11-02 08:20', who: '系统', text: '卒中警示症状（已缓解）仍触发立即就医，已显示急救指引，已通知医生、学生、照护者' }, { time: '2026-11-02 08:35', who: '李同学', text: '电话核实：已拨打120，正送往宣武医院急诊' }, { time: '2026-11-02 14:00', who: '张医生', text: '意见：住院观察，出院后更新计划；进入结局核实' }, { time: '2026-11-05 10:00', who: '张医生', text: '完成处理：确认TIA事件，资料已归档' }] },
    { id: 'a6', pid: 'p7', level: '资料核查', trigger: 'HbA1c 录入 71%，疑似漏输小数点', source: '报告提交', occurredAt: '2026-10-29 10:00', owner: '李同学', deadline: '2026-10-31', status: '处理完成', notified: ['李同学'], guideShown: '资料核对提示', patientActions: [], falseTrigger: '患者输入漏小数点，核对原报告后更正为7.1%', event: false, steps: [{ time: '2026-10-29 10:00', who: '系统', text: '数值超出可能范围，生成资料核查' }, { time: '2026-10-29 14:00', who: '李同学', text: '核对原报告照片，更正为7.1%，记录误触发原因' }] },
  ];
}

function timeline() {
  const t = (pid, date, type, text) => ({ id: uid('tl'), pid, date, time: '09:00', type, text });
  return [
    t('p1', '2026-11-28', '补问', '张医生发起补问：体位性头晕情况'),
    t('p1', '2026-11-26', '异常', '资料核查：血糖读数单位冲突'),
    t('p1', '2026-11-25', '随访', '第3周短对话完成（AI对话，回答者：王丽）'),
    t('p1', '2026-11-24', '用药', '患者上传外院处方：社区医院加用缬沙坦，待医生核对'),
    t('p1', '2026-11-12', '用药', '依折麦布实际开始服用（患者反馈）'),
    t('p1', '2026-11-10', '计划', '张医生发布计划 v2：加用依折麦布'),
    t('p1', '2026-11-07', '随访', '首周核对完成：会使用，药物均可获得'),
    t('p1', '2026-11-02', '入组', '正式入组（D0），生成初始计划与随访任务'),
    t('p1', '2026-10-30', '建档', '门诊扫码建档，知情同意已签署'),
    t('p2', '2026-11-13', '异常', '首周监测块均值未达家庭目标，常规医学复核'),
    t('p2', '2026-11-05', '入组', '正式入组（D0）'),
    t('p4', '2026-11-02', '异常', '立即就医：说话不清已缓解，急诊确认TIA'),
    t('p5', '2026-11-28', '异常', '当日评估：家庭血压184/112'),
    t('p6', '2026-11-28', '异常', '当日评估：阿司匹林缺药2天'),
  ];
}

function buildInitial() {
  const ps = patients();
  const pl = plans(ps);
  return {
    patients: ps,
    plans: pl,
    tasks: tasksFor(ps, pl),
    bp: [
      ...bp('p1', '2026-11-02', 1, 7, [146, 88], '王丽（女儿）'),
      ...bp('p1', '2026-11-02', 23, 29, [138, 84], '王建国（本人）'),
      ...bp('p2', '2026-11-05', 1, 7, [143, 86], '王丽（儿媳）'),
      ...bp('p2', '2026-11-05', 23, 29, [136, 83], '王丽（儿媳）'),
      { id: 'bpx1', pid: 'p5', date: TODAY, time: '07:12', period: '早', seq: 1, sbp: 184, dbp: 112, hr: 82, symptom: '无', kind: '常规', source: '小程序提交', answerer: '周海涛（本人）', verify: '待核实', uploadAt: TODAY },
      { id: 'bpx2', pid: 'p5', date: TODAY, time: '07:14', period: '早', seq: 2, sbp: 176, dbp: 108, hr: 80, symptom: '无', kind: '常规', source: '小程序提交', answerer: '周海涛（本人）', verify: '待核实', uploadAt: TODAY },
    ],
    officeBP: [
      { id: 'ob1', pid: 'p1', date: '2026-11-02', readings: [[154, 92], [150, 90]], hr: 76, mean: [152, 91], method: '静息5分钟，坐位，右上臂', who: '张医生' },
      { id: 'ob2', pid: 'p2', date: '2026-11-05', readings: [[148, 87], [144, 85]], hr: 72, mean: [146, 86], method: '静息5分钟，坐位，左上臂', who: '张医生' },
      { id: 'ob3', pid: 'p5', date: '2026-10-20', readings: [[150, 92], [146, 90]], hr: 78, mean: [148, 91], method: '门诊复诊实测', who: '周医生' },
    ],
    glucose: [
      { id: 'g1', pid: 'p1', date: '2026-11-20', time: '06:50', value: 7.4, unit: 'mmol/L', point: '空腹', src: '指尖', symptom: '无', verify: '已核实', answerer: '王建国（本人）' },
      { id: 'g2', pid: 'p1', date: '2026-11-24', time: '06:45', value: 6.9, unit: 'mmol/L', point: '空腹', src: '指尖', symptom: '无', verify: '已核实', answerer: '王建国（本人）' },
      { id: 'g3', pid: 'p1', date: '2026-11-26', time: '07:38', value: 126, unit: 'mmol/L', point: '空腹', src: '指尖', symptom: '无', verify: '有冲突', answerer: '王丽（女儿）' },
      { id: 'g4', pid: 'p1', date: '2026-11-27', time: '06:52', value: 7.1, unit: 'mmol/L', point: '空腹', src: '指尖', symptom: '无', verify: '已核实', answerer: '王建国（本人）' },
    ],
    weight: [
      { id: 'w1', pid: 'p1', date: '2026-11-02', value: 72.5, unit: 'kg', src: '门诊实测', verify: '已核实' },
      { id: 'w2', pid: 'p1', date: '2026-11-20', value: 71.9, unit: 'kg', src: '家庭体重秤', verify: '已核实' },
    ],
    labs: [
      lab('p1', 'LDL-C', 3.4, 'mmol/L', '2026-10-28', '<3.4'), lab('p1', 'TC', 5.3, 'mmol/L', '2026-10-28', '<5.2'), lab('p1', 'TG', 1.9, 'mmol/L', '2026-10-28', '<1.7'),
      lab('p1', 'HbA1c', 7.6, '%', '2026-10-28', '4.0-6.0'), lab('p1', 'ALT', 22, 'U/L', '2026-10-28', '9-50'), lab('p1', 'CK', 96, 'U/L', '2026-10-28', '50-310'), lab('p1', '肌酐', 78, 'μmol/L', '2026-10-28', '57-111'),
      lab('p2', 'LDL-C', 2.9, 'mmol/L', '2026-11-03', '<3.4'), lab('p4', 'LDL-C', 1.6, 'mmol/L', '2026-11-20', '<3.4', '已核实', '2026-11-22'), lab('p4', 'HbA1c', 7.4, '%', '2026-11-20', '4.0-6.0', '待核实', '2026-11-22'),
      lab('p5', 'LDL-C', 2.0, 'mmol/L', '2026-11-15', '<3.4'),
    ],
    reports: [
      { id: 'r1', pid: 'p1', title: '血脂四项+糖化+肝肾功能（入组前）', sampleDate: '2026-10-28', uploadDate: '2026-11-02', verify: '已核实', items: ['LDL-C', 'TC', 'TG', 'HbA1c', 'ALT', 'CK', '肌酐'], source: '门诊带入' },
      { id: 'r2', pid: 'p4', title: '血脂+HbA1c（D90窗口）', sampleDate: '2026-11-20', uploadDate: '2026-11-22', verify: '待核实', items: ['LDL-C', 'HbA1c'], source: '照护者上传' },
    ],
    aiMeds: {
      p1: [
        { id: 'm1', name: '阿司匹林肠溶片', spec: '100mg', dose: '1片', freq: '每日1次', start: '2026-10-20', source: 'AI对话 11-25', verify: '已核实', note: '' },
        { id: 'm2', name: '阿托伐他汀钙片', spec: '20mg', dose: '1片', freq: '每晚1次', start: '2026-10-20', source: 'AI对话 11-25', verify: '已核实', note: '' },
        { id: 'm3', name: '依折麦布片', spec: '10mg', dose: '1片', freq: '每日1次', start: '2026-11-12', source: '计划反馈 11-12', verify: '已核实', note: '' },
        { id: 'm4', name: '苯磺酸氨氯地平片', spec: '5mg', dose: '1片', freq: '每日1次', start: '2026-10-20', source: 'AI对话 11-25', verify: '待核实', note: '近7天漏服1次（11-22外出忘带）' },
        { id: 'm5', name: '盐酸二甲双胍片', spec: '0.5g', dose: '1片', freq: '每日2次', start: '2025-06', source: 'AI对话 11-25', verify: '已核实', note: '' },
        { id: 'm6', name: '缬沙坦胶囊', spec: '80mg', dose: '1粒', freq: '每日1次', start: '2026-11-24', source: '处方照片 11-24（社区医院开具）', verify: '有冲突', note: '医生方案中无此药，外院加用' },
      ],
      p6: [{ id: 'm7', name: '阿司匹林肠溶片', spec: '100mg', dose: '1片', freq: '每日1次', start: '2026-10-01', source: 'AI对话 11-28', verify: '待核实', note: '缺药2天（11-26起）' }],
    },
    followups: [
      { id: 'f1', pid: 'p1', date: '2026-11-25', node: '第3周', method: 'AI对话', answerer: '王丽（女儿）', summary: '用药无变化；氨氯地平漏服1次；无新发不适；未去外院；执行困难：无', verify: '待核实' },
      { id: 'f2', pid: 'p1', date: '2026-11-07', node: 'D3-D7', method: 'AI对话', answerer: '王建国（本人）', summary: '会使用小程序；药物均已购得；血压计可用；无不适', verify: '已核实' },
    ],
    events: [
      { id: 'e1', pid: 'p4', type: 'TIA', date: '2026-11-02', basis: '急诊病历，MRI未见新发梗死', confirmedBy: '张医生', status: '已确认' },
      { id: 'e2', pid: 'p10', type: '死亡', date: '2026-10-06', basis: '家属告知+死亡证明照片', confirmedBy: '张医生', status: '已确认' },
      { id: 'e3', pid: 'p7', type: '非计划住院', date: '2026-09-15', basis: '肺部感染住院5天，出院小结', confirmedBy: '张医生', status: '已确认' },
    ],
    alerts: alerts(),
    timeline: timeline(),
    contacts: [
      { id: 'ct1', pid: 'p1', date: '2026-11-07', who: '李同学', method: '电话', minutes: 6, result: '已联系', note: '首周使用核对' },
      { id: 'ct2', pid: 'p2', date: '2026-11-13', who: '李同学', method: '电话', minutes: 9, result: '已联系', note: '监测块未达标补问' },
      { id: 'ct3', pid: 'p4', date: '2026-11-02', who: '李同学', method: '电话', minutes: 12, result: '已联系', note: '急症追踪' },
      { id: 'ct4', pid: 'p5', date: '2026-11-24', who: '王同学', method: '电话', minutes: 15, result: '已联系', note: '教语音输入' },
      { id: 'ct5', pid: 'p11', date: '2026-09-18', who: '王同学', method: '电话', minutes: 5, result: '无法联系', note: '连续3次未接通' },
      { id: 'ct6', pid: 'p3', date: '2026-11-08', who: '李同学', method: '门诊', minutes: 20, result: '已联系', note: 'D90门诊评价' },
      { id: 'ct7', pid: 'p7', date: '2026-10-29', who: '李同学', method: '微信', minutes: 4, result: '已联系', note: 'HbA1c核对' },
    ],
    screening: [
      ['2026-07-18', '冯淑珍', true, true, '接受', ''], ['2026-07-25', '陈志明', true, true, '接受', ''], ['2026-07-30', '郑国庆', true, true, '接受', ''],
      ['2026-08-02', '褚红梅', true, true, '接受', ''], ['2026-08-08', '赵志强', true, true, '接受', ''], ['2026-08-10', '卫国平', true, true, '接受', ''],
      ['2026-08-18', '孙美华', true, true, '接受', ''], ['2026-08-20', '某患者A', true, true, '拒绝', '觉得操作麻烦'], ['2026-09-02', '某患者B', false, false, '未邀请', '无智能手机且无照护者'],
      ['2026-09-18', '周海涛', true, true, '接受', ''], ['2026-09-29', '吴桂兰', true, true, '接受', ''], ['2026-10-15', '某患者C', true, false, '未邀请', '门诊时间不足'],
      ['2026-10-30', '王建国', true, true, '接受', ''], ['2026-11-04', '刘秀英', true, true, '接受', ''], ['2026-11-27', '钱立新', true, true, '待办理', '知情同意待签署'],
    ].map(([date, name, eligible, invited, result, reason]) => ({ id: uid('sc'), date, name, eligible, invited, result, reason })),
    experience: [
      { id: 'x1', pid: 'p3', node: 'D30', who: '患者', ease: 4, help: 4, burden: 2, willing: '愿意', remind: '提醒及时', issue: '字有点小', theme: '操作' },
      { id: 'x2', pid: 'p3', node: 'D90', who: '患者', ease: 5, help: 4, burden: 2, willing: '愿意', remind: '提醒及时', issue: '无', theme: '其他' },
      { id: 'x3', pid: 'p7', node: 'D30', who: '患者', ease: 3, help: 4, burden: 3, willing: '不确定', remind: '提醒偏多', issue: '每天测血压太频繁', theme: '时间负担' },
      { id: 'x4', pid: 'p7', node: 'D30', who: '照护者', ease: 4, help: 5, burden: 2, willing: '愿意', remind: '合适', issue: '上传报告要拍好几张', theme: '上传' },
      { id: 'x5', pid: 'p9', node: 'D90', who: '患者', ease: 4, help: 5, burden: 1, willing: '愿意', remind: '合适', issue: '无', theme: '其他' },
      { id: 'x6', pid: 'p12', node: 'D90', who: '患者', ease: 2, help: 3, burden: 4, willing: '不愿意', remind: '提醒太多', issue: '看不懂血压图', theme: '理解' },
    ],
    aiIssues: [
      { id: 'ai1', pid: 'p7', field: 'HbA1c数值', type: '错误', date: '2026-10-29' },
      { id: 'ai2', pid: 'p3', field: '药物剂量', type: '错误', date: '2026-09-02' },
      { id: 'ai3', pid: 'p5', field: '外院就诊', type: '遗漏', date: '2026-10-12' },
      { id: 'ai4', pid: 'p9', field: '检验采样日期', type: '错误', date: '2026-08-10' },
    ],
    meta: { aiFieldsChecked: 412, usageWeeks: { active: 61, total: 74 }, exports: [] },
    notices: [
      { id: 'n1', pid: 'p1', time: '2026-11-28 09:05', title: '张医生向您补问', body: '最近站起来时头晕几次？头晕时有没有测血压？', read: false },
      { id: 'n2', pid: 'p1', time: '2026-11-28 07:00', title: '今日测量提醒', body: 'D30前监测块第6天：早晚各测2遍血压', read: true },
      { id: 'n3', pid: 'p1', time: '2026-11-10 16:00', title: '您的计划已更新（v2）', body: '新增：依折麦布片 10mg 每日1次', read: true },
    ],
    chats: {},
    drafts: [],
    session: { user: '王丽', role: '照护者', currentPid: 'p1', appRole: 'patient' },
    ui: {
      elder: false,
      voice: false,
      doctor: { staff: '张医生', alertLevel: '全部', alertStatus: '未完成', search: '', statusFilter: '全部', taskTab: '我的', followFilter: '全部', evalStaff: '全部', evalStatus: '全部', evalLayer: '不分层', evalCal: '入组固定目标', rem: '' },
    },
    perms: { export: { 张医生: true, 周医生: true, 李同学: false, 王同学: false }, identity: { 张医生: false, 周医生: false, 李同学: false, 王同学: false } },
  };
}

module.exports = {
  TODAY,
  USERS,
  STAFF,
  buildInitial,
};
