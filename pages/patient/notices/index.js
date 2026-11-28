const api = require('../../../api/index');
const session = require('../../../utils/session');

Page({
  data: {
    data: null,
    unreadCount: 0,
  },

  onShow() {
    if (!session.guard('patient')) return;
    this.load();
  },

  async load() {
    const res = await api.patient.getNotices();
    const unreadCount = (res.list || []).filter(n => !n.read).length;
    this.setData({ data: res, unreadCount });
  },

  async markAll() {
    await api.patient.readNotices();
    wx.showToast({ title: '已全部标为已读', icon: 'success' });
    this.load();
  },

  async tapNotice(e) {
    const { id, read } = e.currentTarget.dataset;
    if (!read) {
      await api.patient.readNotices(id);
      this.load();
    }
  },
});
