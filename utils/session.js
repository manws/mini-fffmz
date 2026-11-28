const KEY = 'ffmz_session_v2';

function readApp() {
  try {
    return getApp();
  } catch (e) {
    return null;
  }
}

function get() {
  const app = readApp();
  if (app && app.globalData && app.globalData.session) return app.globalData.session;
  try {
    const cached = wx.getStorageSync(KEY);
    if (cached && app && app.globalData) {
      app.globalData.session = cached;
      app.globalData.token = cached.token || null;
    }
    return cached || null;
  } catch (e) {
    return null;
  }
}

function save(session) {
  const app = readApp();
  if (app && app.globalData) {
    app.globalData.session = session;
    app.globalData.token = session ? session.token : null;
  }
  try {
    if (session) {
      wx.setStorageSync(KEY, session);
      if (session.token) wx.setStorageSync('token', session.token);
      if (session.user) wx.setStorageSync('userInfo', session.user);
    } else {
      wx.removeStorageSync(KEY);
      wx.removeStorageSync('token');
      wx.removeStorageSync('userInfo');
    }
  } catch (e) {}
}

function restore() {
  return get();
}

function patch(partial) {
  const current = get() || {};
  const next = Object.assign({}, current, partial);
  if (partial.user) next.user = Object.assign({}, current.user || {}, partial.user);
  save(next);
  return next;
}

function clear() {
  save(null);
}

function logout() {
  wx.showModal({
    title: '退出登录',
    content: '确定退出当前登录身份并返回角色选择页吗？',
    confirmText: '退出',
    success(res) {
      if (res.confirm) {
        clear();
        wx.reLaunch({ url: '/pages/login/index' });
      }
    },
  });
}

function homeOf(session) {
  if (!session) return '/pages/login/index';
  return session.role === 'doctor' ? '/pages/doctor/work/index' : '/pages/patient/home/index';
}

function guard(role) {
  const s = get();
  if (!s || !s.token) {
    wx.reLaunch({ url: '/pages/login/index' });
    return false;
  }
  if (role && s.role !== role) {
    wx.reLaunch({ url: homeOf(s) });
    return false;
  }
  return true;
}

module.exports = {
  get,
  save,
  restore,
  patch,
  clear,
  logout,
  homeOf,
  guard,
};
