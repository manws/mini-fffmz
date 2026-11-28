const api = require('../../../api/index');
const session = require('../../../utils/session');

const TABS = ['全部', '进行中', '超窗', '暂时无法完成', 'D90评价'];
const METHODS = ['电话', '门诊', '微信', '家属代答'];
const UNABLE_REASONS = ['连续3次电话未接通', '患者外地住院无法配合', '设备损坏待更换', '患者申请推迟'];

Page({
  data: {
    data: null,
    tabs: TABS,
    tab: '全部',
    sheet: null, // 'entry' | 'unable'
    curTask: null,
    methods: METHODS,
    methodIdx: 0,
    answererIdx: 0,
    minutes: '10',
    summary: '',
    unableReasons: UNABLE_REASONS,
    reasonIdx: 0,
  },

  onShow() {
    if (!session.guard('doctor')) return;
    this.load();
  },

  async load() {
    const res = await api.doctor.follow({ filter: this.data.tab });
    this.setData({ data: res });
  },

  pickTab(e) {
    this.setData({ tab: e.currentTarget.dataset.v }, () => this.load());
  },

  goPatient(e) {
    wx.navigateTo({ url: `/pages/doctor/patient/index?id=${e.currentTarget.dataset.pid}` });
  },

  goEvalCard(e) {
    wx.navigateTo({ url: `/pages/doctor/evalcard/index?id=${e.currentTarget.dataset.id}` });
  },

  openSheet(e) {
    const { s, idx } = e.currentTarget.dataset;
    const t = (this.data.data.tasks || [])[idx];
    if (!t) return;
    this.setData({ sheet: s, curTask: t, summary: '', answererIdx: 0 });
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
    const d = this.data;
    if (!d.curTask) return;
    if (d.sheet === 'entry') {
      if (!d.summary.trim()) return wx.showToast({ title: '请填写随访摘要', icon: 'none' });
      const ans = (d.curTask.answererOpts && d.curTask.answererOpts[d.answererIdx]) || '患者本人';
      await api.doctor.followAction({
        taskId: d.curTask.id,
        act: 'entry',
        method: d.methods[d.methodIdx],
        answerer: ans,
        minutes: Number(d.minutes) || 10,
        summary: d.summary,
      });
    } else {
      await api.doctor.followAction({
        taskId: d.curTask.id,
        act: 'unable',
        reason: d.unableReasons[d.reasonIdx],
        note: d.summary,
      });
    }
    this.setData({ sheet: null, curTask: null });
    wx.showToast({ title: '已保存', icon: 'success' });
    this.load();
  },
});
