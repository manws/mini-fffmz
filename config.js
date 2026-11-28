/**
 * 接口开关。
 * 上线时把 useMock 改为 false，并填写 baseUrl。
 * 正式接口与 mock 使用同一路径，返回 { code, data, message }，code === 200 时 data 为业务数据。
 * 页面只调用 api/，不要直接引用 mock/。
 */
module.exports = {
  useMock: true,
  baseUrl: 'https://ffmz.example.com',
  tokenHeader: 'ffmz-token',
}
