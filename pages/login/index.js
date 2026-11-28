const api = require('../../api/index');
const session = require('../../utils/session');
const { icon } = require('../../utils/icons');

Page({
  data: {
    statusBarHeight: 20,
    role: 'patient',
    users: [],
    staff: [],
    selectedKey: '王丽',
    selectedDesc: '王建国的女儿、刘秀英的儿媳（同时照护两位患者）',
    phone: '13800138001',
    password: '123456',
    loading: false,
    icoBrandPatient: icon('shield', '#FFFFFF', 2),
    icoBrandDoctor: icon('stethoscope', '#FFFFFF', 2),
    icoRolePatOn: icon('bp', '#0F766E', 2),
    icoRolePatOff: icon('bp', '#64748D', 1.85),
    icoRoleDocOn: icon('stethoscope', '#0D253D', 2),
    icoRoleDocOff: icon('stethoscope', '#64748D', 1.85),
  },

  onLoad() {
    const app = getApp();
    this.setData({ statusBarHeight: (app && app.globalData && app.globalData.statusBarHeight) || 20 });
    this.loadAccounts();
  },

  onShow() {
    const current = session.get();
    if (current && current.token) {
      wx.reLaunch({ url: session.homeOf(current) });
    }
  },

  async loadAccounts() {
    try {
      const res = await api.auth.accounts();
      const users = res.users || [];
      const staff = res.staff || [];
      const first = users[0];
      this.setData({
        users,
        staff,
        selectedKey: first ? first.user : '王丽',
        selectedDesc: first ? first.desc : '',
        phone: first ? first.phone : '13800138001',
      });
    } catch (e) {}
  },

  pickRole(e) {
    const role = e.currentTarget.dataset.role;
    if (role === this.data.role) return;
    if (role === 'patient') {
      const first = this.data.users[0] || { user: '王丽', phone: '13800138001', desc: '' };
      this.setData({
        role: 'patient',
        selectedKey: first.user,
        selectedDesc: first.desc,
        phone: first.phone,
        password: '123456',
      });
    } else {
      const first = this.data.staff[0] || { name: '张医生', phone: '13900139001', desc: '' };
      this.setData({
        role: 'doctor',
        selectedKey: first.name,
        selectedDesc: first.desc,
        phone: first.phone,
        password: '123456',
      });
    }
  },

  pickPersona(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (this.data.role === 'patient') {
      const u = this.data.users[idx];
      if (!u) return;
      this.setData({ selectedKey: u.user, selectedDesc: u.desc, phone: u.phone, password: '123456' });
    } else {
      const s = this.data.staff[idx];
      if (!s) return;
      this.setData({ selectedKey: s.name, selectedDesc: s.desc, phone: s.phone, password: '123456' });
    }
  },

  onPhone(e) {
    this.setData({ phone: e.detail.value });
  },

  onPassword(e) {
    this.setData({ password: e.detail.value });
  },

  clearPhone() {
    this.setData({ phone: '' });
  },

  clearPassword() {
    this.setData({ password: '' });
  },

  async submit() {
    if (this.data.loading) return;
    if (!this.data.phone) {
      wx.showToast({ title: '请输入手机号', icon: 'none' });
      return;
    }
    if (!this.data.password) {
      wx.showToast({ title: '请输入密码', icon: 'none' });
      return;
    }
    this.setData({ loading: true });
    try {
      const res = await api.auth.login({
        role: this.data.role,
        phone: this.data.phone,
        password: this.data.password,
      });
      const saved = {
        token: res.token,
        role: res.userInfo.role,
        user: res.userInfo,
      };
      session.save(saved);
      wx.reLaunch({ url: session.homeOf(saved) });
    } catch (e) {
      this.setData({ loading: false });
    }
  },

  resetDemo() {
    wx.showModal({
      title: '重置演示数据',
      content: '将把所有患者、随访任务、异常与评价数据恢复为初始状态，确定吗？',
      success: async res => {
        if (!res.confirm) return;
        await api.demo.reset();
        wx.showToast({ title: '已恢复初始数据', icon: 'success' });
      },
    });
  },
});
