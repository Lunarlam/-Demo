import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveTier,type Profile} from '../src/lib/routing';

// auto 档：高精度 chat 拦截
const chatCases=['你好','您好','你好！','hello','hello there','Hi','嗨','在吗？','早上好','谢谢','thanks','多谢','好的','收到','再见','拜拜','bye','你能做什么','你是谁','怎么用','有什么功能','help','who are you'];
for(const prompt of chatCases){
 test('auto 识别为会话: '+prompt,()=>{assert.equal(resolveTier(prompt,true,'auto'),'chat');assert.equal(resolveTier(prompt,false,'auto'),'chat');});
}

// 含构建动词 / 含糊 / 混合句一律回退构建，绝不误判成 chat
const buildCases=[
 '做一个任务看板','帮我做个记账应用','你好，帮我做一个待办清单','创建一个个人作品集',
 '把按钮改成蓝色','加个清空已完成按钮','生成 2048 小游戏','这能用吗，顺便加个导出',
 '我想了解一下这个东西是干嘛的，然后做个页面','嗯……大概就是那样吧你看着办','',
];
for(const prompt of buildCases){
 test('auto 回退构建: '+JSON.stringify(prompt),()=>{assert.notEqual(resolveTier(prompt,true,'auto'),'chat');});
}

// 手动档覆盖：明确要构建就跳过 chat 拦截
test('手动 fast/deep 跳过会话拦截',()=>{
 for(const profile of ['fast','deep'] as Profile[]){
  assert.equal(resolveTier('你好',true,profile),profile==='fast'?'fast':'deep');
  assert.equal(resolveTier('谢谢',false,profile),profile==='fast'?'fast':'deep');
 }
});

// 首次构建（无已保存版本）一律 deep
test('首次构建一律 deep',()=>{
 assert.equal(resolveTier('做一个任务看板',false,'auto'),'deep');
 assert.equal(resolveTier('把标题改小',false,'auto'),'deep');
});

// 已有版本：小改动 fast，新建/复杂 deep
test('小改动 fast，新建或复杂 deep',()=>{
 assert.equal(resolveTier('把标题改小一点',true,'auto'),'fast');
 assert.equal(resolveTier('按钮换成绿色',true,'auto'),'fast');
 assert.equal(resolveTier('再加一个导出按钮',true,'auto'),'fast');
 assert.equal(resolveTier('做一个全新的看板',true,'auto'),'deep');
 assert.equal(resolveTier('重新创建应用',true,'auto'),'deep');
 assert.equal(resolveTier('改标题、换配色、加筛选、调整布局、优化空状态、完善手机端',true,'auto'),'deep');
 assert.equal(resolveTier('做一个包含左侧导航、顶部搜索、四个关键指标、蓝色柱状趋势图、最近订单列表的完整数据工作台',true,'auto'),'deep');
});

// 默认档为 auto
test('默认档位为 auto',()=>{assert.equal(resolveTier('你好',true),'chat');assert.equal(resolveTier('做一个看板',false),'deep');});
