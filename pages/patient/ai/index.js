const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');
const { icon } = require('../../../utils/icons');

Page({
  data: {
    top: null,
    chat: null,
    inputText: '',
    medDraft: [],
    photoDrafts: {},
    scrollInto: '',
    icoAi: icon('ai', '#FFFFFF', 2),
    icoMic: icon('mic', '#0F766E', 2),
    icoCamera: icon('camera', '#0F766E', 2),
    icoUrgent: icon('urgent', '#B91C1C', 2.1),
    icoHelp: icon('help', '#1E40AF', 2.1),
  },

  onLoad(options = {}) {
    if (!session.guard('patient')) return;
    this.pendingStartKey = options.startKey || '';
    this.pendingTaskId = options.taskId || '';
  },

  onShow() {
    if (!session.guard('patient')) return;
    this.load(this.pendingStartKey, this.pendingTaskId);
    this.pendingStartKey = '';
    this.pendingTaskId = '';
  },

  applyResponse(res) {
    const chat = res.chat;
    let medDraft = this.data.medDraft;
    const photoDrafts = { ...this.data.photoDrafts };
    if (chat && chat.msgs) {
      const lastMedMsg = [...chat.msgs].reverse().find(m => m.card && m.card.type === 'meds' && !m.card.done);
      if (lastMedMsg) {
        medDraft = (lastMedMsg.card.meds || []).map(m => ({ ...m }));
      }
      chat.msgs.forEach(m => {
        if (m.card && m.card.type === 'photo' && !m.card.done && !photoDrafts[m.id]) {
          photoDrafts[m.id] = { ...(m.card.med || {}) };
        }
      });
    }
    const lastId = chat && chat.msgs && chat.msgs.length ? `anchor-${chat.msgs[chat.msgs.length - 1].id}` : '';
    this.setData({
      top: res.top,
      chat,
      medDraft,
      photoDrafts,
      scrollInto: lastId,
    });
  },

  async load(startKey = '', taskId = '') {
    const params = {};
    if (startKey) params.startKey = startKey;
    if (taskId) params.taskId = taskId;
    const res = await api.patient.getChat(params);
    this.applyResponse(res);
  },

  goEnroll() {
    wx.navigateTo({ url: '/pages/patient/enroll/index' });
  },

  goDiscomfort() {
    wx.navigateTo({ url: '/pages/patient/discomfort/index' });
  },

  goHelp() {
    wx.navigateTo({ url: '/pages/patient/help/index' });
  },

  async startScript(e) {
    const key = e.currentTarget.dataset.key;
    const res = await api.patient.postChat({ act: 'start', key });
    this.applyResponse(res);
  },

  async triggerDangerDemo() {
    const res = await api.patient.postChat({ act: 'danger' });
    this.applyResponse(res);
  },

  async pauseChat() {
    const res = await api.patient.postChat({ act: 'pause' });
    this.applyResponse(res);
  },

  async resumeChat() {
    const res = await api.patient.postChat({ act: 'resume' });
    this.applyResponse(res);
  },

  async undoChat() {
    const res = await api.patient.postChat({ act: 'undo' });
    this.applyResponse(res);
  },

  async submitSummary() {
    const res = await api.patient.postChat({ act: 'submit' });
    this.applyResponse(res);
    wx.showToast({ title: '已提交给负责团队', icon: 'success' });
  },

  async pickOption(e) {
    const value = e.currentTarget.dataset.v;
    const res = await api.patient.postChat({ act: 'opt', value });
    this.applyResponse(res);
  },

  pickMedState(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const st = e.currentTarget.dataset.st;
    const next = this.data.medDraft.slice();
    if (next[idx]) next[idx].st = st;
    this.setData({ medDraft: next });
  },

  async confirmMeds() {
    const res = await api.patient.postChat({ act: 'meds', meds: this.data.medDraft });
    this.applyResponse(res);
  },

  onPhotoInput(e) {
    const { id, field } = e.currentTarget.dataset;
    const next = { ...this.data.photoDrafts };
    next[id] = { ...(next[id] || {}), [field]: e.detail.value };
    this.setData({ photoDrafts: next });
  },

  async confirmPhoto(e) {
    const id = e.currentTarget.dataset.id;
    const med = this.data.photoDrafts[id] || {};
    if (!med.name) {
      wx.showToast({ title: '请填写药名', icon: 'none' });
      return;
    }
    const res = await api.patient.postChat({ act: 'photoOk', msgId: id, med });
    this.applyResponse(res);
    wx.showToast({ title: '已加入实际在吃药物', icon: 'success' });
  },

  async cancelPhoto(e) {
    const id = e.currentTarget.dataset.id;
    const res = await api.patient.postChat({ act: 'photoCancel', msgId: id });
    this.applyResponse(res);
  },

  call120() {
    wx.makePhoneCall({ phoneNumber: '120' });
  },

  openEmergencyGuide(e) {
    const aid = e.currentTarget.dataset.aid;
    ui.openResultGuide({ aid, guideOnly: true });
  },

  onInput(e) {
    this.setData({ inputText: e.detail.value });
  },

  async tapVoice() {
    wx.showToast({ title: '正在识别语音（模拟）…', icon: 'none' });
    const res = await api.patient.postChat({ act: 'voiceSample' });
    if (res.chat && res.chat.voiceText) {
      this.setData({ inputText: res.chat.voiceText });
    }
  },

  async tapPhoto() {
    const res = await api.patient.postChat({ act: 'photo' });
    this.applyResponse(res);
  },

  async sendText() {
    const text = String(this.data.inputText || '').trim();
    if (!text) {
      wx.showToast({ title: '请先输入内容', icon: 'none' });
      return;
    }
    this.setData({ inputText: '' });
    const res = await api.patient.postChat({ act: 'send', text });
    this.applyResponse(res);
  },
});
