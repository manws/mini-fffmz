const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

Page({
  data: {
    data: null,
    latestQuestion: '',
    fbSheet: null, // '已开始' | '尚未开始' | '需要解释' | '需要帮助'
    fbDate: '2026-11-28',
    fbNote: '',
    histModal: null,
  },

  onShow() {
    if (!session.guard('patient')) return;
    this.load();
  },

  async load() {
    const res = await api.patient.getPlan();
    const cur = res.current;
    let latestQuestion = '';
    if (cur && cur.feedback) {
      const q = cur.feedback.slice().reverse().find(f => ['需要解释', '尚未开始', '需要帮助'].includes(f.type));
      if (q) latestQuestion = `${q.type}${q.note ? '：' + q.note : ''}`;
    }
    this.setData({
      data: res,
      latestQuestion,
      fbDate: (cur && cur.actualStart) || (res.top && res.top.today) || '2026-11-28',
    });
  },

  speakPlan() {
    const cur = this.data.data && this.data.data.current;
    if (!cur) return;
    const meds = (cur.meds || []).filter(m => m.change !== '停用').map(m => `${m.name}，每次${m.dose}，${m.freq}`).join('；');
    ui.speakText(`当前管理计划版本 v${cur.version}，调整说明：${cur.reason}。当前用药：${meds}。请勿自行停用抗栓或他汀药物。`);
  },

  async markSeen() {
    await api.patient.planFeedback({ type: '看明白了' });
    wx.showToast({ title: '已确认看明白', icon: 'success' });
    this.load();
  },

  openFbSheet(e) {
    const t = e.currentTarget.dataset.t;
    this.setData({ fbSheet: t, fbNote: '' });
  },

  goMedPhoto() {
    wx.navigateTo({ url: '/pages/patient/measure/index?cat=med' });
  },

  closeFbSheet() {
    this.setData({ fbSheet: null });
  },

  onFbDate(e) {
    this.setData({ fbDate: e.detail.value });
  },

  onFbNote(e) {
    this.setData({ fbNote: e.detail.value });
  },

  async submitFbSheet() {
    const { fbSheet, fbDate, fbNote } = this.data;
    if ((fbSheet === '需要解释' || fbSheet === '需要帮助') && !fbNote.trim()) {
      wx.showToast({ title: '请简要填写疑问或困难', icon: 'none' });
      return;
    }
    await api.patient.planFeedback({
      type: fbSheet,
      date: fbSheet === '已开始' ? fbDate : '',
      note: fbNote,
    });
    this.setData({ fbSheet: null });
    wx.showToast({
      title: fbSheet === '已开始' ? '已记录实际开始日并重算复查' : '已反馈给负责团队',
      icon: 'none',
    });
    this.load();
  },

  openHist(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const h = ((this.data.data && this.data.data.history) || [])[idx];
    if (h) this.setData({ histModal: h });
  },

  closeHist() {
    this.setData({ histModal: null });
  },
});
