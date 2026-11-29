import {test} from 'node:test';
import assert from 'node:assert/strict';
import {taskBoardBrief,taskBoardDarkBrief,redesignBrief,designPlanning,designBuilding} from '../src/lib/app-design';
import {skillsContext,snapshotSkills} from '../src/server/skills';


test('任务板浅色和深色方案有具体布局，符合真实生成输入约束',()=>{
 for(const prompt of [taskBoardBrief,taskBoardDarkBrief]){
  assert.ok(prompt.trim().length>0&&prompt.length<=4000);
  assert.ok(prompt.includes('新增表单默认收起'));
  assert.ok(prompt.includes('待办/已完成分组'));
  assert.ok(prompt.includes('44px'));
  assert.ok(prompt.includes('不要巨大统计卡'));
 }
 assert.ok(taskBoardBrief.includes('#F6F5F2'));
 assert.ok(taskBoardDarkBrief.includes('#141618'));
 assert.ok(!taskBoardDarkBrief.includes('#F6F5F2'));
});

test('Planner和Builder共用上下文含基础布局与自检，设计Skill正文校验有效',()=>{
 const context=skillsContext([]);
 assert.ok(context.includes(designPlanning));assert.ok(context.includes(designBuilding));
 assert.ok(context.includes('普通构建验证不等于视觉验证'));
 assert.ok(!context.includes('### '));
 const skill=snapshotSkills(['frontend-design'])[0];
 assert.ok(skill.content.includes('新增表单默认隐藏'));
 assert.ok(skillsContext([skill]).includes(skill.content));
});

test('重设计明确保留数据契约、用户记录与旧版本，不调用清空或假数据兜底',()=>{
 assert.ok(redesignBrief.trim().length>0&&redesignBrief.length<=4000);
 for(const instruction of ['字段类型','用户记录','不删除版本','不重置或插入假数据','先读已有源码','真实文件工具'])assert.ok(redesignBrief.includes(instruction));
 assert.ok(redesignBrief.includes('只报告实际完成的检查'));
});
