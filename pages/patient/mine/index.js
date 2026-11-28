const api = require('../../../api/index');
const session = require('../../../utils/session');

const RELS = ['配偶', '子女', '女儿', '儿子', '儿媳', '其他亲属'];
const FREQS = ['每次提醒', '每日汇总', '仅重要提醒'];
const DNDS = ['无', '22:00-07:00', '21:00-08:00', '12:00-14:00'];
const PERM_OPTS = ['查看', '代填', '提醒'];

Page({
  data: {
    data: null,
    rels: RELS,
    relIdx: 1,
    freqs: FREQS,
    dnds: DNDS,
    permOpts: PERM_OPTS,
    receiverOpts: [],
    cgPerms: ['查看', '代填', '提醒'],
    sheet: null, // 'invite' | 'status' | 'identity'
    cgName: '',
    reqKind: '申请暂停',
    reqReason: '',
    reqUntil: '',
  },

  onShow() {
    if (!session.guard('patient')) return;
    this.load();
  },

  async load() {
    const res = await api.patient.getMine();
    let receiverOpts = ['患者本人'];
    if (res.patient && res.patient.caregivers) {
      const validCgs = res.patient.caregivers
        .filter(c => c.status === '有效')
        .map(c => `${c.name}（${c.relation}）`);
      receiverOpts = ['患者本人', ...validCgs];
    }
    this.setData({ data: res, receiverOpts });
  },

  openSheet(e) {
    const s = e.currentTarget.dataset.s;
    const reqKind = e.currentTarget.dataset.req || '申请暂停';
    this.setData({
      sheet: s,
      reqKind,
      cgName: '',
      cgPerms: ['查看', '代填', '提醒'],
      reqReason: '',
      reqUntil: '',
    });
  },

  closeSheet() {
    this.setData({ sheet: null });
  },

  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  onRelChange(e) {
    this.setData({ relIdx: Number(e.detail.value) });
  },

  toggleCgPerm(e) {
    const v = e.currentTarget.dataset.v;
    const list = this.data.cgPerms.slice();
    const idx = list.indexOf(v);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(v);
    this.setData({ cgPerms: list.length ? list : ['查看'] });
  },

  async switchPatient(e) {
    const id = e.currentTarget.dataset.id;
    const res = await api.patient.switchPatient(id);
    if (res.draftCount > 0) {
      wx.showToast({ title: `已切换至${res.name}（草稿按患者隔离保存）`, icon: 'none' });
    } else {
      wx.showToast({ title: `已切换至 ${res.name}`, icon: 'success' });
    }
    this.load();
  },

  async switchIdentity(e) {
    const user = e.currentTarget.dataset.user;
    const res = await api.patient.switchIdentity(user);
    if (res.userInfo) session.patch({ user: res.userInfo });
    this.setData({ sheet: null });
    wx.showToast({ title: `已切换为：${user}`, icon: 'none' });
    this.load();
  },

  goEnroll() {
    wx.navigateTo({ url: '/pages/patient/enroll/index' });
  },

  goPlan() {
    wx.navigateTo({ url: '/pages/patient/plan/index' });
  },

  goTeaching() {
    wx.navigateTo({ url: '/pages/patient/measure/index?cat=bp&teaching=1' });
  },

  goHelp(e) {
    const t = e.currentTarget.dataset.t || '';
    wx.navigateTo({ url: `/pages/patient/help/index?type=${encodeURIComponent(t)}` });
  },

  goNotices() {
    wx.navigateTo({ url: '/pages/patient/notices/index' });
  },

  async submitInvite() {
    if (!this.data.cgName.trim()) {
      wx.showToast({ title: '请填写照护者姓名', icon: 'none' });
      return;
    }
    await api.patient.manageCaregiver({
      act: 'invite',
      name: this.data.cgName.trim(),
      relation: this.data.rels[this.data.relIdx],
      perms: this.data.cgPerms,
    });
    this.setData({ sheet: null });
    wx.showToast({ title: '已发起邀请', icon: 'success' });
    this.load();
  },

  async approveCg(e) {
    const cgid = e.currentTarget.dataset.cgid;
    await api.patient.manageCaregiver({ act: 'approve', cgId: cgid });
    wx.showToast({ title: '已确认生效', icon: 'success' });
    this.load();
  },

  removeCg(e) {
    const { cgid, name } = e.currentTarget.dataset;
    wx.showModal({
      title: '解除照护关系',
      content: `确定解除 ${name} 的照护关系吗？解除后对方将立即无法查看或代填该档案。`,
      confirmColor: '#dc2626',
      success: async m => {
        if (!m.confirm) return;
        await api.patient.manageCaregiver({ act: 'remove', cgId: cgid });
        wx.showToast({ title: '已解除权限', icon: 'none' });
        this.load();
      },
    });
  },

  async toggleElder() {
    await api.patient.updatePrefs({ elder: !this.data.data.top.elder });
    this.load();
  },

  async toggleVoice() {
    await api.patient.updatePrefs({ voice: !this.data.data.top.voice });
    this.load();
  },

  async toggleNotify() {
    const cur = this.data.data.patient && this.data.data.patient.notify && this.data.data.patient.notify.enabled;
    await api.patient.updatePrefs({ notifyEnabled: !cur });
    this.load();
  },

  async toggleReceiver(e) {
    const v = e.currentTarget.dataset.v;
    const curList = ((this.data.data.patient && this.data.data.patient.notify && this.data.data.patient.notify.receivers) || ['患者本人']).slice();
    const idx = curList.indexOf(v);
    if (idx >= 0) curList.splice(idx, 1);
    else curList.push(v);
    const next = curList.length ? curList : ['患者本人'];
    await api.patient.updatePrefs({ receivers: next });
    wx.showToast({ title: '接收人已更新', icon: 'none' });
    this.load();
  },

  async onFreqChange(e) {
    const freq = this.data.freqs[Number(e.detail.value)];
    await api.patient.updatePrefs({ freq });
    wx.showToast({ title: '提醒频次已保存', icon: 'none' });
    this.load();
  },

  async onDndChange(e) {
    const dnd = this.data.dnds[Number(e.detail.value)];
    await api.patient.updatePrefs({ dnd });
    wx.showToast({ title: '免打扰时段已保存', icon: 'none' });
    this.load();
  },

  async submitStatusReq() {
    if (!this.data.reqReason.trim()) {
      wx.showToast({ title: '请填写申请原因', icon: 'none' });
      return;
    }
    await api.patient.submitStatusRequest({
      kind: this.data.reqKind,
      reason: this.data.reqReason.trim(),
      until: this.data.reqUntil,
    });
    this.setData({ sheet: null });
    wx.showToast({ title: '已提交负责团队确认', icon: 'success' });
    this.load();
  },

  resetDemo() {
    wx.showModal({
      title: '重置演示数据',
      content: '恢复全部患者、预警、计划和对话初始状态？',
      success: async m => {
        if (!m.confirm) return;
        await api.demo.reset();
        wx.showToast({ title: '演示数据已重置', icon: 'success' });
        this.load();
      },
    });
  },

  logout() {
    session.logout();
  },
});
