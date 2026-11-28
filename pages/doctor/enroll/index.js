const api = require('../../../api/index');
const session = require('../../../utils/session');

const HOW_OPTS = ['身份证原件核对', '门诊病历核对', '出院记录核对'];
const MATCH_OPTS = ['一致', '不一致'];
const CONSENT_OPTS = ['同意', '待办理', '拒绝'];
const EVENT_OPTS = ['缺血性卒中', 'TIA'];
const TOAST_OPTS = ['大动脉粥样硬化', '小动脉闭塞', '心源性栓塞', '其他明确病因', '原因未明'];
const MRS_OPTS = ['0分（无症状）', '1分（无明显残疾）', '2分（轻度残疾）', '3分（中度残疾）', '4分（重度残疾）', '5分（卧床）'];

Page({
  data: {
    pid: '',
    data: null,
    step: 1,

    // Step 1
    howOpts: HOW_OPTS,
    howIdx: 0,
    matchOpts: MATCH_OPTS,
    matchIdx: 0,
    consentOpts: CONSENT_OPTS,
    consentIdx: 0,
    idNote: '',

    // Step 2
    baselineItems: [],
    editBaseIdx: -1,
    editBaseStatus: '已核实',

    // Step 3
    diagnosis: '缺血性卒中（左侧MCA供血区）',
    eventOpts: EVENT_OPTS,
    eventIdx: 0,
    toastOpts: TOAST_OPTS,
    toastIdx: 0,
    d0: '2026-11-28',
    mrsOpts: MRS_OPTS,
    mrsIdx: 1,
    sbp0: '148',
    dbp0: '88',
    special: '无',

    severeSel: ['缺血性卒中（本次或既往）'],
    highSel: ['高血压'],
    ldlTier: '极高危',
    ldlCustom: '1.8',
    ldlDrop: '50',

    bpTplIdx: 0,
    officeS: '130',
    officeD: '80',
    homeTplIdx: 1,
    lowerS: '90',
    hba1cTplIdx: 5,
    tnote: '',
    medsText: '阿司匹林肠溶片 100mg 1片 每日1次\n瑞舒伐他汀钙片 10mg 1片 每晚1次\n苯磺酸氨氯地平片 5mg 1片 每日1次',
    submitting: false,
  },

  onLoad(options = {}) {
    if (!session.guard('doctor')) return;
    this.setData({ pid: options.id || 'p8' }, () => this.load());
  },

  async load() {
    const res = await api.doctor.enrollDetail(this.data.pid);
    const p = res.patient;
    const consentIdx = Math.max(0, CONSENT_OPTS.indexOf(p.consent || '同意'));
    this.setData({
      data: res,
      consentIdx,
      baselineItems: (res.baselineItems || []).slice(),
      diagnosis: p.diagnosis && p.diagnosis !== '待医生确认' ? p.diagnosis : '缺血性卒中（左侧MCA供血区）',
      d0: p.d0 || res.today || '2026-11-28',
      sbp0: String((p.base && p.base.sbp0) || 148),
      dbp0: String((p.base && p.base.dbp0) || 88),
      mrsIdx: p.mrs0 !== null && p.mrs0 !== undefined ? Number(p.mrs0) : 1,
      medsText: p.medsText || this.data.medsText,
    });
    this.recalcAscvd(this.data.severeSel, this.data.highSel);
  },

  pickStep(e) {
    this.setData({ step: Number(e.currentTarget.dataset.s) });
  },

  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) });
  },

  async saveStep1() {
    const { pid, howOpts, howIdx, matchOpts, matchIdx, consentOpts, consentIdx, idNote } = this.data;
    await api.doctor.enrollAction({
      pid,
      act: 'checkIdentity',
      how: howOpts[howIdx],
      match: matchOpts[matchIdx],
      consent: consentOpts[consentIdx],
      note: idNote,
    });
    wx.showToast({ title: '身份核对完成', icon: 'success' });
    this.setData({ step: 2 });
    this.load();
  },

  openBaseEdit(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const row = this.data.baselineItems[idx];
    this.setData({ editBaseIdx: idx, editBaseStatus: row.status });
  },

  closeBaseEdit() {
    this.setData({ editBaseIdx: -1 });
  },

  pickBaseStatus(e) {
    this.setData({ editBaseStatus: e.currentTarget.dataset.v });
  },

  applyBaseEdit() {
    const idx = this.data.editBaseIdx;
    if (idx < 0) return;
    const rows = this.data.baselineItems.slice();
    rows[idx] = { ...rows[idx], status: this.data.editBaseStatus };
    this.setData({ baselineItems: rows, editBaseIdx: -1 });
  },

  async markAllPending() {
    await api.doctor.enrollAction({ pid: this.data.pid, act: 'saveBaseline', markAllPending: true });
    wx.showToast({ title: '已批量核实待核实项', icon: 'success' });
    this.load();
  },

  async saveStep2() {
    const baselineMap = {};
    this.data.baselineItems.forEach(r => {
      baselineMap[r.group] = r.status;
    });
    await api.doctor.enrollAction({
      pid: this.data.pid,
      act: 'saveBaseline',
      baselineMap,
    });
    wx.showToast({ title: '24项基线核对已保存', icon: 'success' });
    this.setData({ step: 3 });
    this.load();
  },

  recalcAscvd(severeSel, highSel) {
    const sev = severeSel.length;
    const high = highSel.length;
    let tier = '按个体评估';
    if (sev >= 2 || (sev === 1 && high >= 2)) tier = '超高危';
    else if (sev >= 1) tier = '极高危';
    this.setData({ ldlTier: tier });
  },

  toggleAscvd(e) {
    const { k, v } = e.currentTarget.dataset;
    const list = this.data[k].slice();
    const idx = list.indexOf(v);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(v);
    this.setData({ [k]: list });
    const sev = k === 'severeSel' ? list : this.data.severeSel;
    const hi = k === 'highSel' ? list : this.data.highSel;
    this.recalcAscvd(sev, hi);
  },

  async confirmEnroll() {
    if (!this.data.data.perms.canClinical) {
      wx.showToast({ title: '仅临床医生可确认入组', icon: 'none' });
      return;
    }
    if (this.data.submitting) return;
    const d = this.data;
    const bpTpl = d.data.bpTemplates[d.bpTplIdx] || d.data.bpTemplates[0];
    const homeTpl = d.data.homeTemplates[d.homeTplIdx] || d.data.homeTemplates[1];
    const hba1cTpl = d.data.hba1cTemplates[d.hba1cTplIdx] || d.data.hba1cTemplates[5];

    this.setData({ submitting: true });
    try {
      await api.doctor.enrollAction({
        pid: d.pid,
        act: 'confirmEnroll',
        diagnosis: d.diagnosis,
        event: d.eventOpts[d.eventIdx],
        toast: d.toastOpts[d.toastIdx],
        d0: d.d0,
        mrs0: d.mrsIdx,
        sbp0: d.sbp0,
        dbp0: d.dbp0,
        special: d.special,
        targetsForm: {
          bpTier: bpTpl.k,
          officeS: d.officeS,
          officeD: d.officeD,
          home: homeTpl.label,
          lowerS: d.lowerS,
          ldlTier: d.ldlTier,
          ldlCustom: d.ldlCustom,
          ldlDrop: d.ldlDrop,
          hba1cKey: hba1cTpl.k,
          note: d.tnote,
        },
        medsText: d.medsText,
      });
      wx.showToast({ title: '已确认入组并发布首版计划', icon: 'success' });
      setTimeout(() => {
        wx.redirectTo({ url: `/pages/doctor/patient/index?id=${d.pid}&tab=${encodeURIComponent('计划')}` });
      }, 500);
    } finally {
      this.setData({ submitting: false });
    }
  },
});
