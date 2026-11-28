const api = require('../../../api/index');
const session = require('../../../utils/session');
const ui = require('../../../utils/ui');

const CATS = [
  { k: 'bp', label: '家庭血压' },
  { k: 'glucose', label: '血糖' },
  { k: 'weight', label: '体重' },
  { k: 'report', label: '检验报告' },
  { k: 'med', label: '处方/药盒' },
  { k: 'visit', label: '就诊住院' },
];

const BP_KINDS = ['常规', '症状加测', '复测'];
const POSTURES = ['坐位', '卧位', '站位'];
const ARMS = ['左臂', '右臂'];
const IRREGULARS = ['无', '偶发', '新发反复'];
const BP_SYMS = ['无', '轻微头晕', '肢体无力或麻木', '说话不清', '视物模糊', '剧烈头痛', '胸痛或呼吸困难', '晕倒', '意识不清', '站起时头晕眼黑'];

const GLU_UNITS = ['mmol/L', 'mg/dL'];
const GLU_POINTS = ['空腹', '餐前', '餐后2小时', '睡前', '随机', '不适时', '复测', '处理后复测'];
const MEAL_GAPS = ['不清楚', '<1小时', '1-2小时', '2-4小时', '4-8小时', '>8小时'];
const GLU_SRCS = ['指尖', '静脉（医院）', '动态血糖仪'];
const KETONES = ['未测', '阴性', '尿酮±到1+', '尿酮≥2+', '血酮≥3.0'];
const GLU_SYMS = ['无', '心慌出汗手抖', '意识模糊', '不能吞咽或无法自行处理', '口渴多尿', '恶心呕吐', '呼吸深快', '明显乏力嗜睡'];

const WEIGHT_UNITS = ['kg', '斤'];
const WEIGHT_SRCS = ['家庭体重秤', '门诊实测', '社区测量'];

const MED_SRCS = ['外院处方', '社区开药', '药盒', '自行购买'];
const VISIT_TYPES = ['门诊', '急诊', '住院'];
const MATERIALS = ['已拍照病历', '出院小结', '暂无材料'];

Page({
  data: {
    cats: CATS,
    cat: 'bp',
    teaching: false,
    top: null,
    today: '2026-11-28',
    presets: {},
    reportTypes: [],

    // BP form
    bpDate: '2026-11-28',
    bpPeriod: '早',
    bpTime: '07:30',
    bpRows: [
      { sbp: '', dbp: '', hr: '' },
      { sbp: '', dbp: '', hr: '' },
      { sbp: '', dbp: '', hr: '' },
    ],
    bpKinds: BP_KINDS,
    bpKind: '常规',
    postures: POSTURES,
    postureIdx: 0,
    arms: ARMS,
    armIdx: 0,
    irregulars: IRREGULARS,
    irregularIdx: 0,
    bpSyms: BP_SYMS,
    bpSelectedSyms: ['无'],

    // Glucose form
    gluDate: '2026-11-28',
    gluTime: '07:00',
    gluValue: '',
    gluUnits: GLU_UNITS,
    gluUnitIdx: 0,
    gluHi: false,
    gluPoints: GLU_POINTS,
    gluPointIdx: 0,
    mealGaps: MEAL_GAPS,
    mealGapIdx: 0,
    gluSrcs: GLU_SRCS,
    gluSrcIdx: 0,
    ketones: KETONES,
    ketoneIdx: 0,
    gluSyms: GLU_SYMS,
    gluSelectedSyms: ['无'],

    // Weight form
    weightDate: '2026-11-28',
    weightValue: '',
    weightUnits: WEIGHT_UNITS,
    weightUnitIdx: 0,
    weightSrcs: WEIGHT_SRCS,
    weightSrcIdx: 0,

    // Report form
    reportTypeIdx: 0,
    sampleDate: '',
    reportPhoto: false,
    reportChecked: false,
    reportItems: [],

    // Med form
    medPhoto: false,
    medName: '',
    medNote: '',
    medSrcs: MED_SRCS,
    medSrcIdx: 0,
    medDate: '2026-11-28',

    // Visit form
    visitDate: '2026-11-28',
    visitTypes: VISIT_TYPES,
    visitTypeIdx: 0,
    hospital: '',
    visitReason: '',
    admitDate: '',
    dischargeDate: '',
    materials: MATERIALS,
    material: '暂无材料',

    submitting: false,
  },

  async onLoad(options = {}) {
    if (!session.guard('patient')) return;
    const meta = await api.patient.getMeasureMeta();
    const reportTypes = Object.keys(meta.reportPresets || {});
    let reportTypeIdx = 0;
    if (options.item) {
      const dec = decodeURIComponent(options.item);
      const hit = reportTypes.findIndex(k => dec.includes(k) || k.includes(dec));
      if (hit >= 0) reportTypeIdx = hit;
    }
    this.setData({
      cat: options.cat || 'bp',
      teaching: options.teaching === '1',
      bpKind: options.kind ? decodeURIComponent(options.kind) : '常规',
      top: meta.top,
      today: meta.today,
      bpDate: meta.today,
      bpTime: meta.nowTime,
      gluDate: meta.today,
      gluTime: meta.nowTime,
      weightDate: meta.today,
      medDate: meta.today,
      visitDate: meta.today,
      presets: meta.reportPresets || {},
      reportTypes,
      reportTypeIdx,
    });
  },

  switchCat(e) {
    this.setData({ cat: e.currentTarget.dataset.k });
  },

  goDiscomfort() {
    wx.navigateTo({ url: '/pages/patient/discomfort/index' });
  },

  goHelp() {
    wx.navigateTo({ url: '/pages/patient/help/index' });
  },

  // BP handlers
  onField(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
  },

  pickChoice(e) {
    const { k, v } = e.currentTarget.dataset;
    this.setData({ [k]: v });
  },

  onPicker(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: Number(e.detail.value) });
  },

  onBpRowInput(e) {
    const { idx, f } = e.currentTarget.dataset;
    const rows = this.data.bpRows.slice();
    rows[idx] = { ...rows[idx], [f]: e.detail.value };
    this.setData({ bpRows: rows });
  },

  toggleMultiSym(e) {
    const { listkey, v } = e.currentTarget.dataset;
    let cur = this.data[listkey].slice();
    if (v === '无') {
      cur = ['无'];
    } else {
      cur = cur.filter(x => x !== '无');
      const idx = cur.indexOf(v);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(v);
      if (!cur.length) cur = ['无'];
    }
    this.setData({ [listkey]: cur });
  },

  toggleHi() {
    this.setData({ gluHi: !this.data.gluHi });
  },

  // Report handlers
  simulateReportPhoto() {
    const title = this.data.reportTypes[this.data.reportTypeIdx] || '血脂四项';
    const preset = this.data.presets[title] || [['LDL-C', '1.9', 'mmol/L', '<3.4']];
    const items = preset.map(r => ({ item: r[0], value: r[1], unit: r[2], ref: r[3], critical: false }));
    this.setData({
      reportPhoto: true,
      sampleDate: this.data.sampleDate || '2026-11-27',
      reportItems: items,
    });
    wx.showToast({ title: '已识别，请逐项核对', icon: 'none' });
  },

  addReportRow() {
    const list = this.data.reportItems.slice();
    list.push({ item: '', value: '', unit: '', ref: '', critical: false });
    this.setData({ reportItems: list });
  },

  delReportRow(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const list = this.data.reportItems.slice();
    list.splice(idx, 1);
    this.setData({ reportItems: list });
  },

  onReportItemInput(e) {
    const { idx, f } = e.currentTarget.dataset;
    const list = this.data.reportItems.slice();
    list[idx] = { ...list[idx], [f]: e.detail.value };
    this.setData({ reportItems: list });
  },

  toggleReportCritical(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const list = this.data.reportItems.slice();
    list[idx] = { ...list[idx], critical: !list[idx].critical };
    this.setData({ reportItems: list });
  },

  toggleReportChecked() {
    this.setData({ reportChecked: !this.data.reportChecked });
  },

  takeMedPhoto() {
    this.setData({ medPhoto: true });
    wx.showToast({ title: '已拍摄照片（模拟）', icon: 'success' });
  },

  buildBpPayload(extra = {}) {
    const d = this.data;
    const readings = d.bpRows.filter(r => r.sbp !== '' || r.dbp !== '');
    return {
      category: 'bp',
      date: d.bpDate,
      period: d.bpPeriod,
      time: d.bpTime,
      readings,
      kind: d.bpKind,
      posture: d.postures[d.postureIdx],
      arm: d.arms[d.armIdx],
      irregular: d.irregulars[d.irregularIdx],
      symptoms: d.bpSelectedSyms.filter(x => x !== '无'),
      teaching: d.teaching,
      ...extra,
    };
  },

  async saveOfflineDraft() {
    const payload = this.buildBpPayload({ category: 'bp_draft' });
    if (!payload.readings.length) {
      wx.showToast({ title: '请先填写至少1遍血压读数', icon: 'none' });
      return;
    }
    await api.patient.submitMeasure(payload);
    wx.showModal({
      title: '模拟弱网已保存草稿',
      content: '血压记录已存入本地草稿箱（归属当前患者），回到首页可一键重试提交。',
      showCancel: false,
      success() {
        wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/patient/home/index' }) });
      },
    });
  },

  async doSubmitBp(extra = {}) {
    const res = await api.patient.submitMeasure(this.buildBpPayload(extra));
    if (res._needConfirm) {
      wx.showModal({
        title: '请确认',
        content: res.message,
        success: m => {
          if (!m.confirm) return;
          if (res.confirmType === 'duplicate') this.doSubmitBp({ ...extra, forceDuplicate: true });
          else if (res.confirmType === 'single') this.doSubmitBp({ ...extra, forceSingle: true });
        },
      });
      return;
    }
    ui.openResultGuide(res);
  },

  async doSubmitReport(extra = {}) {
    const d = this.data;
    const res = await api.patient.submitMeasure({
      category: 'report',
      title: d.reportTypes[d.reportTypeIdx] || '血脂四项',
      sampleDate: d.sampleDate,
      items: d.reportItems,
      checked: d.reportChecked,
      ...extra,
    });
    if (res._needConfirm) {
      wx.showModal({
        title: '重复报告提示',
        content: res.message,
        success: m => {
          if (m.confirm) this.doSubmitReport({ forceDuplicate: true });
        },
      });
      return;
    }
    ui.openResultGuide(res);
  },

  async submitForm() {
    if (this.data.submitting) return;
    const d = this.data;
    this.setData({ submitting: true });
    try {
      if (d.cat === 'bp') {
        await this.doSubmitBp();
      } else if (d.cat === 'glucose') {
        const res = await api.patient.submitMeasure({
          category: 'glucose',
          date: d.gluDate,
          time: d.gluTime,
          value: d.gluValue,
          unit: d.gluUnits[d.gluUnitIdx],
          hi: d.gluHi,
          point: d.gluPoints[d.gluPointIdx],
          mealGap: d.mealGaps[d.mealGapIdx],
          src: d.gluSrcs[d.gluSrcIdx],
          ketone: d.ketones[d.ketoneIdx],
          symptoms: d.gluSelectedSyms.filter(x => x !== '无'),
        });
        ui.openResultGuide(res);
      } else if (d.cat === 'weight') {
        const res = await api.patient.submitMeasure({
          category: 'weight',
          date: d.weightDate,
          value: d.weightValue,
          unit: d.weightUnits[d.weightUnitIdx],
          src: d.weightSrcs[d.weightSrcIdx],
        });
        ui.openResultGuide(res);
      } else if (d.cat === 'report') {
        await this.doSubmitReport();
      } else if (d.cat === 'med') {
        const res = await api.patient.submitMeasure({
          category: 'med',
          hasPhoto: d.medPhoto,
          name: d.medName,
          note: d.medNote,
          src: d.medSrcs[d.medSrcIdx],
          date: d.medDate,
        });
        ui.openResultGuide(res);
      } else if (d.cat === 'visit') {
        const res = await api.patient.submitMeasure({
          category: 'visit',
          date: d.visitDate,
          type: d.visitTypes[d.visitTypeIdx],
          hospital: d.hospital,
          reason: d.visitReason,
          admitDate: d.admitDate,
          dischargeDate: d.dischargeDate,
          material: d.material,
        });
        ui.openResultGuide(res);
      }
    } catch (e) {
      // toast handled in request.js
    } finally {
      this.setData({ submitting: false });
    }
  },
});
