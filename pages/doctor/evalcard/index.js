const api = require('../../../api/index');
const session = require('../../../utils/session');

const NEXT_PLANS = ['继续本门诊管理', '转常规门诊', '转社区随访', '结束管理'];
const STATUS_OPTS = ['暂停', '恢复管理', '退出', '死亡'];

Page({
  data: {
    pid: '',
    data: null,
    doneCount: 0,
    sheet: null, // 'item' | 'done' | 'status'
    curItem: null,
    itemVal: '',
    itemSrc: 'D90门诊实测',
    itemDate: '2026-11-28',
    missingWhy: '',
    nextPlans: NEXT_PLANS,
    nextIdx: 0,
    statusOpts: STATUS_OPTS,
    statusIdx: 0,
    statusDate: '2026-11-28',
    statusReason: '',
  },

  onLoad(options = {}) {
    if (!session.guard('doctor')) return;
    this.setData({ pid: options.id || 'p4' }, () => this.load());
  },

  async load() {
    const res = await api.doctor.evalCard(this.data.pid);
    const doneCount = (res.items || []).filter(i => i.status === '已取得' || i.status === '不适用').length;
    this.setData({
      data: res,
      doneCount,
      itemDate: res.today || '2026-11-28',
      statusDate: res.today || '2026-11-28',
      missingWhy: res.patient.missingNote || '',
    });
  },

  openItem(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const it = this.data.data.items[idx];
    if (!it.applies) {
      wx.showToast({ title: '该项对当前患者不适用', icon: 'none' });
      return;
    }
    this.setData({
      sheet: 'item',
      curItem: it,
      itemVal: it.defaultVal || '',
      itemSrc: 'D90门诊实测',
      itemDate: this.data.data.today || '2026-11-28',
    });
  },

  pickOptVal(e) {
    this.setData({ itemVal: String(e.currentTarget.dataset.v) });
  },

  openSheet(e) {
    this.setData({ sheet: e.currentTarget.dataset.s });
  },

  closeSheet() {
    this.setData({ sheet: null, curItem: null });
  },

  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) });
  },

  async submitSheet() {
    const d = this.data;
    if (d.sheet === 'item' && d.curItem) {
      await api.doctor.evalCardAction({
        pid: d.pid,
        act: 'item',
        key: d.curItem.k,
        value: d.itemVal,
        valueDate: d.itemDate,
        src: d.itemSrc,
      });
    } else if (d.sheet === 'done') {
      await api.doctor.evalCardAction({
        pid: d.pid,
        act: 'done',
        why: d.missingWhy,
        next: d.nextPlans[d.nextIdx],
      });
    } else if (d.sheet === 'status') {
      if (!d.statusReason.trim()) return wx.showToast({ title: '请填写状态变更依据', icon: 'none' });
      await api.doctor.evalCardAction({
        pid: d.pid,
        act: 'status',
        to: d.statusOpts[d.statusIdx],
        date: d.statusDate,
        reason: d.statusReason,
      });
    }
    this.setData({ sheet: null, curItem: null });
    wx.showToast({ title: '已保存', icon: 'success' });
    this.load();
  },
});
