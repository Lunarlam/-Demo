import {test,expect,type Page} from '@playwright/test';

async function fixture(page:Page){
 const spaces=[{id:'space-a',name:'个人空间',is_default:1,created:0},{id:'space-b',name:'设计空间',is_default:0,created:1}];
 const folders=[{id:'folder-a',workspace_id:'space-a',name:'网站作品',created:0},{id:'folder-b',workspace_id:'space-a',name:'应用工具',created:1}];
 const location={workspace_id:'space-a',workspace_name:'个人空间',folder_id:null as string|null,folder_name:null as string|null,visited:0};
 const project={id:'select-project',title:'日常执行任务看板',head:null,updated:0};
 const model={modelConfigured:true,source:'builtin',model:'test-model',builtin:{configured:true,model:'test-model',protocol:'chat',reasoning:'none'},custom:{configured:false,model:null,baseURL:'',protocol:'chat',reasoning:'none',hasKey:false}};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/navigation')return route.fulfill({json:{spaces,current:spaces[0],folders,projects:[{...project,...location}],recent:[]}});
  if(path===`/api/projects/${project.id}`)return route.fulfill({json:{project,messages:[],runs:[],events:[],versions:[]}});
  if(path===`/api/projects/${project.id}/location`||path===`/api/projects/${project.id}/visit`)return route.fulfill({json:location});
  if(path===`/api/projects/${project.id}/move`){const input=route.request().postDataJSON();location.folder_id=input.folderId;location.folder_name=folders.find(f=>f.id===input.folderId)?.name||null;return route.fulfill({json:location});}
  if(path==='/api/model-settings'||path==='/api/status')return route.fulfill({json:model});
  if(path==='/api/skills')return route.fulfill({json:[]});
  if(path==='/api/connectors')return route.fulfill({json:{configured:false,connector:null,name:null,hasToken:false,note:null}});
  return route.fulfill({status:404,json:{error:'测试未提供该资源'}});
 });
 await page.goto('/projects/'+project.id);
 await page.getByRole('button',{name:'项目位置与名称',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'整理项目',exact:true});
 await expect(dialog.getByRole('combobox',{name:'文件夹',exact:true})).toBeEnabled({timeout:60000});
 return dialog;
}

test('整理项目字体、圆角、顶层下拉和键盘保存',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const dialog=await fixture(page),control=dialog.getByRole('combobox',{name:'文件夹',exact:true});
 await expect(dialog).toHaveCSS('border-radius','24px');
 const name=dialog.getByLabel('项目名称');
 expect(await name.evaluate(el=>getComputedStyle(el).fontFamily)).toBe(await control.evaluate(el=>getComputedStyle(el).fontFamily));
 expect(await name.evaluate(el=>getComputedStyle(el).fontSize)).toBe(await control.evaluate(el=>getComputedStyle(el).fontSize));
 await page.screenshot({path:'test-results/project-organize-polished.png',animations:'disabled'});
 await control.focus();await page.keyboard.press('ArrowDown');
 const list=page.getByRole('listbox',{name:'文件夹选项',exact:true});
 await expect(list).toBeVisible();
 await expect(list.getByRole('option',{name:'不归入文件夹',exact:true})).toHaveAttribute('aria-selected','true');
 expect(await list.evaluate(el=>el.matches(':popover-open'))).toBe(true);
 const fieldRect=(await control.boundingBox())!,listRect=(await list.boundingBox())!;
 expect(Math.abs(fieldRect.width-listRect.width)).toBeLessThan(3);
 expect(listRect.x).toBeGreaterThanOrEqual(0);
 await page.screenshot({path:'test-results/project-folder-picker.png',animations:'disabled'});
 await page.keyboard.press('End');await page.keyboard.press('Enter');
 await expect(control).toContainText('应用工具');await expect(control).toBeFocused();await expect(list).toBeHidden();
 await control.press('ArrowDown');await control.press('Escape');
 await expect(list).toBeHidden();await expect(dialog).toBeVisible();await expect(control).toBeFocused();
 await control.click();await dialog.getByLabel('项目名称').click();await expect(list).toBeHidden();
 await control.press('ArrowDown');await control.press('Tab');await expect(list).toBeHidden();
 await dialog.getByRole('button',{name:'保存',exact:true}).click();await expect(dialog).toBeHidden();
 await expect(page.getByRole('navigation',{name:'项目位置'})).toContainText('应用工具');
 expect(errors).toEqual([]);
});

test('手机下拉不溢出，选择项有44px点击区域',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 const dialog=await fixture(page);
 await dialog.getByRole('combobox',{name:'所属空间',exact:true}).click();
 const list=page.getByRole('listbox',{name:'所属空间选项',exact:true});await expect(list).toBeVisible();
 const rect=(await list.boundingBox())!;expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(390);
 expect((await list.getByRole('option',{name:'个人空间',exact:true}).boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await list.getByRole('option',{name:'个人空间',exact:true}).click();
 await dialog.getByRole('combobox',{name:'文件夹',exact:true}).click();
 await page.getByRole('option',{name:'网站作品',exact:true}).click();
 await expect(dialog.getByRole('combobox',{name:'文件夹',exact:true})).toContainText('网站作品');
 await expect(dialog).toHaveCSS('border-radius','24px');
 await page.screenshot({path:'test-results/project-organize-mobile-polished.png',animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('无Popover与Anchor支持时仍能选择、Escape关闭与恢复焦点',async({page})=>{
 await page.addInitScript(()=>{Reflect.deleteProperty(HTMLElement.prototype,'popover');const supports=CSS.supports.bind(CSS);CSS.supports=((property:string,value?:string)=>property==='position-area'?false:value===undefined?supports(property):supports(property,value)) as typeof CSS.supports;});
 await page.emulateMedia({reducedMotion:'reduce'});
 const dialog=await fixture(page),control=dialog.getByRole('combobox',{name:'文件夹',exact:true});
 await control.click();const list=page.getByRole('listbox',{name:'文件夹选项',exact:true});await expect(list).toBeVisible();
 await expect(list).not.toHaveAttribute('popover','auto');
 const field=(await control.boundingBox())!,popup=(await list.boundingBox())!;
 expect(Math.abs(field.x-popup.x)).toBeLessThan(3);
 await list.getByRole('option',{name:'网站作品',exact:true}).click();await expect(control).toContainText('网站作品');
 await control.press('ArrowDown');await control.press('Escape');await expect(list).toBeHidden();await expect(control).toBeFocused();await expect(dialog).toBeVisible();
});
