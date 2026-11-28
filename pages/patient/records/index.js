const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

const TABS = ['血压', '血糖/体重', '检验报告', '用药', '连续记录'];

Page({
  data: {
    tabs: TABS,
    tab: '血压',
    data: null,
    chartBars: [],
    missingDaysCount: 0,
    selectedDay: null,
  },

  onShow() {
    if (!session.guard('patient')) return;
    this.load();
  },

  async load() {
    const res = await api.patient.getRecords();
    let chartBars = [];
    let missingDaysCount = 0;
    if (res.series && res.series.labels) {
      missingDaysCount = (res.series.missing || []).length;
      const len = res.series.labels.length;
      const start = Math.max(0, len - 14);
      chartBars = res.series.labels.slice(start).map((lb, idx) => {
        const realIdx = start + idx;
        const s = res.series.sbp[realIdx];
        const d = res.series.dbp[realIdx];
        return {
          label: lb,
          date: res.series.dates ? res.series.dates[realIdx] : '',
          sbp: s,
          dbp: d,
          sPct: s ? Math.min(100, Math.max(15, Math.round(((s - 70) / 130) * 100))) : 0,
          dPct: d ? Math.min(100, Math.max(10, Math.round(((d - 40) / 130) * 100))) : 0,
          isMissing: (res.series.missing || []).includes(realIdx),
        };
      });
    }
    if (res.blockCard) {
      res.blockCard.chip = ui.chipClass(res.blockCard.status);
    }
    this.setData({ data: res, chartBars, missingDaysCount });
  },

  pickTab(e) {
    this.setData({ tab: e.currentTarget.dataset.v });
  },

  goAdd() {
    const map = { 血压: 'bp', '血糖/体重': 'glucose', 检验报告: 'report', 用药: 'med', 连续记录: 'visit' };
    wx.navigateTo({ url: `/pages/patient/measure/index?cat=${map[this.data.tab] || 'bp'}` });
  },

  goMeasureCat(e) {
    const cat = e.currentTarget.dataset.cat;
    wx.navigateTo({ url: `/pages/patient/measure/index?cat=${cat}` });
  },

  goPlan() {
    wx.navigateTo({ url: '/pages/patient/plan/index' });
  },

  openDayDetail(e) {
    const date = e.currentTarget.dataset.date;
    const found = ((this.data.data && this.data.data.bpDays) || []).find(d => d.date === date);
    if (found) this.setData({ selectedDay: found });
  },

  closeDayDetail() {
    this.setData({ selectedDay: null });
  },
});
