const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

const STATUS_TABS = ['未完成', '处理完成', '全部'];

Page({
  data: {
    data: null,
    statusTabs: STATUS_TABS,
    statusTab: '未完成',
    level: '',
  },

  onLoad(options = {}) {
    if (options.level) {
      this.setData({ level: decodeURIComponent(options.level) });
    }
  },

  onShow() {
    if (!session.guard('doctor')) return;
    this.load();
  },

  async load() {
    const res = await api.doctor.alerts({
      status: this.data.statusTab,
      level: this.data.level || '全部',
    });
    (res.list || []).forEach(a => {
      a.lvCls = ui.levelClass(a.level);
      a.stChip = ui.chipClass(a.status);
    });
    this.setData({ data: res });
  },

  pickLevel(e) {
    const lv = e.currentTarget.dataset.lv;
    this.setData({ level: this.data.level === lv ? '' : lv }, () => this.load());
  },

  clearLevel() {
    this.setData({ level: '' }, () => this.load());
  },

  pickStatusTab(e) {
    this.setData({ statusTab: e.currentTarget.dataset.v }, () => this.load());
  },

  openAlert(e) {
    wx.navigateTo({ url: `/pages/doctor/alert/index?id=${e.currentTarget.dataset.id}` });
  },
});
