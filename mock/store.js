const { buildInitial, USERS, STAFF, TODAY } = require('./engine/data');
const { answererLabel } = require('./engine/actions');
const { currentPlan } = require('./engine/common');

const STORAGE_KEY = 'ffmz_mock_state_v2';

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getStorage(key) {
  try {
    if (typeof wx !== 'undefined' && wx.getStorageSync) return wx.getStorageSync(key);
  } catch (e) {}
  return global.__FFMZ_MEM__ ? global.__FFMZ_MEM__[key] : null;
}

function setStorage(key, val) {
  try {
    if (typeof wx !== 'undefined' && wx.setStorageSync) {
      wx.setStorageSync(key, val);
      return;
    }
  } catch (e) {}
  global.__FFMZ_MEM__ = global.__FFMZ_MEM__ || {};
  global.__FFMZ_MEM__[key] = val;
}

let stateCache = null;

function getState() {
  if (stateCache) return stateCache;
  const saved = getStorage(STORAGE_KEY);
  if (saved && saved.patients && saved.tasks) {
    stateCache = saved;
    return stateCache;
  }
  stateCache = buildInitial();
  setStorage(STORAGE_KEY, stateCache);
  return stateCache;
}

function saveState(next) {
  stateCache = next || stateCache;
  setStorage(STORAGE_KEY, stateCache);
  return stateCache;
}

function commit(mutator) {
  const s = getState();
  const res = mutator(s);
  saveState(s);
  return res;
}

function resetState() {
  const prevSession = stateCache ? clone(stateCache.session) : null;
  const prevStaff = stateCache && stateCache.ui && stateCache.ui.doctor ? stateCache.ui.doctor.staff : '张医生';
  stateCache = buildInitial();
  if (prevSession) stateCache.session = prevSession;
  if (prevStaff) stateCache.ui.doctor.staff = prevStaff;
  setStorage(STORAGE_KEY, stateCache);
  return stateCache;
}

function sessionPatients(s = getState()) {
  const u = s.session.user;
  if (!u) return [];
  const list = s.patients.filter(p => p.name === u || (p.caregivers || []).some(c => c.name === u && c.status === '有效'));
  return list;
}

function curPatient(s = getState()) {
  const list = sessionPatients(s);
  if (!list.length) return null;
  const found = list.find(p => p.id === s.session.currentPid);
  if (found) return found;
  s.session.currentPid = list[0].id;
  return list[0];
}

function staffRole(name) {
  return (STAFF.find(x => x.name === name) || {}).role || '临床医生';
}

function me(s = getState()) {
  return s.ui.doctor.staff || '张医生';
}

function myRole(s = getState()) {
  return staffRole(me(s));
}

function visiblePatients(s = getState()) {
  const who = me(s);
  const role = staffRole(who);
  if (role === '主PI') return s.patients;
  return s.patients.filter(p => p.team.doctor === who || p.team.student === who || p.team.backup === who);
}

function visibleIds(s = getState()) {
  return new Set(visiblePatients(s).map(p => p.id));
}

function can(s, action) {
  const who = me(s);
  const role = staffRole(who);
  if (action === 'export') return role === '主PI' || !!(s.perms.export && s.perms.export[who]);
  if (action === 'identity') return role === '主PI' || !!(s.perms.identity && s.perms.identity[who]);
  if (action === 'clinical') return role === '临床医生';
  if (action === 'verify' || action === 'draft') return role === '临床医生' || role === '负责学生';
  if (action === 'assign') return role === '临床医生' || role === '主PI';
  return true;
}

function loginAccount({ role, phone, userCode, password, userPwd }) {
  const acctInput = String(phone || userCode || '').trim();
  const pwdInput = String(password || userPwd || '').trim();
  if (!acctInput) return { code: 400, message: '请输入手机号或演示姓名' };
  if (pwdInput && pwdInput !== '123456' && pwdInput.length < 4) {
    return { code: 401, message: '密码错误（演示密码：123456）' };
  }

  const s = getState();
  if (role === 'doctor') {
    const st = STAFF.find(x => x.phone === acctInput || x.name === acctInput) || STAFF[0];
    s.ui.doctor.staff = st.name;
    s.session.appRole = 'doctor';
    saveState(s);
    const token = `mock-doc-${st.name}-${Date.now()}`;
    return {
      code: 200,
      message: '登录成功',
      data: {
        token,
        userInfo: {
          id: `staff_${st.name}`,
          role: 'doctor',
          name: st.name,
          phone: st.phone,
          staffName: st.name,
          title: st.role,
          desc: st.desc,
        },
      },
    };
  }

  const u = USERS.find(x => x.phone === acctInput || x.user === acctInput) || USERS[0];
  let userRole = u.role;
  if (userRole === '新用户') {
    if (s.patients.some(p => p.name === u.user)) userRole = '本人';
    else if (s.patients.some(p => (p.caregivers || []).some(c => c.name === u.user && c.status === '有效'))) userRole = '照护者';
  }
  s.session = { user: u.user, role: userRole, currentPid: null, appRole: 'patient' };
  const cur = curPatient(s);
  saveState(s);
  const token = `mock-pat-${u.user}-${Date.now()}`;
  return {
    code: 200,
    message: '登录成功',
    data: {
      token,
      userInfo: {
        id: `user_${u.user}`,
        role: 'patient',
        name: u.user,
        phone: u.phone,
        relation: userRole,
        currentPid: cur ? cur.id : null,
        desc: u.desc,
      },
    },
  };
}

module.exports = {
  TODAY,
  USERS,
  STAFF,
  clone,
  getState,
  saveState,
  commit,
  resetState,
  sessionPatients,
  curPatient,
  answererLabel,
  currentPlan,
  staffRole,
  me,
  myRole,
  visiblePatients,
  visibleIds,
  can,
  loginAccount,
};
