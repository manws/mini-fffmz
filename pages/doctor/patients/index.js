const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');
const { icon } = require('../../../utils/icons');

Page({
  data: {
    data: null,
    status: '全部',
    keyword: '',
    icoSearch: icon('search', '#64748D', 2),
  },

  onShow() {
    if (!session.guard('doctor')) return;
    this.load();
  },

  async load() {
    const res = await api.doctor.patients({ status: this.data.status, keyword: this.data.keyword });
    (res.list || []).forEach(p => {
      p.statusChip = ui.chipClass(p.statusText);
    });
    this.setData({ data: res });
  },

  onSearch(e) {
    this.setData({ keyword: e.detail.value }, () => this.load());
  },

  clearSearch() {
    this.setData({ keyword: '' }, () => this.load());
  },

  pickStatus(e) {
    this.setData({ status: e.currentTarget.dataset.v }, () => this.load());
  },

  tapPatient(e) {
    const { id, raw } = e.currentTarget.dataset;
    if (raw === '待确认') {
      wx.navigateTo({ url: `/pages/doctor/enroll/index?id=${id}` });
    } else {
      wx.navigateTo({ url: `/pages/doctor/patient/index?id=${id}` });
    }
  },

  goEnrollDirect(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/doctor/enroll/index?id=${id}` });
  },
});
