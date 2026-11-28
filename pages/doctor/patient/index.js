const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

const TABS = ['总览', '资料', '用药', '计划', '时间线'];
const DATA_CATS = [
  { k: 'baseline', label: '24项基线' },
  { k: 'bp', label: '诊室与家庭血压' },
  { k: 'glucose', label: '血糖' },
  { k: 'lab', label: '检验与报告' },
  { k: 'followup', label: '随访记录' },
];
const CONTACT_METHODS = ['电话', '门诊当面', '微信消息', '家属转达'];
const TASK_DECISIONS = ['继续保留', '新任务替换', '取消'];

Page({
  data: {
    pid: '',
    tabs: TABS,
    tab: '总览',
    dataCats: DATA_CATS,
    dataCat: 'baseline',
    data: null,
    chartBars: [],
    doctors: [],
    students: [],

    sheet: null,
    // ask
    askText: '',
    // contact
    contactMethods: CONTACT_METHODS,
    methodIdx: 0,
    contactMins: '5',
    contactNote: '',
    // handover
    docIdx: 0,
    stuIdx: 0,
    bakIdx: 1,
    handoverNote: '',
    // shiftD0
    newD0: '',
    shiftReason: '',
    // verifyCg
    cgId: '',
    cgName: '',
    cgRel: '',
    cgApproved: true,
    // officeBP
    obpDate: '2026-11-28',
    obpR1: '136/82',
    obpR2: '134/80',
    obpHr: '72',
    obpMethod: '静息5分钟，坐位，右上臂',
    // verifyBaseline
    baseGroup: '',
    baseStatus: '已核实',
    baseNote: '',
    // verifyRecord
    recKind: '',
    recId: '',
    recTitle: '',
    recVerify: '已核实',
    recAdopt: '',
    recBasis: '门诊核对',
    recNote: '',
    // planDraft
    draftId: '',
    draftReason: '',
    bpTplIdx: 0,
    homeTplIdx: 1,
    lowerS: '90',
    ldlTier: '极高危',
    hba1cTplIdx: 5,
    draftMedsText: '',
    draftMonText: '家庭血压：首周及D30、D60、D90前连续7天，早晚各测2遍；稳定期每周2天',
    draftRechecksText: '血脂四项+肝酶+CK|2026-12-28|实际开始后约4-6周复查',
    draftLifeText: '每日盐摄入<5克\n每日步行30分钟',
    draftCgHelp: '协助检查药盒与复查预约',
    // publishPreview
    pubDraft: null,
    pubTaskDecisions: {},
    taskDecisions: TASK_DECISIONS,
    // history modal
    histModal: null,
  },

  onLoad(options = {}) {
    if (!session.guard('doctor')) return;
    const tab = options.tab ? decodeURIComponent(options.tab) : '总览';
    this.setData({
      pid: options.id || 'p1',
      tab: TABS.includes(tab) ? tab : '总览',
    });
  },

  onShow() {
    if (!session.guard('doctor')) return;
    if (this.data.pid) this.load();
  },

  async load() {
    const res = await api.doctor.patientDetail(this.data.pid);
    const p = res.patient;
    p.statusChip = ui.chipClass(p.statusText);

    const doctors = (res.staffList || []).filter(s => s.role === '临床医生');
    const students = (res.staffList || []).filter(s => s.role === '负责学生');

    let chartBars = [];
    if (res.series && res.series.labels) {
      const len = res.series.labels.length;
      const start = Math.max(0, len - 14);
      chartBars = res.series.labels.slice(start).map((lb, i) => {
        const idx = start + i;
        const s = res.series.sbp[idx];
        const d = res.series.dbp[idx];
        return {
          label: lb,
          sbp: s,
          dbp: d,
          sPct: s ? Math.min(100, Math.max(15, Math.round(((s - 70) / 130) * 100))) : 0,
          dPct: d ? Math.min(100, Math.max(10, Math.round(((d - 40) / 130) * 100))) : 0,
        };
      });
    }

    this.setData({
      data: res,
      doctors,
      students,
      chartBars,
      newD0: p.d0 || res.today,
      obpDate: res.today,
    });
  },

  pickTab(e) {
    this.setData({ tab: e.currentTarget.dataset.v });
  },

  pickDataCat(e) {
    this.setData({ dataCat: e.currentTarget.dataset.k });
  },

  goEnroll() {
    wx.navigateTo({ url: `/pages/doctor/enroll/index?id=${this.data.pid}` });
  },

  goEvalCard() {
    wx.navigateTo({ url: `/pages/doctor/evalcard/index?id=${this.data.pid}` });
  },

  goAlert(e) {
    wx.navigateTo({ url: `/pages/doctor/alert/index?id=${e.currentTarget.dataset.id}` });
  },

  closeSheet() {
    this.setData({ sheet: null, pubDraft: null, histModal: null });
  },

  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) });
  },

  pickChoice(e) {
    const { k, v } = e.currentTarget.dataset;
    this.setData({ [k]: v });
  },

  openSheet(e) {
    const s = e.currentTarget.dataset.s;
    const p = this.data.data.patient;
    const docIdx = Math.max(0, this.data.doctors.findIndex(x => x.name === p.team.doctor));
    const bakIdx = Math.max(0, this.data.doctors.findIndex(x => x.name === p.team.backup));
    const stuIdx = Math.max(0, this.data.students.findIndex(x => x.name === p.team.student));
    this.setData({
      sheet: s,
      askText: '',
      contactNote: '',
      handoverNote: '',
      shiftReason: '',
      docIdx,
      bakIdx,
      stuIdx,
    });
  },

  openCgVerify(e) {
    const { id, name, rel } = e.currentTarget.dataset;
    this.setData({ sheet: 'verifyCg', cgId: id, cgName: name, cgRel: rel, cgApproved: true });
  },

  toggleCgApproved(e) {
    this.setData({ cgApproved: e.currentTarget.dataset.v === '1' });
  },

  async handleReq(e) {
    const { reqidx, dec } = e.currentTarget.dataset;
    await api.doctor.patientAction({
      pid: this.data.pid,
      act: 'handleRequest',
      reqIdx: Number(reqidx),
      approve: dec === 'approve',
    });
    wx.showToast({ title: dec === 'approve' ? '已同意并更新状态' : '已驳回', icon: 'success' });
    this.load();
  },

  openBaseSheet(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const r = this.data.data.baselineItems[idx];
    this.setData({
      sheet: 'verifyBaseline',
      baseGroup: r.group,
      baseStatus: r.status || '已核实',
      baseNote: '',
    });
  },

  openRecVerify(e) {
    const { kind, id, title, verify, adopt } = e.currentTarget.dataset;
    this.setData({
      sheet: 'verifyRecord',
      recKind: kind,
      recId: id,
      recTitle: title,
      recVerify: verify || '已核实',
      recAdopt: adopt || '',
      recBasis: '门诊核对',
      recNote: '',
    });
  },

  openNewDraft() {
    const cur = this.data.data.currentPlan;
    const t = this.data.data.patient.targets || {};
    const medsText = cur
      ? (cur.meds || []).filter(m => m.change !== '停用').map(m => `${m.name} ${m.spec || ''} ${m.dose || ''} ${m.freq || ''}`.trim()).join('\n')
      : '阿司匹林肠溶片 100mg 1片 每日1次\n阿托伐他汀钙片 20mg 1片 每晚1次';
    this.setData({
      sheet: 'draftEdit',
      draftId: '',
      draftReason: '根据近期家庭血压监测与检验结果调整个体化方案',
      ldlTier: t.ldlTier || '极高危',
      lowerS: String(t.lowerS || 90),
      draftMedsText: medsText,
    });
  },

  openEditDraft(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const d = (this.data.data.drafts || [])[idx];
    if (!d) return;
    const medsText = (d.meds || []).map(m => `${m.name} ${m.spec || ''} ${m.dose || ''} ${m.freq || ''}`.trim()).join('\n');
    const rechecksText = (d.rechecks || []).map(r => `${r.item}|${r.date}|${r.basis || ''}`).join('\n');
    this.setData({
      sheet: 'draftEdit',
      draftId: d.id,
      draftReason: d.reason || '',
      ldlTier: (d.targets && d.targets.ldlTier) || '极高危',
      lowerS: String((d.targets && d.targets.lowerS) || 90),
      draftMedsText: medsText,
      draftRechecksText: rechecksText || this.data.draftRechecksText,
    });
  },

  openPublishPreview(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const draft = (this.data.data.drafts || [])[idx];
    if (!draft) return;
    const decisions = {};
    (this.data.data.pendingPlanTasks || []).forEach(t => {
      decisions[t.id] = '继续保留';
    });
    this.setData({
      sheet: 'publishPreview',
      pubDraft: draft,
      pubTaskDecisions: decisions,
    });
  },

  pickTaskDecision(e) {
    const { tid, v } = e.currentTarget.dataset;
    this.setData({
      pubTaskDecisions: { ...this.data.pubTaskDecisions, [tid]: v },
    });
  },

  openHistModal(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const h = (this.data.data.historyPlans || [])[idx];
    if (h) this.setData({ histModal: h });
  },

  async submitSheet() {
    const d = this.data;
    const pid = d.pid;
    if (d.sheet === 'ask') {
      if (!d.askText.trim()) return wx.showToast({ title: '请输入补问问题', icon: 'none' });
      await api.doctor.patientAction({ pid, act: 'ask', question: d.askText });
    } else if (d.sheet === 'contact') {
      await api.doctor.taskAction({
        act: 'contact',
        pid,
        method: d.contactMethods[d.methodIdx],
        minutes: Number(d.contactMins) || 5,
        result: '已联系',
        note: d.contactNote,
      });
    } else if (d.sheet === 'handover') {
      await api.doctor.patientAction({
        pid,
        act: 'handover',
        doctor: d.doctors[d.docIdx].name,
        student: d.students[d.stuIdx].name,
        backup: d.doctors[d.bakIdx].name,
        note: d.handoverNote,
      });
    } else if (d.sheet === 'shiftD0') {
      await api.doctor.patientAction({
        pid,
        act: 'shiftD0',
        newD0: d.newD0,
        reason: d.shiftReason || '核对病历更正入组日期',
      });
    } else if (d.sheet === 'verifyCg') {
      await api.doctor.patientAction({
        pid,
        act: 'verifyCg',
        cgId: d.cgId,
        relation: d.cgRel,
        approved: d.cgApproved,
      });
    } else if (d.sheet === 'addOfficeBP') {
      await api.doctor.patientAction({
        pid,
        act: 'addOfficeBP',
        date: d.obpDate,
        r1: d.obpR1,
        r2: d.obpR2,
        hr: d.obpHr,
        method: d.obpMethod,
      });
    } else if (d.sheet === 'verifyBaseline') {
      await api.doctor.patientAction({
        pid,
        act: 'verifyBaseline',
        group: d.baseGroup,
        status: d.baseStatus,
        note: d.baseNote,
      });
    } else if (d.sheet === 'verifyRecord') {
      await api.doctor.patientAction({
        pid,
        act: 'verifyRecord',
        kind: d.recKind,
        id: d.recId,
        verify: d.recVerify,
        adopt: d.recAdopt,
        basis: d.recBasis,
        note: d.recNote,
      });
    } else if (d.sheet === 'draftEdit') {
      const bpTpl = d.data.bpTemplates[d.bpTplIdx] || d.data.bpTemplates[0];
      const homeTpl = d.data.homeTemplates[d.homeTplIdx] || d.data.homeTemplates[1];
      const hba1cTpl = d.data.hba1cTemplates[d.hba1cTplIdx] || d.data.hba1cTemplates[5];
      await api.doctor.patientAction({
        pid,
        act: 'savePlanDraft',
        draftId: d.draftId || undefined,
        reason: d.draftReason,
        targetsForm: {
          bpTier: bpTpl.k,
          officeS: 130,
          officeD: 80,
          home: homeTpl.label,
          lowerS: d.lowerS,
          ldlTier: d.ldlTier,
          ldlDrop: 50,
          hba1cKey: hba1cTpl.k,
        },
        medsText: d.draftMedsText,
        monitoringText: d.draftMonText,
        rechecksText: d.draftRechecksText,
        lifestyleText: d.draftLifeText,
        caregiverHelp: d.draftCgHelp,
      });
    } else if (d.sheet === 'publishPreview') {
      await api.doctor.patientAction({
        pid,
        act: 'publishPlanDraft',
        draftId: d.pubDraft.id,
        decisions: d.pubTaskDecisions,
      });
    }

    this.setData({ sheet: null, pubDraft: null });
    wx.showToast({ title: '操作成功', icon: 'success' });
    this.load();
  },
});
