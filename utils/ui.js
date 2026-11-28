function levelClass(level) {
  if (level === '立即就医') return 'lv-now';
  if (level === '当日评估') return 'lv-today';
  if (level === '常规医学复核') return 'lv-review';
  return 'lv-data';
}

function chipClass(status) {
  if (['达标', '已核实', '已完成', '处理完成', '有效', '当前有效', '同意', '90天评价已完成', '看明白了', '已开始'].includes(status)) return 'chip-green';
  if (['未达标', '立即就医', '死亡', '已终止', '拒绝', '拒绝执行', '停用'].includes(status)) return 'chip-red';
  if (['当日评估', '待核实', '待完成', '待确认', '待办理', '有冲突', '超窗', '暂时无法完成', '等待结果', '申请加入', '邀请中', '缺项', '读数不足', '暂停'].includes(status)) return 'chip-amber';
  if (['常规医学复核', '已读', '已发送', '已回复', '已执行', '管理中', '进行中'].includes(status)) return 'chip-blue';
  if (['新增', '调整', '教学数据', '疑似事件'].includes(status)) return 'chip-violet';
  return 'chip-slate';
}

function openResultGuide(opts = {}) {
  const q = [];
  if (opts.aid) q.push(`aid=${encodeURIComponent(opts.aid)}`);
  if (opts.title) q.push(`title=${encodeURIComponent(opts.title)}`);
  if (opts.success) q.push(`success=${encodeURIComponent(opts.success)}`);
  if (opts.tip) q.push(`tip=${encodeURIComponent(opts.tip)}`);
  if (opts.linked && opts.linked.length) q.push(`linked=${encodeURIComponent(opts.linked.join('、'))}`);
  if (opts.teaching) q.push('teaching=1');
  if (opts.guideOnly) q.push('guideOnly=1');
  wx.navigateTo({ url: `/pages/patient/guide/index?${q.join('&')}` });
}

function speakText(text) {
  if (!text) return;
  wx.showModal({
    title: '语音播报（适老化朗读）',
    content: String(text),
    showCancel: false,
    confirmText: '听完了',
  });
}

module.exports = {
  levelClass,
  chipClass,
  openResultGuide,
  speakText,
};
