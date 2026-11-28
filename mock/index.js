const store = require('./store');
const patient = require('./patient');
const doctor = require('./doctor');

function parseUrl(rawUrl) {
  const [pathPart, qs] = String(rawUrl || '').split('?');
  const query = {};
  if (qs) {
    qs.split('&').forEach(kv => {
      if (!kv) return;
      const [k, v = ''] = kv.split('=');
      query[decodeURIComponent(k)] = decodeURIComponent(v);
    });
  }
  return { path: pathPart, query };
}

function route(method, url, data = {}) {
  const { path, query } = parseUrl(url);
  const m = String(method || 'GET').toUpperCase();
  const payload = m === 'GET' ? { ...data, ...query } : data;

  // Auth & Demo utilities
  if (m === 'POST' && path === '/api/v1/auth/login') return store.loginAccount(payload);
  if (m === 'GET' && path === '/api/v1/auth/accounts') {
    return { code: 200, data: { users: store.USERS, staff: store.STAFF } };
  }
  if (m === 'POST' && path === '/api/v1/demo/reset') {
    store.resetState();
    return { code: 200, data: { ok: true } };
  }
  if (m === 'GET' && path === '/api/v1/common/badge') {
    const s = store.getState();
    if (payload.role === 'doctor') {
      const ids = store.visibleIds(s);
      const count = s.alerts.filter(a => ids.has(a.pid) && a.status !== '处理完成').length;
      return { code: 200, data: { key: 'alerts', count } };
    }
    const p = store.curPatient(s);
    if (!p) return { code: 200, data: { key: 'home', count: 0 } };
    const tCount = s.tasks.filter(t => t.pid === p.id && !['求助', '资料补齐'].includes(t.type) && t.status === '待完成' && t.ws <= store.TODAY && t.we >= store.TODAY).length;
    return { code: 200, data: { key: 'home', count: tCount } };
  }

  // Patient endpoints
  if (m === 'GET' && path === '/api/v1/patient/home') return patient.home();
  if (m === 'POST' && path === '/api/v1/patient/switch') return patient.switchPatient(payload);
  if (m === 'POST' && path === '/api/v1/patient/identity') return patient.switchIdentity(payload);
  if (m === 'POST' && path === '/api/v1/patient/preferences') return patient.togglePref(payload);
  if (m === 'POST' && path === '/api/v1/patient/enroll/check') return patient.enrollCheck(payload);
  if (m === 'POST' && path === '/api/v1/patient/enroll/join-cg') return patient.enrollJoinCaregiver(payload);
  if (m === 'POST' && path === '/api/v1/patient/enroll/submit') return patient.enrollSubmit(payload);
  if (m === 'GET' && path === '/api/v1/patient/plan') return patient.getPlan();
  if (m === 'POST' && path === '/api/v1/patient/plan/feedback') return patient.submitPlanFeedback(payload);
  if (m === 'GET' && path === '/api/v1/patient/records') return patient.getRecords();
  if (m === 'GET' && path === '/api/v1/patient/measure/meta') return patient.getMeasureMeta();
  if (m === 'POST' && path === '/api/v1/patient/measure') return patient.postMeasure(payload);
  if (m === 'POST' && path === '/api/v1/patient/draft/retry') return patient.retryDraft(payload);
  if (m === 'POST' && path === '/api/v1/patient/draft/delete') return patient.deleteDraft(payload);
  if (m === 'POST' && path === '/api/v1/patient/task/action') return patient.handleTaskAction(payload);
  if (m === 'GET' && path === '/api/v1/patient/discomfort/meta') return patient.getDiscomfortMeta();
  if (m === 'POST' && path === '/api/v1/patient/discomfort') return patient.postDiscomfort(payload);
  if (m === 'GET' && path === '/api/v1/patient/guide') return patient.getGuide(payload);
  if (m === 'POST' && path === '/api/v1/patient/alert/action') return patient.postAlertAction(payload);
  if (m === 'GET' && path === '/api/v1/patient/notices') return patient.getNotices();
  if (m === 'POST' && path === '/api/v1/patient/notices/read') return patient.readNotices(payload);
  if (m === 'GET' && path === '/api/v1/patient/chat') return patient.getChat(payload);
  if (m === 'POST' && path === '/api/v1/patient/chat') return patient.postChat(payload);
  if (m === 'GET' && path === '/api/v1/patient/mine') return patient.getMine();
  if (m === 'POST' && path === '/api/v1/patient/help') return patient.postHelp(payload);
  if (m === 'POST' && path === '/api/v1/patient/caregiver') return patient.manageCaregiver(payload);
  if (m === 'POST' && path === '/api/v1/patient/status-request') return patient.postStatusRequest(payload);

  // Doctor endpoints
  if (m === 'POST' && path === '/api/v1/doctor/staff') return doctor.switchStaff(payload);
  if (m === 'GET' && path === '/api/v1/doctor/workbench') return doctor.getWork(payload);
  if (m === 'POST' && path === '/api/v1/doctor/task') return doctor.postWorkTask(payload);
  if (m === 'GET' && path === '/api/v1/doctor/patients') return doctor.getPatients(payload);
  if (m === 'GET' && path === '/api/v1/doctor/patient') return doctor.getPatientDetail(payload);
  if (m === 'POST' && path === '/api/v1/doctor/patient/action') return doctor.postPatientAction(payload);
  if (m === 'GET' && path === '/api/v1/doctor/enroll') return doctor.getEnrollDetail(payload);
  if (m === 'POST' && path === '/api/v1/doctor/enroll') return doctor.postEnrollAction(payload);
  if (m === 'GET' && path === '/api/v1/doctor/alerts') return doctor.getAlerts(payload);
  if (m === 'GET' && path === '/api/v1/doctor/alert') return doctor.getAlertDetail(payload);
  if (m === 'POST' && path === '/api/v1/doctor/alert/handle') return doctor.postAlertHandle(payload);
  if (m === 'GET' && path === '/api/v1/doctor/follow') return doctor.getFollow(payload);
  if (m === 'POST' && path === '/api/v1/doctor/follow') return doctor.postFollowAction(payload);
  if (m === 'GET' && path === '/api/v1/doctor/evalcard') return doctor.getEvalCard(payload);
  if (m === 'POST' && path === '/api/v1/doctor/evalcard') return doctor.postEvalCard(payload);
  if (m === 'GET' && path === '/api/v1/doctor/eval') return doctor.getEvalStats(payload);
  if (m === 'GET' && path === '/api/v1/doctor/eval/drill') return doctor.getEvalDrill(payload);
  if (m === 'POST' && path === '/api/v1/doctor/perm') return doctor.postTogglePerm(payload);
  if (m === 'POST' && path === '/api/v1/doctor/export') return doctor.postExportCsv(payload);

  return { code: 404, message: `Mock route not found: ${m} ${path}` };
}

function dispatch({ url, method = 'GET', data = {} }) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        const res = route(method, url, data);
        if (res && (res.code === 200 || res.code === 409)) resolve(res);
        else reject(res || { code: 500, message: 'Mock error' });
      } catch (err) {
        reject({ code: 500, message: err.message || 'Mock exception' });
      }
    }, 60);
  });
}

module.exports = {
  route,
  dispatch,
};
