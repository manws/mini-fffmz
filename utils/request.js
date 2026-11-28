const config = require('../config');
const mock = require('../mock/index');

function toast(title) {
  try {
    if (typeof wx !== 'undefined' && wx.showToast) {
      wx.showToast({ title: String(title || '请求失败').slice(0, 22), icon: 'none' });
    }
  } catch (e) {}
}

function unwrap(body) {
  if (body && body.code === 200) return Promise.resolve(body.data);
  if (body && body.code === 409) {
    return Promise.resolve({ _needConfirm: true, ...(body.data || {}) });
  }
  const message = (body && body.message) || '请求失败';
  if (body && (body.code === 255 || body.code === 401)) {
    try {
      const session = require('./session');
      session.clear();
      if (typeof wx !== 'undefined' && wx.reLaunch) wx.reLaunch({ url: '/pages/login/index' });
    } catch (e) {}
  }
  toast(message);
  return Promise.reject(new Error(message));
}

function request(url, data = {}, method = 'GET') {
  if (config.useMock) {
    return mock
      .dispatch({ url, data, method })
      .then(unwrap)
      .catch(err => {
        if (err && err.message && !(err instanceof Error)) toast(err.message);
        else if (err && err.code && err.message) toast(err.message);
        return Promise.reject(err instanceof Error ? err : new Error((err && err.message) || '请求失败'));
      });
  }

  return new Promise((resolve, reject) => {
    const app = getApp();
    const token = (app && app.globalData && app.globalData.token) || wx.getStorageSync('token');
    const cookie = wx.getStorageSync('cookie');
    const header = {
      'content-type': 'application/json;charset=UTF-8',
      os: 'wx',
      version: '1.0.0',
    };
    if (token) header[config.tokenHeader] = token;
    if (cookie) header.cookie = cookie;

    wx.request({
      url: config.baseUrl + url,
      data: data || {},
      method,
      header,
      success(res) {
        const body = res.data || {};
        const nextToken = res.header && (res.header[config.tokenHeader] || res.header[config.tokenHeader.toLowerCase()]);
        if (nextToken) {
          if (app && app.globalData) app.globalData.token = nextToken;
          wx.setStorageSync('token', nextToken);
        }
        if (res.header && res.header['Set-Cookie']) {
          wx.setStorageSync('cookie', res.header['Set-Cookie']);
        }
        if (res.statusCode === 200) {
          unwrap(body).then(resolve).catch(reject);
          return;
        }
        toast('请求异常');
        reject(new Error('请求异常'));
      },
      fail() {
        toast('网络异常');
        reject(new Error('网络异常'));
      },
    });
  });
}

function get(url, data) {
  return request(url, data, 'GET');
}

function post(url, data) {
  return request(url, data, 'POST');
}

module.exports = {
  request,
  get,
  post,
};
