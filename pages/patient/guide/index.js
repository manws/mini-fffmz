const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

Page({
  data: {
    aid: '',
    title: '已提交',
    success: '',
    tip: '',
    linked: '',
    teaching: false,
    guideOnly: false,
    elder: false,
    alert: null,
    guideText: '',
    paOptions: [],
    doneMap: {},
    patient: null,
  },

  onLoad(options = {}) {
    if (!session.guard('patient')) return;
    this.setData({
      aid: options.aid || '',
      title: options.title ? decodeURIComponent(options.title) : '已提交',
      success: options.success ? decodeURIComponent(options.success) : '',
      tip: options.tip ? decodeURIComponent(options.tip) : '',
      linked: options.linked ? decodeURIComponent(options.linked) : '',
      teaching: options.teaching === '1',
      guideOnly: options.guideOnly === '1',
    });
    this.load();
  },

  async load() {
    const res = await api.patient.getGuide(this.data.aid);
    const doneMap = {};
    if (res.alert && res.alert.patientActions) {
      res.alert.patientActions.forEach(x => { doneMap[x.text] = true; });
    }
    this.setData({
      elder: res.elder,
      alert: res.alert,
      guideText: res.guideText,
      paOptions: res.paOptions || [],
      doneMap,
      patient: res.patient,
    });
    if (res.voice && res.alert) {
      ui.speakText(`${res.alert.level}。${res.guideText}`);
    }
  },

  speakGuide() {
    if (!this.data.alert) return;
    ui.speakText(`${this.data.alert.level}。${this.data.guideText}`);
  },

  call120() {
    wx.makePhoneCall({ phoneNumber: '120' });
  },

  goRecheck() {
    wx.redirectTo({ url: '/pages/patient/measure/index?cat=bp&kind=复测' });
  },

  async sendAction(e) {
    const text = e.currentTarget.dataset.v;
    if (!this.data.aid || !text) return;
    await api.patient.alertAction(this.data.aid, text);
    wx.showToast({ title: `已回传：${text}`, icon: 'success' });
    this.load();
  },

  done() {
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/patient/home/index' }) });
  },
});
