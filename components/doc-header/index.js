const api = require('../../api/index');
const session = require('../../utils/session');
const { icon } = require('../../utils/icons');

Component({
  properties: {
    staff: { type: String, value: '' },
    staffRole: { type: String, value: '' },
    staffList: { type: Array, value: [] },
    subtitle: { type: String, value: '卒中防复发管理团队端' },
  },
  data: {
    open: false,
    icoDoc: icon('stethoscope', '#1D4ED8', 2),
  },
  methods: {
    openSheet() {
      this.setData({ open: true });
    },
    closeSheet() {
      this.setData({ open: false });
    },
    async pickStaff(e) {
      const name = e.currentTarget.dataset.name;
      const res = await api.doctor.switchStaff(name);
      if (res && res.userInfo) {
        session.patch({ user: res.userInfo });
      }
      this.setData({ open: false });
      wx.showToast({ title: `已切换为 ${name}`, icon: 'none' });
      this.triggerEvent('changed');
    },
    resetDemo() {
      wx.showModal({
        title: '重置演示数据',
        content: '恢复全部 12 位患者、预警、计划和评价初始数据？',
        success: async m => {
          if (!m.confirm) return;
          await api.demo.reset();
          this.setData({ open: false });
          wx.showToast({ title: '已重置演示数据', icon: 'success' });
          this.triggerEvent('changed');
        },
      });
    },
    logout() {
      session.logout();
    },
  },
});
