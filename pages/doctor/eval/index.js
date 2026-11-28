const api = require('../../../api/index');
const session = require('../../../utils/session');

const SEC_TABS = ['达标与变化', 'mRS与事件', '过程与体验', '权限与导出'];
const EXPORT_TABLE_NAMES = ['患者表', '纵向记录', '目标与计划', '任务与事件', '评价结果'];
const EXPORT_STAGES = ['全部', '管理中', '90天评价已完成', '暂停', '死亡', '已退出'];

Page({
  data: {
    data: null,
    secTabs: SEC_TABS,
    secTab: '达标与变化',

    staffIdx: 0,
    statusIdx: 0,
    calIdx: 0,
    layerIdx: 0,
    expRole: 'all',

    drillModal: null,
    exportTableOpts: EXPORT_TABLE_NAMES,
    selectedTables: EXPORT_TABLE_NAMES.slice(),
    exportStages: EXPORT_STAGES,
    exportStageIdx: 0,
    exportFrom: '',
    exportTo: '',
    includeName: false,
    exportResult: null,
    activeCsvIdx: 0,
  },

  onShow() {
    if (!session.guard('doctor')) return;
    this.load();
  },

  async load() {
    const d0 = this.data.data;
    const evalStaff = d0 ? d0.staffOpts[this.data.staffIdx] : '全部';
    const evalStatus = d0 ? d0.statusOpts[this.data.statusIdx] : '全部';
    const evalCal = d0 ? d0.cals[this.data.calIdx] : '入组固定目标';
    const evalLayer = d0 ? d0.layers[this.data.layerIdx] : '不分层';

    const res = await api.doctor.evalStats({
      evalStaff,
      evalStatus,
      evalCal,
      evalLayer,
    });
    this.setData({ data: res });
  },

  pickSecTab(e) {
    this.setData({ secTab: e.currentTarget.dataset.v });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) }, () => this.load());
  },

  pickExpRole(e) {
    this.setData({ expRole: e.currentTarget.dataset.v });
  },

  async openDrill(e) {
    const m = e.currentTarget.dataset.m;
    const evalCal = this.data.data.cals[this.data.calIdx];
    const res = await api.doctor.evalDrill({
      metricKey: m,
      evalCal,
    });
    this.setData({ drillModal: res });
  },

  closeDrill() {
    this.setData({ drillModal: null });
  },

  goPatient(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ drillModal: null });
    wx.navigateTo({ url: `/pages/doctor/patient/index?id=${id}` });
  },

  goEvalCard(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ drillModal: null });
    wx.navigateTo({ url: `/pages/doctor/evalcard/index?id=${id}` });
  },

  async toggleStaffPerm(e) {
    if (!this.data.data.perms.isPI) {
      wx.showToast({ title: '仅主PI（刘主任）可变更权限', icon: 'none' });
      return;
    }
    const { perm, staff } = e.currentTarget.dataset;
    await api.doctor.togglePerm(perm, staff);
    wx.showToast({ title: '权限已更新', icon: 'success' });
    this.load();
  },

  toggleExportTable(e) {
    const t = e.currentTarget.dataset.t;
    const list = this.data.selectedTables.slice();
    const idx = list.indexOf(t);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(t);
    this.setData({ selectedTables: list });
  },

  onExportStage(e) {
    this.setData({ exportStageIdx: Number(e.detail.value) });
  },

  onExportFrom(e) {
    this.setData({ exportFrom: e.detail.value });
  },

  onExportTo(e) {
    this.setData({ exportTo: e.detail.value });
  },

  clearExportDates() {
    this.setData({ exportFrom: '', exportTo: '' });
  },

  toggleIncludeName() {
    if (!this.data.data.perms.canIdentity) {
      wx.showToast({ title: '无未脱敏身份权限，仅支持去标识化导出', icon: 'none' });
      return;
    }
    this.setData({ includeName: !this.data.includeName });
  },

  async generateCsv() {
    if (!this.data.selectedTables.length) {
      wx.showToast({ title: '请至少勾选一张数据表', icon: 'none' });
      return;
    }
    const evalStaff = this.data.data.staffOpts[this.data.staffIdx];
    const evalStatus = this.data.data.statusOpts[this.data.statusIdx];
    const stage = this.data.exportStages[this.data.exportStageIdx];
    const res = await api.doctor.exportCsv({
      tables: this.data.selectedTables,
      includeName: this.data.includeName,
      staff: evalStaff,
      stage,
      evst: evalStatus,
      from: this.data.exportFrom,
      to: this.data.exportTo,
    });
    this.setData({ exportResult: res, activeCsvIdx: 0 });
    wx.showToast({ title: `已生成${res.files.length}表共${res.totalRows}行`, icon: 'success' });
    this.load();
  },

  pickCsvTab(e) {
    this.setData({ activeCsvIdx: Number(e.currentTarget.dataset.idx) });
  },

  copyCsv() {
    const f = this.data.exportResult && this.data.exportResult.files[this.data.activeCsvIdx];
    if (!f) return;
    wx.setClipboardData({
      data: f.csv,
      success() {
        wx.showToast({ title: `${f.tableName} CSV 已复制`, icon: 'success' });
      },
    });
  },
});
