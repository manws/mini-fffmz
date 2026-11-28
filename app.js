const session = require('./utils/session')

App({
  onLaunch() {
    session.restore()
    const info = wx.getSystemInfoSync()
    this.globalData.statusBarHeight = info.statusBarHeight || 20
  },
  globalData: {
    statusBarHeight: 20,
    session: null,
    token: null,
  },
})
