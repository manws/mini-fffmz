const { addDays, uid, TODAY } = require('./utils');

function genSchedule(p) {
  const tasks = [];
  const owner = p.team.student;
  const add = o => tasks.push({
    id: uid('t'),
    pid: p.id,
    owner,
    status: '待完成',
    actual: null,
    method: null,
    reason: null,
    links: [],
    ...o,
    deadline: o.we,
  });
  const d = n => addDays(p.d0, n);
  add({ type: '节点随访', node: 'D0', title: '正式入组：基线核实、初始计划、规范测量、使用教学', planDate: d(0), ws: d(0), we: d(0) });
  add({ type: '使用教学', node: 'D0', title: '使用教学：完成一次示范提交，找到计划、不适反馈与求助入口', planDate: d(0), ws: d(0), we: d(3) });
  add({ type: '简短随访', node: 'D3-D7', title: '首周核对：是否会使用、方案是否执行、设备与药物是否可获得、有无不适', planDate: d(5), ws: d(3), we: d(7) });
  [[1, 7, '首周'], [23, 29, 'D30前'], [53, 59, 'D60前'], [83, 89, 'D90前']].forEach(([a, b, n]) => add({
    type: '测量',
    node: n,
    title: `家庭血压监测块（${n}）：连续7天，早晚各测2遍`,
    planDate: d(a),
    ws: d(a),
    we: d(b),
  }));
  const blocks = [[1, 7], [23, 29], [53, 59], [83, 89]];
  for (let k = 1; k <= 13; k += 1) {
    const s0 = (k - 1) * 7 + 1;
    const e0 = k * 7;
    if (blocks.some(([a, b]) => s0 <= b && e0 >= a)) continue;
    [s0 + 1, s0 + 4].filter(x => x <= 90).forEach((x, i) => add({
      type: '测量',
      node: `稳定期第${k}周`,
      title: `稳定期测量日（第${k}周第${i + 1}天）：早晚各测2遍`,
      planDate: d(x),
      ws: d(x),
      we: d(x),
    }));
  }
  for (let k = 1; k <= 12; k += 1) {
    add({
      type: '简短随访',
      node: `第${k}周`,
      title: '每周短对话：近7天用药、缺药、不适、新症状、外院就诊、执行困难',
      planDate: d(k * 7),
      ws: d(k * 7 - 2),
      we: d(k * 7 + 2),
    });
  }
  add({ type: '节点随访', node: 'D30', title: 'D30阶段随访：逐药核对、适用检查回收、事件续接、功能分类、生活方式近7天、体验访谈', planDate: d(30), ws: d(23), we: d(37) });
  add({ type: '节点随访', node: 'D60', title: 'D60阶段随访：逐药核对、适用检查回收、事件续接、功能分类、生活方式近7天', planDate: d(60), ws: d(53), we: d(67) });
  add({ type: '节点随访', node: 'D90', title: 'D90核心评价：规范诊室血压、标准mRS、检验回收、事件核实至D90、体验访谈、后续安排', planDate: d(90), ws: d(76), we: d(104) });
  return tasks;
}

function extraBlock(p, start, reason) {
  return [{
    id: uid('t'),
    pid: p.id,
    owner: p.team.student,
    status: '待完成',
    actual: null,
    method: null,
    reason: null,
    links: [],
    type: '测量',
    node: '加测块',
    title: `家庭血压加测块（${reason}）：连续7天，早晚各测2遍`,
    planDate: start,
    ws: start,
    we: addDays(start, 6),
    deadline: addDays(start, 6),
  }];
}

function recheckTask(p, r, version) {
  return {
    id: uid('t'),
    pid: p.id,
    owner: p.team.student,
    status: '待完成',
    actual: null,
    method: null,
    reason: null,
    links: [],
    type: '复查与报告',
    node: '计划复查',
    title: `复查：${r.item}`,
    item: r.item,
    basis: r.basis,
    planVersion: version,
    planDate: r.date,
    ws: addDays(r.date, -3),
    we: addDays(r.date, 7),
    deadline: addDays(r.date, 7),
  };
}

function taskState(t) {
  if (t.status === '待完成' && t.we < TODAY) return '超窗';
  return t.status;
}

function isActive(t) {
  return t.status === '待完成' && t.ws <= TODAY && t.we >= TODAY;
}

module.exports = {
  genSchedule,
  extraBlock,
  recheckTask,
  taskState,
  isActive,
};
