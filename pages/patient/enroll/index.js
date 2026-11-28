const api = require('../../../api/index');
const session = require('../../../utils/session');

const STEPS = ['身份核对', '知情授权', '照护关系', '补齐基线', '使用教学', '完成建档'];
const RELATIONS = ['女儿', '儿子', '配偶', '儿媳', '女婿', '孙辈', '其他亲属', '护工'];
const PERMS = ['查看', '代填', '提醒'];
const COMORBS = ['高血压', '2型糖尿病', '糖尿病前期', '血脂异常', '房颤', '冠心病', '心衰', '慢性肾病', '其他'];
const PRECISIONS = ['日', '月', '年', '未知'];

Page({
  data: {
    steps: STEPS,
    step: 0,
    relations: RELATIONS,
    permOptions: PERMS,
    comorbOptions: COMORBS,
    precisions: PRECISIONS,
    sessionUser: '',
    mode: '本人办理',
    name: '',
    gender: '女',
    birth: '1962-06-15',
    phone: '',
    duplicate: null,
    consent: '',
    relationIdx: 0,
    perms: ['查看', '代填', '提醒'],
    onset: '',
    precisionIdx: 0,
    comorb: [],
    meds: '',
    demoBP: '135/82',
    teaching: false,
    submitting: false,
  },

  async onLoad() {
    if (!session.guard('patient')) return;
    const res = await api.patient.home();
    const isSelf = res.sessionRole === '本人' || res.sessionRole === '新用户';
    this.setData({
      sessionUser: res.sessionUser,
      mode: res.sessionRole === '照护者' ? '代他人办理' : '本人办理',
      name: isSelf ? res.sessionUser : '',
    });
  },

  pickMode(e) {
    const mode = e.currentTarget.dataset.v;
    this.setData({
      mode,
      duplicate: null,
      name: mode === '本人办理' ? this.data.sessionUser : this.data.name,
    });
  },

  pickGender(e) {
    this.setData({ gender: e.currentTarget.dataset.v });
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value, duplicate: k === 'name' ? null : this.data.duplicate });
  },

  onBirth(e) {
    this.setData({ birth: e.detail.value, duplicate: null });
  },

  pickConsent(e) {
    this.setData({ consent: e.currentTarget.dataset.v });
  },

  onRelation(e) {
    this.setData({ relationIdx: Number(e.detail.value) });
  },

  onPrecision(e) {
    this.setData({ precisionIdx: Number(e.detail.value) });
  },

  togglePerm(e) {
    const v = e.currentTarget.dataset.v;
    const list = this.data.perms.slice();
    const idx = list.indexOf(v);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(v);
    this.setData({ perms: list });
  },

  toggleComorb(e) {
    const v = e.currentTarget.dataset.v;
    const list = this.data.comorb.slice();
    const idx = list.indexOf(v);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(v);
    this.setData({ comorb: list });
  },

  submitDemoBP() {
    if (!/^\d{2,3}\/\d{2,3}$/.test(String(this.data.demoBP || '').trim())) {
      wx.showToast({ title: '请按如 135/82 格式填写', icon: 'none' });
      return;
    }
    this.setData({ teaching: true });
    wx.showToast({ title: '示范成功（教学数据）', icon: 'success' });
  },

  async joinDuplicateCg() {
    if (!this.data.duplicate) return;
    await api.patient.enrollJoinCg({
      patientId: this.data.duplicate.id,
      relation: RELATIONS[this.data.relationIdx],
    });
    wx.showModal({
      title: '已提交照护申请',
      content: '已向该患者档案提交加入照护关系申请，待患者本人或门诊团队确认后生效。',
      showCancel: false,
      success() {
        wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/patient/home/index' }) });
      },
    });
  },

  prevStep() {
    if (this.data.step > 0) this.setData({ step: this.data.step - 1 });
  },

  async nextStep() {
    const d = this.data;
    if (d.step === 0) {
      try {
        const res = await api.patient.enrollCheck({
          mode: d.mode,
          name: d.name.trim(),
          birth: d.birth,
        });
        if (res.duplicate) {
          this.setData({ duplicate: res.duplicate });
          return;
        }
      } catch (e) {
        return;
      }
      this.setData({ step: 1 });
      return;
    }

    if (d.step === 1) {
      if (!d.consent) {
        wx.showToast({ title: '请选择知情授权状态', icon: 'none' });
        return;
      }
      if (d.consent === '拒绝') {
        await api.patient.enrollSubmit({ name: d.name.trim(), consent: '拒绝' });
        wx.showModal({
          title: '已记录选择',
          content: '已登记至筛查记录，不会建立管理档案。如改变主意可再次扫码。',
          showCancel: false,
          success() {
            wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/patient/home/index' }) });
          },
        });
        return;
      }
      this.setData({ step: 2 });
      return;
    }

    if (d.step === 2) {
      if (d.mode === '代他人办理' && !d.perms.length) {
        wx.showToast({ title: '请至少选择一项照护权限', icon: 'none' });
        return;
      }
      this.setData({ step: 3 });
      return;
    }

    if (d.step === 3) {
      this.setData({ step: 4 });
      return;
    }

    if (d.step === 4) {
      this.setData({ step: 5 });
      return;
    }

    if (d.step === 5) {
      if (d.submitting) return;
      this.setData({ submitting: true });
      try {
        const res = await api.patient.enrollSubmit({
          mode: d.mode,
          name: d.name.trim(),
          gender: d.gender,
          birth: d.birth,
          phone: d.phone.trim(),
          consent: d.consent,
          relation: RELATIONS[d.relationIdx],
          perms: d.perms,
          onset: d.onset.trim(),
          precision: PRECISIONS[d.precisionIdx],
          comorb: d.comorb,
          meds: d.meds.trim(),
          teaching: d.teaching,
          demoBP: d.demoBP.trim(),
        });
        wx.showToast({ title: `建档成功 ${res.patient.code}`, icon: 'success' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/patient/home/index' });
        }, 500);
      } catch (e) {
        this.setData({ submitting: false });
      }
    }
  },
});
