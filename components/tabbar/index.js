const api = require('../../api/index');
const { icon } = require('../../utils/icons');

const PATIENT = [
  { key: 'home', text: '首页', ico: 'home', path: '/pages/patient/home/index' },
  { key: 'ai', text: 'AI助手', ico: 'ai', path: '/pages/patient/ai/index' },
  { key: 'records', text: '健康记录', ico: 'records', path: '/pages/patient/records/index' },
  { key: 'mine', text: '我的', ico: 'mine', path: '/pages/patient/mine/index' },
];

const DOCTOR = [
  { key: 'work', text: '工作台', ico: 'work', path: '/pages/doctor/work/index' },
  { key: 'patients', text: '患者', ico: 'patients', path: '/pages/doctor/patients/index' },
  { key: 'alerts', text: '异常', ico: 'alerts', path: '/pages/doctor/alerts/index' },
  { key: 'follow', text: '随访', ico: 'follow', path: '/pages/doctor/follow/index' },
  { key: 'eval', text: '评价', ico: 'eval', path: '/pages/doctor/eval/index' },
];

function buildTabs(role) {
  const activeColor = role === 'doctor' ? '#0D253D' : '#0F766E';
  const base = role === 'doctor' ? DOCTOR : PATIENT;
  return base.map(t => ({
    ...t,
    iconOff: icon(t.ico, '#64748D', 1.85),
    iconOn: icon(t.ico, activeColor, 2.2),
  }));
}

Component({
  properties: {
    role: { type: String, value: 'patient' },
    current: { type: String, value: '' },
  },
  data: {
    tabs: buildTabs('patient'),
    badge: 0,
    badgeKey: 'home',
  },
  lifetimes: {
    attached() {
      this.syncTabs();
      this.loadBadge();
    },
  },
  pageLifetimes: {
    show() {
      this.loadBadge();
    },
  },
  methods: {
    syncTabs() {
      const role = this.properties.role;
      this.setData({
        tabs: buildTabs(role),
        badgeKey: role === 'doctor' ? 'alerts' : 'home',
      });
    },
    loadBadge() {
      const role = this.properties.role;
      api
        .badge({ role })
        .then(res => {
          this.setData({ badge: res.count || 0, badgeKey: res.key || this.data.badgeKey });
        })
        .catch(() => {});
    },
    onTap(e) {
      const key = e.currentTarget.dataset.key;
      const path = e.currentTarget.dataset.path;
      if (key === this.properties.current) return;
      wx.reLaunch({ url: path });
    },
  },
});
