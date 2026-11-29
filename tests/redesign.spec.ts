import {test,expect} from '@playwright/test';
import {redesignBrief,taskBoardBrief} from '../src/lib/app-design';

test('任务示例填写具体设计规格，重设计确认后才调用模型任务接口',async({page})=>{
 test.setTimeout(300000); // 16 个断点 × 折叠状态的大量布局断言，默认 120s 不够
 await page.emulateMedia({reducedMotion:'reduce'});
 const model={modelConfigured:true,source:'builtin',model:'test-model',builtin:{configured:true,model:'test-model',protocol:'chat',reasoning:'none'},custom:{configured:false,model:null,baseURL:'',protocol:'chat',reasoning:'none',hasKey:false}};
 const current={id:'test-space',name:'个人空间',is_default:1,created:0};
 const project={id:'design-project',title:'日常执行任务看板 · 长项目名称也不能挤压导航和操作按钮',head:'design-version',updated:0,workspace_id:current.id,workspace_name:current.name,folder_id:null,folder_name:null,visited:0};
 const version={id:'design-version',project_id:project.id,label:'原有版本',files:{'App.tsx':'export default function App(){return <div>原有版本</div>}'},artifact:{js:'',css:''},contract:{tasks:{title:{type:'string',required:true}}},report:{types:true,build:true},mode:'model',created:0};
 const requests:Record<string,unknown>[]=[];
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/api/status'||path==='/api/model-settings')return route.fulfill({json:model});
  if(path==='/api/navigation')return route.fulfill({json:{spaces:[current],current,folders:[],projects:[project],recent:[]}});
  if(path==='/api/connectors')return route.fulfill({json:{configured:false,connector:null,name:null,hasToken:false,note:null}});
  if(path==='/api/skills')return route.fulfill({json:[]});
  if(path===`/api/projects/${project.id}/location`||path===`/api/projects/${project.id}/visit`)return route.fulfill({json:project});
  if(path===`/api/projects/${project.id}`)return route.fulfill({json:{project,messages:[],runs:[],events:[],versions:[version]}});
  if(path===`/api/projects/${project.id}/versions/${version.id}`)return route.fulfill({json:version});
  if(path===`/api/projects/${project.id}/runs`&&request.method()==='POST'){
   requests.push(request.postDataJSON());return route.fulfill({json:{id:'test-run'}});
  }
  return route.fulfill({status:404,json:{error:'测试未提供此资源'}});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'任务看板',exact:true}).first().click();
 await expect(page.getByRole('textbox',{name:'描述你想创建的应用'})).toHaveValue(taskBoardBrief);
 await expect(page.getByText('无需注册',{exact:true})).toHaveCount(0);
 const attachment=page.getByRole('button',{name:'上传参考附件',exact:true}),skills=page.getByRole('button',{name:'Skills，自动按需加载',exact:true});
 await expect(skills).toHaveText('Skills');
 for(const control of [attachment,skills]){
  await expect(control).toHaveCSS('border-top-width','0px');
  await expect(control).toHaveCSS('border-radius','10px');
  await control.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');
  await expect(control).toBeFocused();await expect(control).toHaveCSS('outline-style','solid');
 }
 await page.getByRole('textbox',{name:'描述你想创建的应用'}).focus();
 await page.screenshot({path:'test-results/composer-light-controls-desktop.png',animations:'disabled'});
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});
  for(const control of [attachment,skills]){
   const box=(await control.boundingBox())!;
   expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);
  }
  expect(await page.locator('.home-composer').evaluate(composer=>{
   const bounds=composer.getBoundingClientRect(),buttons=[...composer.querySelectorAll('.composer-bottom button')].filter(button=>button.getBoundingClientRect().width>0);
   return buttons.every(button=>{const r=button.getBoundingClientRect();return r.left>=bounds.left&&r.right<=bounds.right;})&&document.documentElement.scrollWidth<=innerWidth;
  })).toBe(true);
 }
 await page.screenshot({path:'test-results/composer-light-controls-mobile.png',animations:'disabled'});
 await page.setViewportSize({width:1440,height:1000});
 await page.goto('/projects/'+project.id);
 const action=page.getByRole('button',{name:'重新设计当前应用',exact:true});
 await expect(page.locator('.project-title-text')).toHaveText(project.title,{timeout:60000});
 await expect(action).toBeEnabled({timeout:60000});
 for(const width of [1600,1440,1200,1100,1024,1000,901,900,820,768,760,700,600,420,390,320]){
  await page.setViewportSize({width,height:844});
  for(const collapsed of width>900?[false,true]:[false]){
   if(width>900){
    const toggle=page.getByRole('button',{name:collapsed?'收起侧栏':'展开侧栏',exact:true});
    if(await toggle.isVisible())await toggle.click();
   }
   await expect.poll(()=>page.evaluate(()=>{
    const toolbar=document.querySelector('.canvas-toolbar')!,bounds=toolbar.getBoundingClientRect();
    return [...toolbar.querySelectorAll('button')].filter(button=>button.getBoundingClientRect().width>0).every(button=>{
     const rect=button.getBoundingClientRect();
     return rect.left>=bounds.left&&rect.right<=bounds.right&&rect.top>=bounds.top&&rect.bottom<=bounds.bottom&&[...button.children].every(child=>{
      const box=child.getBoundingClientRect();
      return !box.width||box.left>=rect.left&&box.right<=rect.right&&box.top>=rect.top&&box.bottom<=rect.bottom;
     });
    });
   }),{message:`${width}px / collapsed=${collapsed}: 工具栏按钮及内容不得越界`}).toBe(true);
   const layout=await page.evaluate(()=>{
    const nav=document.querySelector('.workspace-nav')!.getBoundingClientRect(),title=document.querySelector('.workspace-title')!.getBoundingClientRect(),actions=document.querySelector('.workspace-actions')!.getBoundingClientRect();
    const body=document.querySelector('.workspace-body')!.getBoundingClientRect(),toolbar=document.querySelector('.canvas-toolbar')!.getBoundingClientRect(),canvas=document.querySelector('.canvas')!.getBoundingClientRect();
    const controls=[...document.querySelectorAll('.canvas-toolbar button')].filter(button=>!button.hasAttribute('disabled')&&button.getBoundingClientRect().width>0);
    return {fits:document.documentElement.scrollWidth<=innerWidth&&body.bottom<=innerHeight,titleFits:title.right<=actions.left,toolbarFits:toolbar.top>=nav.bottom,canvasFits:canvas.top>=toolbar.bottom,clickable:controls.every(button=>{const r=button.getBoundingClientRect();return button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));})};
   });
   expect(layout,`${width}px / collapsed=${collapsed}`).toEqual({fits:true,titleFits:true,toolbarFits:true,canvasFits:true,clickable:true});
  }
 }
 await page.setViewportSize({width:390,height:500});
 await page.getByRole('button',{name:'对话',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'告诉 Agent 你想修改什么'})).toBeVisible();
 await expect(page.getByRole('button',{name:'查看应用',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'代码',exact:true}).click();
 await expect(page.getByRole('tabpanel',{name:'代码'})).toBeVisible();
 await expect(page.locator('.chat-panel')).toBeHidden();
 await page.getByRole('button',{name:'预览',exact:true}).first().click();
 await page.setViewportSize({width:1440,height:1000});
 await page.screenshot({path:'test-results/responsive-workspace-desktop.png',animations:'disabled'});
 await action.click();
 let dialog=page.getByRole('dialog',{name:'重新设计当前应用',exact:true});
 await expect(dialog).toContainText('消耗 API 额度');
 await expect(dialog).toContainText('旧版本保留');
 expect(requests).toHaveLength(0);
 await dialog.getByRole('button',{name:'取消',exact:true}).click();expect(requests).toHaveLength(0);
 await action.click();await dialog.getByRole('button',{name:'开始重设计',exact:true}).click();
 await expect.poll(()=>requests.length).toBe(1);
 expect(requests[0].mode).toBe('react');expect(requests[0].prompt).toBe(redesignBrief);
 await expect(dialog).toBeHidden();
 await page.setViewportSize({width:390,height:844});
 await action.click();await expect(dialog).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const confirm=dialog.getByRole('button',{name:'开始重设计',exact:true});
 expect(await confirm.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 expect((await confirm.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await page.screenshot({path:'test-results/redesign-confirm-mobile.png',animations:'disabled'});
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
 expect(await page.evaluate(()=>{
  const title=document.querySelector('.workspace-title')!.getBoundingClientRect(),actions=document.querySelector('.workspace-actions')!.getBoundingClientRect(),nav=document.querySelector('.workspace-nav')!.getBoundingClientRect(),trigger=document.querySelector('.mobile-navigation-trigger')!.getBoundingClientRect();
  return title.right<=actions.left&&trigger.top>=nav.top&&trigger.bottom<=nav.bottom&&document.documentElement.scrollHeight<=innerHeight;
 })).toBe(true);
 await page.screenshot({path:'test-results/responsive-workspace-mobile.png',animations:'disabled'});
});

test('构建档位选择器：默认自动、可切换、刷新保留，profile 随项目与任务请求下发',async({page})=>{
 const model={modelConfigured:true,source:'builtin',model:'test-model',builtin:{configured:true,model:'test-model',protocol:'chat',reasoning:'none'},custom:{configured:false,model:null,baseURL:'',protocol:'chat',reasoning:'none',hasKey:false}};
 const current={id:'test-space',name:'个人空间',is_default:1,created:0};
 const posted:Record<string,unknown>[]=[];
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(path==='/api/status'||path==='/api/model-settings')return route.fulfill({json:model});
  if(path==='/api/navigation')return route.fulfill({json:{spaces:[current],current,folders:[],projects:[],recent:[]}});
  if(path==='/api/connectors')return route.fulfill({json:{configured:false,connector:null,name:null,hasToken:false,note:null}});
  if(path==='/api/skills')return route.fulfill({json:[]});
  if(request.method()==='POST'&&path==='/api/projects'){
   posted.push({kind:'project',...request.postDataJSON()});return route.fulfill({json:{projectId:'profile-project'}});
  }
  if(request.method()==='POST'&&path==='/api/projects/profile-project/runs'){
   posted.push({kind:'run',...request.postDataJSON()});return route.fulfill({json:{id:'test-run'}});
  }
  return route.fulfill({status:404,json:{error:'测试未提供此资源'}});
 });
 await page.goto('/');
 const picker=page.getByRole('combobox',{name:'构建档位',exact:true});
 await expect(picker).toBeVisible();
 await expect(picker).toContainText('自动');
 await picker.click();
 await page.getByRole('listbox').getByRole('option',{name:'快速',exact:true}).click();
 await expect(picker).toContainText('快速');
 await page.reload();
 await expect(page.getByRole('combobox',{name:'构建档位',exact:true})).toContainText('快速');
 await page.getByRole('textbox',{name:'描述你想创建的应用'}).fill('做一个极简待办清单');
 await page.getByRole('button',{name:'发送需求'}).click();
 await expect.poll(()=>posted.length).toBe(2);
 expect(posted.map(p=>p.kind)).toEqual(['project','run']);
 expect(posted.map(p=>p.profile)).toEqual(['fast','fast']);
 expect(posted.map(p=>p.mode)).toEqual(['react','react']);
});
