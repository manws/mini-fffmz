const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

const RELIEVED_OPTS = ['仍在持续', '部分缓解', '已缓解'];
const ONSET_OPTS = ['刚刚（1小时内）', '今天', '近2-3天', '一周以上'];
const LAST_NORMAL_OPTS = ['同症状开始时间', '今早醒来前正常', '昨晚睡前正常', '不确定'];
const HELPER_OPTS = ['家人在旁协助', '独自一人', '已在医院/诊所'];
const STROKE_KEYWORDS = ['口角', '嘴歪', '无力', '麻木', '说话不清', '言语不清', '口齿不清', '听不懂', '看不见', '视物模糊', '重影', '走路不稳', '站不稳', '剧烈头痛', '抽搐', '昏迷', '意识不清', '胸痛', '呼吸困难', '晕倒'];

Page({
  data: {
    top: null,
    groups: [],
    selected: [],
    relievedOpts: RELIEVED_OPTS,
    relieved: '仍在持续',
    onsetOpts: ONSET_OPTS,
    onsetIdx: 0,
    lastNormalOpts: LAST_NORMAL_OPTS,
    lastNormalIdx: 0,
    helperOpts: HELPER_OPTS,
    helper: '家人在旁协助',
    desc: '',
    isEmergency: false,
    submitting: false,
  },

  async onLoad() {
    if (!session.guard('patient')) return;
    const meta = await api.patient.getDiscomfortMeta();
    this.setData({
      top: meta.top,
      groups: meta.symptomGroups || [],
    });
  },

  checkEmergency(selected, desc) {
    const emergencyItems = (this.data.groups || [])
      .filter(g => g.level === '立即就医')
      .reduce((acc, g) => acc.concat(g.items || []), []);
    const hitSym = selected.some(s => emergencyItems.includes(s));
    const hitWord = STROKE_KEYWORDS.some(w => (desc || '').includes(w));
    this.setData({ isEmergency: hitSym || hitWord });
  },

  toggleSym(e) {
    const v = e.currentTarget.dataset.v;
    const list = this.data.selected.slice();
    const idx = list.indexOf(v);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(v);
    this.setData({ selected: list });
    this.checkEmergency(list, this.data.desc);
  },

  pickRelieved(e) {
    this.setData({ relieved: e.currentTarget.dataset.v });
  },

  onOnset(e) {
    this.setData({ onsetIdx: Number(e.detail.value) });
  },

  onLastNormal(e) {
    this.setData({ lastNormalIdx: Number(e.detail.value) });
  },

  pickHelper(e) {
    this.setData({ helper: e.currentTarget.dataset.v });
  },

  onDesc(e) {
    const desc = e.detail.value;
    this.setData({ desc });
    this.checkEmergency(this.data.selected, desc);
  },

  call120() {
    wx.makePhoneCall({ phoneNumber: '120', fail() {} });
  },

  async submit() {
    if (this.data.submitting) return;
    const { selected, relieved, onsetOpts, onsetIdx, lastNormalOpts, lastNormalIdx, helper, desc } = this.data;
    if (!selected.length && !desc.trim()) {
      wx.showToast({ title: '请勾选症状或填写描述', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      const res = await api.patient.submitDiscomfort({
        symptoms: selected,
        relieved,
        onset: onsetOpts[onsetIdx],
        lastNormal: lastNormalOpts[lastNormalIdx],
        helper,
        desc,
      });
      ui.openResultGuide(res);
    } finally {
      this.setData({ submitting: false });
    }
  },
});
