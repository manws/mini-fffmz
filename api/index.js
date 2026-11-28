const req = require('../utils/request');
const md5 = require('../utils/md5');

const SIGN_SECRET = 'c193136d021740829e65a229237b58b7';

module.exports = {
  badge: params => req.get('/api/v1/common/badge', params || {}),
  auth: {
    accounts: () => req.get('/api/v1/auth/accounts'),
    login: ({ role, phone, password }) => {
      const sign = md5(`${phone || ''}${password || ''}${role || ''}${SIGN_SECRET}`);
      return req.post('/api/v1/auth/login', {
        role,
        phone,
        password,
        userCode: phone,
        userPwd: password,
        sign,
      });
    },
  },
  demo: {
    reset: () => req.post('/api/v1/demo/reset'),
  },
  patient: {
    home: () => req.get('/api/v1/patient/home'),
    switchPatient: patientId => req.post('/api/v1/patient/switch', { patientId }),
    switchIdentity: user => req.post('/api/v1/patient/identity', { user }),
    updatePrefs: data => req.post('/api/v1/patient/preferences', data),
    enrollCheck: data => req.post('/api/v1/patient/enroll/check', data),
    enrollJoinCg: data => req.post('/api/v1/patient/enroll/join-cg', data),
    enrollSubmit: data => req.post('/api/v1/patient/enroll/submit', data),
    getPlan: () => req.get('/api/v1/patient/plan'),
    planFeedback: data => req.post('/api/v1/patient/plan/feedback', data),
    getRecords: () => req.get('/api/v1/patient/records'),
    getMeasureMeta: () => req.get('/api/v1/patient/measure/meta'),
    submitMeasure: data => req.post('/api/v1/patient/measure', data),
    retryDraft: draftId => req.post('/api/v1/patient/draft/retry', { draftId }),
    deleteDraft: draftId => req.post('/api/v1/patient/draft/delete', { draftId }),
    taskAction: data => req.post('/api/v1/patient/task/action', data),
    getDiscomfortMeta: () => req.get('/api/v1/patient/discomfort/meta'),
    submitDiscomfort: data => req.post('/api/v1/patient/discomfort', data),
    getGuide: aid => req.get('/api/v1/patient/guide', { aid }),
    alertAction: (aid, actionText) => req.post('/api/v1/patient/alert/action', { aid, actionText }),
    getNotices: () => req.get('/api/v1/patient/notices'),
    readNotices: id => req.post('/api/v1/patient/notices/read', id ? { id } : {}),
    getChat: params => req.get('/api/v1/patient/chat', params || {}),
    postChat: data => req.post('/api/v1/patient/chat', data),
    getMine: () => req.get('/api/v1/patient/mine'),
    submitHelp: data => req.post('/api/v1/patient/help', data),
    manageCaregiver: data => req.post('/api/v1/patient/caregiver', data),
    submitStatusRequest: data => req.post('/api/v1/patient/status-request', data),
  },
  doctor: {
    switchStaff: staff => req.post('/api/v1/doctor/staff', { staff }),
    workbench: params => req.get('/api/v1/doctor/workbench', params || {}),
    taskAction: data => req.post('/api/v1/doctor/task', data),
    patients: params => req.get('/api/v1/doctor/patients', params || {}),
    patientDetail: id => req.get('/api/v1/doctor/patient', { id }),
    patientAction: data => req.post('/api/v1/doctor/patient/action', data),
    enrollDetail: id => req.get('/api/v1/doctor/enroll', { id }),
    enrollAction: data => req.post('/api/v1/doctor/enroll', data),
    alerts: params => req.get('/api/v1/doctor/alerts', params || {}),
    alertDetail: id => req.get('/api/v1/doctor/alert', { id }),
    alertHandle: data => req.post('/api/v1/doctor/alert/handle', data),
    follow: params => req.get('/api/v1/doctor/follow', params || {}),
    followAction: data => req.post('/api/v1/doctor/follow', data),
    evalCard: pid => req.get('/api/v1/doctor/evalcard', { pid }),
    evalCardAction: data => req.post('/api/v1/doctor/evalcard', data),
    evalStats: params => req.get('/api/v1/doctor/eval', params || {}),
    evalDrill: params => req.get('/api/v1/doctor/eval/drill', params || {}),
    togglePerm: (permKey, staffName) => req.post('/api/v1/doctor/perm', { permKey, staffName }),
    exportCsv: data => req.post('/api/v1/doctor/export', data),
  },
};
