const api = require('../../../api/index');
const session = require('../../../utils/session');

const TASK_TABS = ['我的', '团队', '超窗'];
const CONTACT_METHODS = ['电话', '门诊当面', '微信/消息', '家属转达'];
const CONTACT_RESULTS = ['已联系', '家属代接', '无法联系'];
const PROG_STATES = ['进行中', '已完成', '暂时无法完成'];

Page({
  data: {
    data: null,
    taskTabs: TASK_TABS,
    taskTab: '我的',
    sheet: null, // 'transfer' | 'contact' | 'progress'
    curTask: null,
    toIdx: 0,
    note: '',
    minutes: '5',
    contactMethods: CONTACT_METHODS,
    methodIdx: 0,
    contactResults: CONTACT_RESULTS,
    resultIdx: 0,
    progStates: PROG_STATES,
    progIdx: 1,
  },

  onShow() {
    if (!session.guard('doctor')) return;
    this.load();
  },

  async load() {
    const res = await api.doctor.workbench({ taskTab: this.data.taskTab });
    this.setData({ data: res, taskTab: res.taskTab || this.data.taskTab });
  },

  pickTaskTab(e) {
    this.setData({ taskTab: e.currentTarget.dataset.v }, () => this.load());
  },

  goAlertsByLevel(e) {
    const lv = e.currentTarget.dataset.lv;
    wx.reLaunch({ url: `/pages/doctor/alerts/index?level=${encodeURIComponent(lv)}` });
  },

  goAlertDetail(e) {
    wx.navigateTo({ url: `/pages/doctor/alert/index?id=${e.currentTarget.dataset.id}` });
  },

  tapReminder(e) {
    const { page, pid, tab } = e.currentTarget.dataset;
    if (page === 'enroll') {
      wx.navigateTo({ url: `/pages/doctor/enroll/index?id=${pid}` });
    } else if (page === 'evalcard') {
      wx.navigateTo({ url: `/pages/doctor/evalcard/index?id=${pid}` });
    } else {
      wx.navigateTo({ url: `/pages/doctor/patient/index?id=${pid}&tab=${encodeURIComponent(tab || '总览')}` });
    }
  },

  goPatient(e) {
    const pid = e.currentTarget.dataset.pid;
    wx.navigateTo({ url: `/pages/doctor/patient/index?id=${pid}` });
  },

  async claimTask(e) {
    const { pid, tid } = e.currentTarget.dataset;
    await api.doctor.taskAction({ act: 'claim', pid, taskId: tid });
    wx.showToast({ title: '已领取任务', icon: 'success' });
    this.load();
  },

  openTaskSheet(e) {
    const { s, idx } = e.currentTarget.dataset;
    const t = (this.data.data.tasks || [])[idx];
    if (!t) return;
    this.setData({
      sheet: s,
      curTask: t,
      toIdx: 0,
      note: '',
      minutes: '5',
      methodIdx: 0,
      resultIdx: 0,
      progIdx: 1,
    });
  },

  closeSheet() {
    this.setData({ sheet: null, curTask: null });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) });
  },

  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  async submitSheet() {
    const { sheet, curTask, data, toIdx, note, minutes, contactMethods, methodIdx, contactResults, resultIdx, progStates, progIdx } = this.data;
    if (!curTask) return;
    if (sheet === 'transfer') {
      const to = (data.staffList[toIdx] && data.staffList[toIdx].name) || '李同学';
      await api.doctor.taskAction({ act: 'transfer', pid: curTask.pid, taskId: curTask.id, to, note });
    } else if (sheet === 'contact') {
      await api.doctor.taskAction({
        act: 'contact',
        pid: curTask.pid,
        taskId: curTask.id,
        method: contactMethods[methodIdx],
        minutes: Number(minutes) || 5,
        result: contactResults[resultIdx],
        note,
      });
    } else if (sheet === 'progress') {
      await api.doctor.taskAction({
        act: 'progress',
        pid: curTask.pid,
        taskId: curTask.id,
        state: progStates[progIdx],
        reason: note || '暂时无法联系',
        note,
      });
    }
    this.setData({ sheet: null, curTask: null });
    wx.showToast({ title: '已更新', icon: 'success' });
    this.load();
  },
});
