const api = require('../../../api/index');
const session = require('../../../utils/session');

const KINDS = [
  '看不清文字',
  '不会操作',
  '设备故障/没有血压计',
  '不会上传照片',
  '看不懂报告或目标',
  '请人代填',
  '请团队联系',
];
const TOPICS = ['操作问题', '方案疑问', '复查安排', '身体情况补充', '暂停或退出咨询'];
const SLOTS = ['上午 09:00-11:30', '下午 14:00-17:00', '傍晚 18:00-20:00', '尽快联系'];

Page({
  data: {
    mine: null,
    kinds: KINDS,
    kind: '不会操作',
    topics: TOPICS,
    topicIdx: 0,
    slots: SLOTS,
    slotIdx: 0,
    who: '工作人员电话代填',
    note: '',
    submitting: false,
  },

  async onLoad(options = {}) {
    if (!session.guard('patient')) return;
    const mine = await api.patient.getMine();
    let initKind = options.type ? decodeURIComponent(options.type) : '不会操作';
    if (initKind === '请工作人员联系') initKind = '请团队联系';
    const firstCg = (mine.proxyCandidates || [])[0];
    this.setData({
      mine,
      kind: KINDS.includes(initKind) ? initKind : '不会操作',
      who: firstCg ? `${firstCg.name}（${firstCg.relation}）` : '工作人员电话代填',
    });
  },

  pickKind(e) {
    this.setData({ kind: e.currentTarget.dataset.v });
  },

  onTopic(e) {
    this.setData({ topicIdx: Number(e.detail.value) });
  },

  onSlot(e) {
    this.setData({ slotIdx: Number(e.detail.value) });
  },

  pickWho(e) {
    this.setData({ who: e.currentTarget.dataset.v });
  },

  onNote(e) {
    this.setData({ note: e.detail.value });
  },

  async enableElderNow() {
    await api.patient.updatePrefs({ elder: true });
    wx.showToast({ title: '已开启大字高对比模式', icon: 'none' });
    const mine = await api.patient.getMine();
    this.setData({ mine });
  },

  async submit() {
    if (this.data.submitting) return;
    const { kind, topics, topicIdx, slots, slotIdx, who, note } = this.data;
    this.setData({ submitting: true });
    try {
      await api.patient.submitHelp({
        kind,
        who,
        topic: topics[topicIdx],
        timeSlot: slots[slotIdx],
        note: note.trim(),
      });
      wx.showModal({
        title: '已收到您的求助',
        content: '负责学生助理与团队已收到待办，将尽快协助您处理。',
        showCancel: false,
        success() {
          wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/patient/home/index' }) });
        },
      });
    } finally {
      this.setData({ submitting: false });
    }
  },
});
