const TODAY = '2026-11-28'

const STAFF = [
  { name: '张医生', role: '临床医生' },
  { name: '周医生', role: '临床医生' },
  { name: '李同学', role: '负责学生' },
  { name: '王同学', role: '负责学生' },
  { name: '刘主任', role: '主PI' },
]

const ACCOUNTS = [
  { phone: '13800001111', password: '123456', role: 'patient', name: '王建国', identity: 'self' },
  { phone: '13800002222', password: '123456', role: 'doctor', name: '张医生', staffRole: '临床医生' },
  { phone: '13800003333', password: '123456', role: 'doctor', name: '李同学', staffRole: '负责学生' },
  { phone: '13800004444', password: '123456', role: 'doctor', name: '刘主任', staffRole: '主PI' },
]

const HOURS = {
  workHours: '工作日 08:00-17:30',
  backupPath: '非工作时段请拨打神经内科病房 010-8319-8000，或直接前往急诊',
}

function team(extra) {
  return Object.assign({
    student: '李同学',
    doctor: '张医生',
    backup: '周医生',
    workHours: HOURS.workHours,
    backupPath: HOURS.backupPath,
  }, extra || {})
}

const ZHOU = team({ student: '王同学', doctor: '周医生', backup: '张医生' })

function person(extra) {
  return Object.assign({
    phone: '138****0000',
    gender: '男',
    status: '管理中',
    consent: '同意',
    caregivers: [],
    evalDone: false,
    requests: [],
    notify: { enabled: true, receivers: ['患者本人'], freq: '每日汇总', dnd: '22:00-07:00' },
  }, extra, {
    team: team(extra.team),
  })
}

function seed() {
  return {
    version: 1,
    today: TODAY,
    patientSession: { name: '王建国', identity: 'self', currentPid: 'p1' },
    doctorSession: { name: '张医生', staffRole: '临床医生' },
    ui: { elder: false },
    patients: [
      person({
        id: 'p1', code: 'XW-2026-0012', name: '王建国', gender: '男', birth: '1958-03-12', phone: '138****2211',
        d0: '2026-11-02', onset: '2026-10-18', event: '缺血性卒中',
        diagnosis: '缺血性卒中（左侧MCA供血区）', toast: '大动脉粥样硬化',
        comorb: ['高血压', '2型糖尿病', '血脂异常'],
        caregivers: [{ id: 'c1', name: '王丽', relation: '女儿', status: '有效', perms: ['查看', '代填', '提醒'] }],
        answerer: '本人',
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 110, ldl: 1.4, ldlTier: '超高危', hba1c: '7.0%', note: '起身时动作放慢；收缩压低于110或头晕时复测并反馈' },
        base: { sbp0: 152, dbp0: 91, ldl0: 3.4, hba1c0: 7.6, weight0: 72.5 },
        notify: { enabled: true, receivers: ['患者本人', '王丽（女儿）'], freq: '每日汇总', dnd: '22:00-07:00' },
      }),
      person({
        id: 'p2', code: 'XW-2026-0015', name: '刘秀英', gender: '女', birth: '1950-07-02', phone: '139****6730',
        d0: '2026-11-05', onset: '2026-10-30', event: 'TIA',
        diagnosis: 'TIA（右侧颈内动脉系统）', toast: 'TIA，病因评估中',
        comorb: ['高血压'],
        caregivers: [
          { id: 'c2', name: '王丽', relation: '儿媳', status: '有效', perms: ['查看', '代填', '提醒'] },
          { id: 'c3', name: '张强', relation: '儿子', status: '待确认', perms: ['查看'] },
        ],
        answerer: '照护者（儿媳）',
        targets: { office: '<130/80', home: '<135/85', homeS: 135, homeD: 85, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '', note: '听力下降，请用大字和语音' },
        base: { sbp0: 146, dbp0: 86, ldl0: 2.9, weight0: 58 },
      }),
      person({
        id: 'p3', code: 'XW-2026-0003', name: '赵志强', gender: '男', birth: '1962-05-21',
        d0: '2026-08-10', onset: '2026-08-01', event: '缺血性卒中',
        diagnosis: '缺血性卒中（左侧基底节腔隙性梗死）', toast: '小动脉闭塞',
        comorb: ['高血压', '血脂异常'], evalDone: true,
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '', note: '' },
        base: { sbp0: 148, dbp0: 88, ldl0: 3.1, weight0: 78 },
        eval: { sbp90: 128, dbp90: 78, ldl90: 1.6, mrs90: 1 },
      }),
      person({
        id: 'p4', code: 'XW-2026-0007', name: '孙美华', gender: '女', birth: '1955-01-09', phone: '136****2208',
        d0: '2026-08-20', onset: '2026-08-12', event: '缺血性卒中',
        diagnosis: '缺血性卒中（右侧MCA供血区，房颤相关）', toast: '心源性栓塞',
        comorb: ['房颤', '高血压', '2型糖尿病'],
        caregivers: [{ id: 'c4', name: '孙磊', relation: '儿子', status: '有效', perms: ['查看', '代填', '提醒'] }],
        answerer: '照护者（儿子）',
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 90, ldl: 1.4, ldlTier: '超高危', hba1c: '7.5%', note: '' },
        base: { sbp0: 150, dbp0: 84, ldl0: 2.7, hba1c0: 7.9, weight0: 64 },
      }),
      person({
        id: 'p5', code: 'XW-2026-0009', name: '周海涛', gender: '男', birth: '1968-11-30', phone: '137****4410',
        d0: '2026-09-20', onset: '2026-09-12', event: '缺血性卒中',
        diagnosis: '缺血性卒中（症状性颅内动脉狭窄）', toast: '大动脉粥样硬化',
        comorb: ['高血压', '血脂异常'], team: ZHOU,
        targets: { office: '<140/90', home: '<135/85', homeS: 135, homeD: 85, lowerS: 110, ldl: 1.4, ldlTier: '超高危', hba1c: '', note: '避免血压过低，收缩压<110伴头晕及时反馈' },
        base: { sbp0: 158, dbp0: 96, ldl0: 3.6, weight0: 82 },
      }),
      person({
        id: 'p6', code: 'XW-2026-0010', name: '吴桂兰', gender: '女', birth: '1948-04-16',
        d0: '2026-10-01', onset: '2026-09-25', event: 'TIA',
        diagnosis: 'TIA（椎基底动脉系统）', toast: 'TIA，病因评估中',
        comorb: ['高血压', '慢性肾病3期'], team: ZHOU,
        caregivers: [{ id: 'c5', name: '吴敏', relation: '女儿', status: '有效', perms: ['查看', '代填', '提醒'] }],
        targets: { office: '<130/80', home: '<135/85', homeS: 135, homeD: 85, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '', note: '' },
        base: { sbp0: 144, dbp0: 82, ldl0: 2.5, weight0: 55 },
      }),
      person({
        id: 'p7', code: 'XW-2026-0002', name: '郑国庆', gender: '男', birth: '1960-09-03',
        d0: '2026-08-01', onset: '2026-07-24', event: '缺血性卒中',
        diagnosis: '缺血性卒中（右侧放射冠）', toast: '大动脉粥样硬化',
        comorb: ['高血压', '2型糖尿病', '冠心病'], evalDone: true,
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 90, ldl: 1.4, ldlTier: '超高危', hba1c: '7.0%', note: '' },
        base: { sbp0: 156, dbp0: 92, ldl0: 2.9, hba1c0: 7.8, weight0: 70 },
        eval: { sbp90: 134, dbp90: 82, ldl90: 1.3, hba1c90: 7.1, mrs90: 2 },
      }),
      person({
        id: 'p8', code: 'XW-2026-0018', name: '钱立新', gender: '男', birth: '1966-02-14', phone: '136****9087',
        d0: '', scanAt: '2026-11-27', status: '待确认', consent: '待办理',
        onset: '2026-11', event: '缺血性卒中（待确认）', diagnosis: '待医生确认', toast: '待确认',
        comorb: ['高血压'], targets: null, answerer: '本人',
      }),
      person({
        id: 'p9', code: 'XW-2026-0001', name: '冯淑珍', gender: '女', birth: '1957-12-01',
        d0: '2026-07-20', onset: '2026-07-11', event: '缺血性卒中',
        diagnosis: '缺血性卒中（左侧枕叶）', toast: '原因未明',
        comorb: ['高血压', '2型糖尿病'], evalDone: true,
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '7.0%', note: '' },
        base: { sbp0: 142, dbp0: 86, ldl0: 2.6, hba1c0: 6.9, weight0: 61 },
        eval: { sbp90: 126, dbp90: 76, ldl90: 1.7, hba1c90: 6.6, mrs90: 1 },
      }),
      person({
        id: 'p10', code: 'XW-2026-0004', name: '陈志明', gender: '男', birth: '1953-06-18',
        d0: '2026-07-28', onset: '2026-07-20', event: '缺血性卒中',
        diagnosis: '缺血性卒中（大面积右侧MCA）', toast: '心源性栓塞',
        comorb: ['房颤', '心衰'], status: '死亡', evalDone: true,
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '', note: '' },
        base: { sbp0: 150, dbp0: 88, ldl0: 2.4, weight0: 69 },
        eval: { mrs90: 6, missing: '死亡（D70，2026-10-08核实）' },
      }),
      person({
        id: 'p11', code: 'XW-2026-0005', name: '褚红梅', gender: '女', birth: '1964-10-27',
        d0: '2026-08-05', onset: '2026-07-29', event: 'TIA',
        diagnosis: 'TIA（左侧颈内动脉系统）', toast: 'TIA',
        comorb: ['血脂异常'], status: '已退出', exitReason: '搬迁外地，自愿退出', team: ZHOU,
        targets: { office: '<130/80', home: '<130/80', homeS: 130, homeD: 80, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '', note: '' },
        base: { sbp0: 138, dbp0: 84, ldl0: 3.3, weight0: 66 },
      }),
      person({
        id: 'p12', code: 'XW-2026-0008', name: '卫国平', gender: '男', birth: '1959-08-08',
        d0: '2026-08-12', onset: '2026-08-03', event: '缺血性卒中',
        diagnosis: '缺血性卒中（症状性颅内动脉狭窄）', toast: '大动脉粥样硬化',
        comorb: ['高血压', '血脂异常'], evalDone: true, team: ZHOU,
        targets: { office: '<140/90', home: '<135/85', homeS: 135, homeD: 85, lowerS: 90, ldl: 1.8, ldlTier: '极高危', hba1c: '', note: '' },
        base: { sbp0: 160, dbp0: 95, ldl0: 3.8, weight0: 80 },
        eval: { sbp90: 142, dbp90: 88, ldl90: 2.2, mrs90: 2 },
      }),
    ],
    plans: {
      p1: {
        version: 2,
        stage: '方案新启用或调整',
        publishedBy: '张医生',
        publishedAt: '2026-11-10',
        reason: 'LDL-C 3.4 mmol/L，超高危目标<1.4，在阿托伐他汀基础上加用依折麦布',
        orderDate: '2026-11-10',
        actualStart: '2026-11-12',
        targets: { office: '<130/80', home: '<130/80', lowerS: 110, ldl: '<1.4 mmol/L（超高危，较基线下降≥50%）', hba1c: '<7.0%（一般成人糖尿病）', note: '起身时动作放慢；收缩压低于110或头晕时复测并反馈' },
        meds: [
          { name: '阿司匹林肠溶片', spec: '100mg', dose: '1片', freq: '每日1次', change: '' },
          { name: '阿托伐他汀钙片', spec: '20mg', dose: '1片', freq: '每晚1次', change: '' },
          { name: '依折麦布片', spec: '10mg', dose: '1片', freq: '每日1次', change: '新增' },
          { name: '苯磺酸氨氯地平片', spec: '5mg', dose: '1片', freq: '每日1次', change: '' },
          { name: '盐酸二甲双胍片', spec: '0.5g', dose: '1片', freq: '每日2次', change: '' },
        ],
        monitoring: ['家庭血压：首周及D30、D60、D90前连续7天，早晚各测2遍；稳定期每周2天', '血糖：每周3天空腹指尖血糖'],
        rechecks: [
          { item: '血脂四项+肝酶+CK', date: '2026-12-17', basis: '依折麦布实际开始（11-12）后约5周' },
          { item: 'HbA1c', date: '2027-01-28', basis: '未达标，约3个月复查' },
        ],
        lifestyle: ['维持戒烟', '每日步行30分钟，可分次完成', '每日盐<5克，少吃咸菜腌制品'],
        caregiverHelp: '王丽每周检查一次药盒；协助洗澡；陪同复查',
        feedback: [
          { time: '2026-11-10 16:20', type: '看明白了' },
          { time: '2026-11-12 09:00', type: '已开始', date: '2026-11-12' },
        ],
      },
    },
    tasks: [
      { id: 't1', pid: 'p1', type: '测量', node: 'D30前监测', title: '家庭血压：早晚各测2遍', planDate: '2026-11-28', ws: '2026-11-23', we: '2026-11-29', owner: '李同学', status: '待完成' },
      { id: 't2', pid: 'p1', type: '医生补问', node: '补问', title: '张医生补问：最近站起来时头晕几次？头晕时有没有测血压？', planDate: '2026-11-28', ws: '2026-11-28', we: '2026-11-30', owner: '张医生', status: '待完成' },
      { id: 't3', pid: 'p1', type: '节点随访', node: 'D30', title: '第30天阶段随访：核对用药、不适和复查', planDate: '2026-12-02', ws: '2026-11-25', we: '2026-12-09', owner: '李同学', status: '待完成' },
      { id: 't4', pid: 'p1', type: '复查与报告', node: '复查', title: '血脂四项+肝酶+CK', planDate: '2026-12-17', ws: '2026-12-10', we: '2026-12-24', owner: '李同学', status: '待完成' },
      { id: 't5', pid: 'p2', type: '简短随访', node: '第3周', title: '每周短对话：用药、不适、外院就诊', planDate: '2026-11-26', ws: '2026-11-24', we: '2026-11-28', owner: '李同学', status: '待完成' },
      { id: 't6', pid: 'p5', type: '测量', node: '复测', title: '血压偏高后的静坐复测尚未回报', planDate: '2026-11-28', ws: '2026-11-28', we: '2026-11-28', owner: '王同学', status: '待完成' },
      { id: 't7', pid: 'p5', type: '简短随访', node: '第9周', title: '每周短对话', planDate: '2026-11-22', ws: '2026-11-20', we: '2026-11-24', owner: '王同学', status: '暂时无法完成', reason: '不会操作：语音输入不会用' },
      { id: 't8', pid: 'p4', type: '节点随访', node: 'D90', title: '第90天核心评价与体验访谈', planDate: '2026-11-18', ws: '2026-11-04', we: '2026-12-02', owner: '张医生', status: '待完成' },
      { id: 't9', pid: 'p6', type: '简短随访', node: '缺药核对', title: '阿司匹林缺药后的补药与服用核对', planDate: '2026-11-26', ws: '2026-11-26', we: '2026-11-26', owner: '王同学', status: '待完成' },
      { id: 't10', pid: 'p2', type: '复查与报告', node: '复查', title: '复查血脂', planDate: '2026-12-03', ws: '2026-11-26', we: '2026-12-10', owner: '李同学', status: '待完成' },
    ],
    alerts: [
      { id: 'a1', pid: 'p5', level: '当日评估', trigger: '家庭血压 184/112 mmHg（07:12），无伴随症状；复测 176/108', source: '测量提交', occurredAt: '2026-11-28 07:15', owner: '周医生', deadline: '2026-11-28 17:30', status: '已读', guide: '请静坐至少1分钟后复测。如出现口角歪斜、肢体无力或说话不清，立即拨打120。', steps: [{ time: '2026-11-28 07:15', who: '系统', text: '分流为当日评估，已向患者显示复测提示' }, { time: '2026-11-28 07:52', who: '王同学', text: '已读，准备电话核实用药' }] },
      { id: 'a2', pid: 'p2', level: '常规医学复核', trigger: '首周家庭血压均值 141/85 mmHg，高于个人目标 <135/85', source: '监测块计算', occurredAt: '2026-11-13 09:00', owner: '张医生', deadline: '2026-11-16', status: '等待结果', guide: '团队会核对测量和用药，请按原计划继续测量。', steps: [{ time: '2026-11-13 09:00', who: '系统', text: '监测块均值未达标，生成常规复核' }, { time: '2026-11-14 09:30', who: '张医生', text: '暂维持方案，D30前监测块再评估' }] },
      { id: 'a3', pid: 'p1', level: '资料核查', trigger: '血糖读数 126，单位填写 mmol/L，疑似应为 mg/dL', source: '测量提交', occurredAt: '2026-11-26 07:40', owner: '李同学', deadline: '2026-11-28', status: '已发送', guide: '请核对血糖仪上的数字和单位，必要时重拍屏幕。', steps: [{ time: '2026-11-26 07:40', who: '系统', text: '单位与数值冲突，生成资料核查' }] },
      { id: 'a4', pid: 'p6', level: '当日评估', trigger: '阿司匹林缺药2天（11-26起），社区医院暂无药', source: 'AI对话', occurredAt: '2026-11-28 08:30', owner: '周医生', deadline: '2026-11-28 17:30', status: '已发送', guide: '抗血小板药中断需要今天联系团队或尽快配药，不要自行换药。', steps: [{ time: '2026-11-28 08:30', who: '系统', text: '关键药物缺药，分流为当日评估' }] },
      { id: 'a5', pid: 'p4', level: '立即就医', trigger: '晨起突发说话不清约30分钟，已缓解', source: '不适反馈', occurredAt: '2026-11-02 08:20', owner: '张医生', deadline: '立即', status: '处理完成', guide: '卒中警示症状即使缓解也要立即拨打120。', steps: [{ time: '2026-11-02 08:20', who: '系统', text: '已显示急救指引并通知医生、学生、照护者' }, { time: '2026-11-02 14:00', who: '张医生', text: '急诊确认TIA，资料已归档' }] },
      { id: 'a6', pid: 'p7', level: '资料核查', trigger: 'HbA1c 录入 71%，疑似漏写小数点', source: '报告提交', occurredAt: '2026-10-29 10:00', owner: '李同学', deadline: '2026-10-31', status: '处理完成', guide: '请核对化验单上的数字。', steps: [{ time: '2026-10-29 14:00', who: '李同学', text: '核对原报告，更正为7.1%' }] },
    ],
    bp: [
      { id: 'bp1', pid: 'p1', date: '2026-11-24', time: '07:12', period: '早', sbp: 138, dbp: 84, hr: 72, verify: '已核实' },
      { id: 'bp2', pid: 'p1', date: '2026-11-25', time: '07:08', period: '早', sbp: 136, dbp: 83, hr: 70, verify: '已核实' },
      { id: 'bp3', pid: 'p1', date: '2026-11-26', time: '07:20', period: '早', sbp: 139, dbp: 84, hr: 74, verify: '已核实' },
      { id: 'bp4', pid: 'p1', date: '2026-11-27', time: '07:11', period: '早', sbp: 134, dbp: 82, hr: 68, verify: '已核实' },
      { id: 'bp5', pid: 'p1', date: '2026-11-28', time: '07:16', period: '早', sbp: 132, dbp: 80, hr: 69, verify: '待核实' },
      { id: 'bp6', pid: 'p2', date: '2026-11-12', time: '07:30', period: '早', sbp: 141, dbp: 85, hr: 76, verify: '已核实' },
      { id: 'bp7', pid: 'p5', date: '2026-11-28', time: '07:12', period: '早', sbp: 184, dbp: 112, hr: 82, verify: '待核实' },
      { id: 'bp8', pid: 'p5', date: '2026-11-28', time: '07:14', period: '早', sbp: 176, dbp: 108, hr: 80, verify: '待核实' },
    ],
    glucose: [
      { id: 'g1', pid: 'p1', date: '2026-11-20', time: '06:50', value: 7.4, unit: 'mmol/L', point: '空腹', verify: '已核实' },
      { id: 'g2', pid: 'p1', date: '2026-11-24', time: '06:45', value: 6.9, unit: 'mmol/L', point: '空腹', verify: '已核实' },
      { id: 'g3', pid: 'p1', date: '2026-11-26', time: '07:38', value: 126, unit: 'mmol/L', point: '空腹', verify: '有冲突' },
      { id: 'g4', pid: 'p1', date: '2026-11-27', time: '06:52', value: 7.1, unit: 'mmol/L', point: '空腹', verify: '已核实' },
    ],
    weight: [
      { id: 'w1', pid: 'p1', date: '2026-11-02', value: 72.5, unit: 'kg', src: '门诊实测', verify: '已核实' },
      { id: 'w2', pid: 'p1', date: '2026-11-20', value: 71.9, unit: 'kg', src: '家庭体重秤', verify: '已核实' },
    ],
    labs: [
      { id: 'l1', pid: 'p1', item: 'LDL-C', value: 3.4, unit: 'mmol/L', sampleDate: '2026-10-28', verify: '已核实' },
      { id: 'l2', pid: 'p1', item: 'HbA1c', value: 7.6, unit: '%', sampleDate: '2026-10-28', verify: '已核实' },
      { id: 'l3', pid: 'p1', item: 'ALT', value: 22, unit: 'U/L', sampleDate: '2026-10-28', verify: '已核实' },
      { id: 'l4', pid: 'p1', item: 'CK', value: 96, unit: 'U/L', sampleDate: '2026-10-28', verify: '已核实' },
      { id: 'l5', pid: 'p4', item: 'LDL-C', value: 1.6, unit: 'mmol/L', sampleDate: '2026-11-20', verify: '已核实' },
      { id: 'l6', pid: 'p4', item: 'HbA1c', value: 7.4, unit: '%', sampleDate: '2026-11-20', verify: '待核实' },
      { id: 'l7', pid: 'p5', item: 'LDL-C', value: 2.0, unit: 'mmol/L', sampleDate: '2026-11-15', verify: '已核实' },
    ],
    reports: [
      { id: 'r1', pid: 'p1', title: '血脂四项+糖化+肝肾功能（入组前）', sampleDate: '2026-10-28', uploadDate: '2026-11-02', verify: '已核实' },
      { id: 'r2', pid: 'p4', title: '血脂+HbA1c（D90窗口）', sampleDate: '2026-11-20', uploadDate: '2026-11-22', verify: '待核实' },
    ],
    aiMeds: {
      p1: [
        { name: '阿司匹林肠溶片', spec: '100mg', dose: '1片', freq: '每日1次', source: 'AI对话 11-25', verify: '已核实', note: '' },
        { name: '阿托伐他汀钙片', spec: '20mg', dose: '1片', freq: '每晚1次', source: 'AI对话 11-25', verify: '已核实', note: '' },
        { name: '依折麦布片', spec: '10mg', dose: '1片', freq: '每日1次', source: '计划反馈 11-12', verify: '已核实', note: '' },
        { name: '苯磺酸氨氯地平片', spec: '5mg', dose: '1片', freq: '每日1次', source: 'AI对话 11-25', verify: '待核实', note: '近7天漏服1次（11-22外出忘带）' },
        { name: '盐酸二甲双胍片', spec: '0.5g', dose: '1片', freq: '每日2次', source: 'AI对话 11-25', verify: '已核实', note: '' },
        { name: '缬沙坦胶囊', spec: '80mg', dose: '1粒', freq: '每日1次', source: '处方照片 11-24', verify: '有冲突', note: '医生方案中无此药，外院加用' },
      ],
      p6: [
        { name: '阿司匹林肠溶片', spec: '100mg', dose: '1片', freq: '每日1次', source: 'AI对话 11-28', verify: '待核实', note: '缺药2天（11-26起）' },
      ],
    },
    timeline: [
      { id: 'tl1', pid: 'p1', date: '2026-11-28', type: '补问', text: '张医生询问体位性头晕' },
      { id: 'tl2', pid: 'p1', date: '2026-11-26', type: '异常', text: '资料核查：血糖单位冲突' },
      { id: 'tl3', pid: 'p1', date: '2026-11-12', type: '用药', text: '依折麦布实际开始服用' },
      { id: 'tl4', pid: 'p1', date: '2026-11-10', type: '计划', text: '张医生发布计划 v2' },
      { id: 'tl5', pid: 'p1', date: '2026-11-02', type: '入组', text: '正式入组，D0' },
      { id: 'tl6', pid: 'p5', date: '2026-11-28', type: '异常', text: '当日评估：家庭血压 184/112' },
      { id: 'tl7', pid: 'p6', date: '2026-11-28', type: '异常', text: '当日评估：阿司匹林缺药' },
      { id: 'tl8', pid: 'p4', date: '2026-11-02', type: '异常', text: '立即就医：说话不清，急诊确认 TIA' },
      { id: 'tl9', pid: 'p8', date: '2026-11-27', type: '建档', text: '门诊扫码建档，知情同意待办理' },
    ],
    notices: [
      { id: 'n1', pid: 'p1', time: '2026-11-28 09:05', title: '张医生向您补问', body: '最近站起来时头晕几次？头晕时有没有测血压？', read: false, level: '' },
      { id: 'n2', pid: 'p1', time: '2026-11-28 07:00', title: '今日测量提醒', body: 'D30前监测：早晚各测2遍血压。', read: true, level: '' },
      { id: 'n3', pid: 'p1', time: '2026-11-26 07:40', title: '请核对一次血糖', body: '11月26日的读数和单位对不上，请看一下血糖仪。', read: false, level: '资料核查' },
      { id: 'n4', pid: 'p1', time: '2026-11-10 16:00', title: '您的计划已更新（v2）', body: '新增：依折麦布片 10mg 每日1次。', read: true, level: '' },
      { id: 'n5', pid: 'p2', time: '2026-11-14 10:00', title: '团队已看过您的血压', body: '先按原计划继续测量，D30前再评估。', read: true, level: '常规医学复核' },
    ],
    chats: {},
    contacts: [
      { id: 'ct1', pid: 'p1', date: '2026-11-07', who: '李同学', method: '电话', minutes: 6, result: '已联系', note: '首周使用核对' },
    ],
    evalSummary: [
      { name: '诊室收缩压变化（D90−D0）', value: '-18 mmHg', extra: '主要临床评价 · 已完成评价 4 人' },
      { name: 'D90 核心资料完整率', value: '75%', extra: '主要过程评价' },
      { name: '家庭血压个人目标达标', value: '2/3', extra: '有家庭血压结果者' },
      { name: '入组接受率', value: '86%', extra: '接受 12 / 实际邀请 14' },
    ],
  }
}

module.exports = {
  TODAY,
  STAFF,
  ACCOUNTS,
  seed,
}
