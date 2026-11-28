const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

const CONTACT_METHODS = ['电话', '急诊协同', '家属电话', '微信消息'];
const CONTACT_RESULTS = ['已联系', '家属代接', '无法联系'];
const EXEC_STATES = ['已执行', '等待结果', '无法联系', '拒绝执行'];

Page({
  data: {
    aid: '',
    data: null,
    lvCls: 'lv-today',
    sheet: null, // 'ask' | 'opinion' | 'track' | 'contact' | 'transfer' | 'outcome' | 'close'
    text: '',
    contactMethods: CONTACT_METHODS,
    methodIdx: 0,
    contactResults: CONTACT_RESULTS,
    resultIdx: 0,
    minutes: '5',
    execStates: EXEC_STATES,
    execIdx: 0,
    toIdx: 0,
    evTypeIdx: 0,
    evDate: '2026-11-28',
    evBasis: '',
    falseTrigger: false,
    falseReason: '',
  },

  onLoad(options = {}) {
    if (!session.guard('doctor')) return;
    this.setData({ aid: options.id || 'a1' }, () => this.load());
  },

  async load() {
    const res = await api.doctor.alertDetail(this.data.aid);
    this.setData({
      data: res,
      lvCls: ui.levelClass(res.alert.level),
      evDate: res.today || '2026-11-28',
    });
  },

  goPatient() {
    if (!this.data.data || !this.data.data.patient) return;
    wx.navigateTo({ url: `/pages/doctor/patient/index?id=${this.data.data.patient.id}` });
  },

  openSheet(e) {
    const s = e.currentTarget.dataset.s;
    this.setData({
      sheet: s,
      text: '',
      evBasis: '',
      falseTrigger: false,
      falseReason: '',
    });
  },

  closeSheet() {
    this.setData({ sheet: null });
  },

  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) });
  },

  toggleFalseTrigger() {
    this.setData({ falseTrigger: !this.data.falseTrigger });
  },

  async submitSheet() {
    const d = this.data;
    const id = d.aid;

    if (d.sheet === 'ask') {
      if (!d.text.trim()) return wx.showToast({ title: '请填写补问内容', icon: 'none' });
      await api.doctor.alertHandle({ id, act: 'ask', question: d.text });
    } else if (d.sheet === 'opinion') {
      if (!d.text.trim()) return wx.showToast({ title: '请填写医生处理意见', icon: 'none' });
      await api.doctor.alertHandle({ id, act: 'opinion', opinion: d.text, notify: true });
    } else if (d.sheet === 'track') {
      await api.doctor.alertHandle({
        id,
        act: 'track',
        execStatus: d.execStates[d.execIdx],
        note: d.text,
      });
    } else if (d.sheet === 'contact') {
      await api.doctor.alertHandle({
        id,
        act: 'contact',
        method: d.contactMethods[d.methodIdx],
        minutes: Number(d.minutes) || 5,
        result: d.contactResults[d.resultIdx],
        note: d.text,
      });
    } else if (d.sheet === 'transfer') {
      const opts = d.data.transferOpts || [];
      const to = opts[d.toIdx] || (d.data.staffList[0] && d.data.staffList[0].name) || '周医生';
      await api.doctor.alertHandle({ id, act: 'transfer', to, reason: d.text });
    } else if (d.sheet === 'outcome') {
      if (!d.evBasis.trim()) return wx.showToast({ title: '请填写核实依据（如急诊病历）', icon: 'none' });
      await api.doctor.alertHandle({
        id,
        act: 'outcome',
        outcomeType: d.data.outcomes[d.evTypeIdx],
        date: d.evDate,
        basis: d.evBasis,
      });
    } else if (d.sheet === 'close') {
      await api.doctor.alertHandle({
        id,
        act: 'close',
        isFalseTrigger: d.falseTrigger,
        falseReason: d.falseReason,
        note: d.text,
      });
    }

    this.setData({ sheet: null });
    wx.showToast({ title: '已记录闭环步骤', icon: 'success' });
    this.load();
  },
});
