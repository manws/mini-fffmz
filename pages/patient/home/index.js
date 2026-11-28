const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');
const { icon } = require('../../../utils/icons');

const UNABLE_REASONS = ['不会操作', '缺设备', '药物未购得', '无法就诊', '报告未取得', '身体不适', '其他'];
const REPLY_QUICKS = ['已理解', '已执行', '需要帮助'];
const SUBMIT_CATS = [
  { k: 'bp', label: '家庭血压', sub: '早晚各测2遍', tone: 'cat-teal', ico: icon('bp', '#0F766E', 2) },
  { k: 'glucose', label: '血糖监测', sub: '空腹或餐后', tone: 'cat-amber', ico: icon('glucose', '#B45309', 2) },
  { k: 'weight', label: '晨起体重', sub: '自动换算kg', tone: 'cat-indigo', ico: icon('weight', '#1D4ED8', 2) },
  { k: 'report', label: '检验报告', sub: '拍照识别核对', tone: 'cat-blue', ico: icon('report', '#0369A1', 2) },
  { k: 'med', label: '处方药盒', sub: '核对在服药物', tone: 'cat-emerald', ico: icon('med', '#047857', 2) },
  { k: 'visit', label: '就诊住院', sub: '门诊急诊记录', tone: 'cat-slate', ico: icon('visit', '#334155', 2) },
];

Page({
  data: {
    loading: true,
    home: null,
    submitCats: SUBMIT_CATS,
    unableReasons: UNABLE_REASONS,
    replyQuicks: REPLY_QUICKS,
    sheetType: '',
    activeTask: null,
    unableReason: '不会操作',
    unableNote: '',
    replyQuick: '',
    replyAnswer: '',
    icoUrgent: icon('urgent', '#B91C1C', 2.1),
    icoHelp: icon('help', '#1E40AF', 2.1),
    icoBell: icon('bell', '#273951', 2),
    icoSpeaker: icon('speaker', '#0F766E', 2),
  },

  onShow() {
    if (!session.guard('patient')) return;
    this.load();
  },

  async load() {
    try {
      const data = await api.patient.home();
      if (data.openAlerts) {
        data.openAlerts = data.openAlerts.map(a => ({
          ...a,
          lvClass: ui.levelClass(a.level),
          stChip: ui.chipClass(a.status),
        }));
      }
      if (data.todayTasks) {
        data.todayTasks = data.todayTasks.map(t => ({
          ...t,
          stChip: ui.chipClass(t.status),
          btnText: t.type === '医生补问' ? '回复医生' : t.type === '复查与报告' ? '查看进度' : '去完成',
        }));
      }
      if (data.targetsCard) {
        data.targetsCard.homeChip = ui.chipClass(data.targetsCard.homeStatus);
        data.targetsCard.officeChip = ui.chipClass(data.targetsCard.officeStatus);
        data.targetsCard.ldlChip = ui.chipClass(data.targetsCard.ldlStatus);
        data.targetsCard.hba1cChip = ui.chipClass(data.targetsCard.hba1cStatus);
      }
      this.setData({ loading: false, home: data });
    } catch (e) {
      this.setData({ loading: false });
    }
  },

  openPatientSheet() {
    if (!this.data.home || (this.data.home.managedPatients || []).length <= 1) return;
    this.setData({ sheetType: 'patientSwitch' });
  },

  closeSheet() {
    this.setData({ sheetType: '', activeTask: null });
  },

  async selectPatient(e) {
    const pid = e.currentTarget.dataset.id;
    await api.patient.switchPatient(pid);
    this.closeSheet();
    this.load();
  },

  async selectDemoUser(e) {
    const user = e.currentTarget.dataset.user;
    const res = await api.patient.switchIdentity(user);
    session.patch({ user: res.userInfo });
    this.closeSheet();
    wx.showToast({ title: `已切换为 ${user}`, icon: 'none' });
    this.load();
  },

  async toggleElder() {
    const next = !(this.data.home && this.data.home.elder);
    await api.patient.updatePrefs({ elder: next });
    this.load();
  },

  goNotices() {
    wx.navigateTo({ url: '/pages/patient/notices/index' });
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

  goPlan() {
    wx.navigateTo({ url: '/pages/patient/plan/index' });
  },

  goBaselineChat() {
    wx.reLaunch({ url: '/pages/patient/ai/index?startKey=baseline' });
  },

  openTeachingSheet() {
    const list = (this.data.home && this.data.home.todayTasks) || [];
    const t = list.find(x => x.type === '使用教学') || null;
    this.setData({ sheetType: 'teaching', activeTask: t });
  },

  startDemoBP() {
    this.closeSheet();
    wx.navigateTo({ url: '/pages/patient/measure/index?cat=bp&teaching=1' });
  },

  async finishTeaching() {
    const t = this.data.activeTask;
    await api.patient.taskAction({ act: 'finishTeaching', taskId: t ? t.id : '' });
    this.closeSheet();
    wx.showToast({ title: '使用教学已完成', icon: 'success' });
    this.load();
  },

  openAlertGuide(e) {
    const aid = e.currentTarget.dataset.id;
    ui.openResultGuide({ aid, guideOnly: true });
  },

  async retryDraft(e) {
    const id = e.currentTarget.dataset.id;
    const res = await api.patient.retryDraft(id);
    this.load();
    ui.openResultGuide(res);
  },

  async deleteDraft(e) {
    const id = e.currentTarget.dataset.id;
    await api.patient.deleteDraft(id);
    wx.showToast({ title: '已删除草稿', icon: 'none' });
    this.load();
  },

  speakTasks() {
    const list = (this.data.home && this.data.home.todayTasks) || [];
    const text = list.length
      ? `今天共有${list.length}项待完成：${list.map(t => t.title).join('；')}`
      : '今天的安排都完成了。';
    ui.speakText(text);
  },

  handleTaskGo(e) {
    const id = e.currentTarget.dataset.id;
    const list = (this.data.home && this.data.home.todayTasks) || [];
    const t = list.find(x => x.id === id);
    if (!t) return;
    if (t.type === '测量') {
      wx.navigateTo({ url: `/pages/patient/measure/index?cat=bp&taskId=${t.id}` });
    } else if (t.type === '简短随访') {
      wx.reLaunch({ url: `/pages/patient/ai/index?startKey=weekly&taskId=${t.id}` });
    } else if (t.type === '节点随访') {
      this.setData({ sheetType: 'node', activeTask: t });
    } else if (t.type === '复查与报告') {
      this.setData({ sheetType: 'recheck', activeTask: t });
    } else if (t.type === '使用教学') {
      this.setData({ sheetType: 'teaching', activeTask: t });
    } else if (t.type === '医生补问') {
      this.setData({ sheetType: 'reply', activeTask: t, replyQuick: '', replyAnswer: '' });
    }
  },

  openUnableSheet(e) {
    const id = e.currentTarget.dataset.id;
    const list = (this.data.home && this.data.home.todayTasks) || [];
    const t = list.find(x => x.id === id);
    if (!t) return;
    this.setData({ sheetType: 'unable', activeTask: t, unableReason: '不会操作', unableNote: '' });
  },

  pickUnableReason(e) {
    this.setData({ unableReason: e.currentTarget.dataset.v });
  },

  onUnableNote(e) {
    this.setData({ unableNote: e.detail.value });
  },

  async submitUnable() {
    const t = this.data.activeTask;
    if (!t) return;
    const res = await api.patient.taskAction({
      act: 'unable',
      taskId: t.id,
      reason: this.data.unableReason,
      note: this.data.unableNote,
    });
    this.closeSheet();
    wx.showToast({ title: '已记录原因，团队会跟进', icon: 'none' });
    await this.load();
    if (res.openSymptom) {
      wx.navigateTo({ url: '/pages/patient/discomfort/index' });
    }
  },

  nodeToAi() {
    const t = this.data.activeTask;
    this.closeSheet();
    wx.reLaunch({ url: `/pages/patient/ai/index?startKey=weekly&taskId=${t ? t.id : ''}` });
  },

  nodeToExp() {
    const t = this.data.activeTask;
    this.closeSheet();
    wx.reLaunch({ url: `/pages/patient/ai/index?startKey=experience&taskId=${t ? t.id : ''}` });
  },

  nodeToReport() {
    const t = this.data.activeTask;
    this.closeSheet();
    wx.navigateTo({ url: `/pages/patient/measure/index?cat=report&item=${encodeURIComponent((t && t.item) || '')}` });
  },

  nodeToBP() {
    this.closeSheet();
    wx.navigateTo({ url: '/pages/patient/measure/index?cat=bp' });
  },

  async nodeBookVisit() {
    const t = this.data.activeTask;
    if (!t) return;
    await api.patient.taskAction({ act: 'bookNodeVisit', taskId: t.id });
    this.closeSheet();
    wx.showToast({ title: '已提交门诊补访预约', icon: 'success' });
    this.load();
  },

  async markRecheck(e) {
    const txt = e.currentTarget.dataset.v;
    const t = this.data.activeTask;
    if (!t) return;
    await api.patient.taskAction({ act: 'recheckMark', taskId: t.id, statusText: txt });
    this.closeSheet();
    wx.showToast({ title: `已记录：${txt}`, icon: 'success' });
    this.load();
  },

  pickReplyQuick(e) {
    this.setData({ replyQuick: e.currentTarget.dataset.v });
  },

  onUnableInput(e) {
    this.setData({ unableNote: e.detail.value });
  },

  onReplyAnswer(e) {
    this.setData({ replyAnswer: e.detail.value });
  },

  async submitReply() {
    const t = this.data.activeTask;
    if (!t) return;
    const res = await api.patient.taskAction({
      act: 'replyDoctor',
      taskId: t.id,
      quick: this.data.replyQuick,
      answer: this.data.replyAnswer,
    });
    this.closeSheet();
    await this.load();
    if (res.aid) {
      ui.openResultGuide({
        title: '已回复医生',
        success: '回复中提到警示症状，请按下方指引行动',
        aid: res.aid,
      });
    } else {
      wx.showToast({ title: '已回复，医生会查看', icon: 'success' });
    }
  },

  goMeasureCat(e) {
    const cat = e.currentTarget.dataset.k;
    wx.navigateTo({ url: `/pages/patient/measure/index?cat=${cat}` });
  },
});
