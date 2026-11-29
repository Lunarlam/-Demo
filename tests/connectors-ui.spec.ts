import {test, expect, type Page} from '@playwright/test';
import type {ConnectorStatus} from '../src/lib/connectors';
import {templates} from '../src/lib/templates';

test.setTimeout(300000); // Next dev 首次编译在部分机器上会超过默认 120s

async function mockSettings(page: Page) {
  let status: ConnectorStatus = {configured: false, connector: null, name: null, hasToken: false, note: null};
  const model = {modelConfigured: true, source: 'builtin', model: 'test-build-model', builtin: {configured: true, model: 'test-build-model', protocol: 'chat', reasoning: 'none'}, custom: {configured: false, model: null, baseURL: '', protocol: 'chat', reasoning: 'none', hasKey: false}};
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === '/api/status' || path === '/api/model-settings') return route.fulfill({json: model});
    if (path === '/api/navigation') return route.fulfill({json:{spaces:[{id:'ui-space',name:'个人空间',is_default:1,created:0}],current:{id:'ui-space',name:'个人空间',is_default:1,created:0},folders:[],projects:[],recent:[]}});
    if (path === '/api/projects/ui-project/location' || path === '/api/projects/ui-project/visit') return route.fulfill({json:{workspace_id:'ui-space',workspace_name:'个人空间',folder_id:null,folder_name:null,visited:0}});
    if (path === '/api/projects') return route.fulfill({json: []});
    if (path === '/api/projects/ui-project') return route.fulfill({json: {project: {id: 'ui-project', title: 'UI 验证项目', head: null, updated: 0}, messages: [], runs: [], events: [], versions: []}});
    if (path === '/api/connectors/test') {
      const input = request.postDataJSON();
      if (input.token === 'invalid-ui-token') return route.fulfill({status: 401, json: {error: '连接器拒绝了 Token，请检查密钥'}});
      return route.fulfill({json: {ok: true, server: 'test-mcp', tools: [{name: 'search_documents', description: '检索文档'}]}});
    }
    if (path === '/api/connectors/clear') {
      status = {configured: false, connector: null, name: null, hasToken: false, note: null};
      return route.fulfill({json: status});
    }
    if (path === '/api/connectors') {
      if (request.method() === 'POST') {
        const input = request.postDataJSON();
        status = {configured: true, connector: input.connector, name: input.connector, hasToken: !!input.token, note: null};
      }
      return route.fulfill({json: status});
    }
    return route.continue();
  });
}

test('模型在输入框底部，连接器搜索、详情、验证和返回可用', async ({page}) => {
  await mockSettings(page);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('.composer-model .model-settings-trigger')).toBeVisible();
  await expect(page.locator('.connector-trigger .cx-flow-track')).toHaveCSS('animation-name', 'cx-flow');
  await page.addStyleTag({content: '*,*::before,*::after{animation:none!important;transition:none!important}'});
  await page.getByRole('button', {name: '模型设置'}).click();
  await expect(page.getByRole('menu', {name: '选择构建模型'})).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.screenshot({animations:'disabled', path: 'test-results/model-menu-desktop.png'});
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', {name: '选择构建模型'})).toHaveCount(0);
  await expect(page.locator('.home-nav .model-settings-trigger, .home-nav .connector-trigger')).toHaveCount(0);
  const text = (await page.getByRole('textbox', {name: '描述你想创建的应用', exact: true}).boundingBox())!;
  const model = (await page.getByRole('button', {name: '模型设置'}).boundingBox())!;
  const connector = (await page.getByRole('button', {name: '连接器设置'}).boundingBox())!;
  const composer = (await page.locator('.home-composer').boundingBox())!;
  expect(model.y).toBeGreaterThanOrEqual(text.y + text.height);
  expect(connector.y).toBeLessThan(text.y);
  expect(Math.abs(connector.y + connector.height - composer.y)).toBeLessThan(3);
  expect(connector.x + connector.width).toBeLessThan(composer.x + composer.width);
  await expect(page.locator('.connector-trigger .cx-flow-set')).toHaveCount(2);
  await expect(page.locator('.connector-trigger .cx-flow .cx-service-icon')).toHaveCount(18);
  await page.screenshot({animations:'disabled', path: 'test-results/composer-controls-desktop.png'});
  await page.getByRole('button', {name: '连接器设置'}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('searchbox', {name: '搜索连接器'})).toBeFocused();
  await expect(dialog.locator('.cx-card')).toHaveCount(10);
  await expect(dialog.locator('.cx-card .cx-service-icon')).toHaveCount(10);
  await expect(dialog.locator('.cx-card .cx-brand-img')).toHaveCount(7);
  expect(await dialog.locator('.cx-card .cx-brand-img').evaluateAll(nodes => nodes.every(node => {
    const image = node as HTMLImageElement;
    return image.complete && image.naturalWidth > 0;
  }))).toBe(true);
  await page.screenshot({animations:'disabled', path: 'test-results/connectors-catalog-desktop.png'});
  await dialog.getByRole('searchbox').fill('不存在的服务');
  await expect(dialog.locator('.cx-empty h2')).toHaveText('没有找到匹配的连接器');
  await expect(dialog.locator('.cx-card')).toHaveCount(0);
  await dialog.getByRole('searchbox').fill('GitHub');
  await expect(dialog.locator('.cx-card')).toHaveCount(1);
  await dialog.getByRole('button', {name: '配置 GitHub', exact: true}).click();
  await expect(dialog.getByRole('heading', {name: '配置 GitHub'})).toBeVisible();
  await expect(dialog.getByRole('button', {name: '返回连接器'})).toBeFocused();
  await expect(dialog.getByRole('link', {name: '创建 GitHub Personal Access Token'})).toBeVisible();
  await dialog.getByRole('button', {name: '连接并保存'}).click();
  await expect(dialog.getByLabel('Bearer Token')).toBeFocused();
  await dialog.getByLabel('Bearer Token').fill('invalid-ui-token');
  await dialog.getByRole('button', {name: '连接并保存'}).click();
  await expect(dialog.getByRole('alert')).toContainText('拒绝了 Token');
  await dialog.getByLabel('Bearer Token').fill('valid-ui-token');
  await dialog.getByRole('button', {name: '显示 Token'}).click();
  await expect(dialog.getByLabel('Bearer Token')).toHaveAttribute('type', 'text');
  await dialog.getByRole('button', {name: '隐藏 Token'}).click();
  await expect(dialog.getByLabel('Bearer Token')).toHaveAttribute('type', 'password');
  await dialog.getByRole('button', {name: '连接并保存'}).click();
  await expect(dialog.getByText('连接验证通过，配置已保存。')).toBeVisible();
  await expect(dialog.getByLabel('Bearer Token')).toHaveValue('');
  await expect(dialog.locator('.cx-tools')).toContainText('search_documents');
  await page.screenshot({animations:'disabled', path: 'test-results/connector-detail-desktop.png'});
  await dialog.getByRole('button', {name: '返回连接器'}).click();
  await expect(dialog.locator('.cx-badge')).toContainText('已配置');
  await expect(dialog.getByRole('searchbox')).toHaveValue('GitHub');
  await dialog.getByRole('searchbox').fill('');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', {name: '连接器设置'})).toBeFocused();
  await expect(page.getByRole('button', {name: '发现', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.project-grid .project-card')).toHaveCount(4);
  await expect(page.locator('.discovery-grid .preview-card')).toHaveCount(4);
  await expect(page.locator('.discovery-grid svg[role="img"]')).toHaveCount(4);
  await expect(page.locator('.discovery-grid .art-orbit')).toHaveCount(0);
  await page.getByRole('button', {name: '查看全部', exact: true}).click();
  await expect(page.locator('.project-grid .project-card')).toHaveCount(8);
  await expect(page.locator('.discovery-grid svg[role="img"]')).toHaveCount(8);
  await page.locator('.discovery-grid').scrollIntoViewIfNeeded();
  await page.locator('.discovery-grid').screenshot({animations:'disabled', path: 'test-results/discover-all-desktop.png'});
  await page.getByRole('button', {name: '收起', exact: true}).click();
  await page.locator('.discovery-grid').scrollIntoViewIfNeeded();
  await page.screenshot({animations:'disabled', path: 'test-results/workspace-tabs-desktop.png'});
  await page.getByRole('button', {name: '使用任务看板示例', exact: true}).click();
  await expect(page.getByRole('textbox', {name: '描述你想创建的应用', exact: true})).toHaveValue(templates[3].prompt);
  await page.getByRole('button', {name: '项目', exact: true}).click();
  await expect(page.locator('.workspace-empty')).toBeVisible();
  await page.getByRole('button', {name: '模板', exact: true}).click();
  await expect(page.locator('.template-grid .template-card')).toHaveCount(6);
  await expect(page.locator('.template-grid > article.template-card')).toHaveCount(6);
  await expect(page.locator('.template-grid svg[role="img"]')).toHaveCount(6);
  expect(await page.locator('.template-grid svg[role="img"]').evaluateAll(nodes => nodes.every(node => !!node.getAttribute('aria-label')))).toBe(true);
  await expect(page.locator('.template-grid a.template-source')).toHaveCount(3);
  expect(await page.locator('.template-grid a.template-source').evaluateAll(nodes => nodes.every(node => node.getAttribute('target') === '_blank' && (node.getAttribute('rel') || '').includes('noopener')))).toBe(true);
  await page.locator('.template-grid').scrollIntoViewIfNeeded();
  await page.screenshot({animations:'disabled', path: 'test-results/templates-desktop.png'});
  await page.getByRole('button', {name: '使用 TailAdmin 数据工作台模板', exact: true}).click();
  await expect(page.getByRole('textbox', {name: '描述你想创建的应用', exact: true})).toHaveValue(templates[0].prompt);
  await page.setViewportSize({width: 390, height: 844});
  expect(await page.locator('.template-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.template-grid').scrollIntoViewIfNeeded();
  await page.screenshot({animations:'disabled', path: 'test-results/templates-mobile.png'});
  await page.getByRole('button', {name: '发现', exact: true}).click();
  await expect(page.locator('.discovery-grid .preview-card')).toHaveCount(4);
  expect(await page.locator('.discovery-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.discovery-grid').scrollIntoViewIfNeeded();
  await page.screenshot({animations:'disabled', path: 'test-results/discover-mobile.png'});
  await page.setViewportSize({width: 1440, height: 1000});
  await page.getByRole('button', {name: '发现', exact: true}).click();
  expect(errors).toEqual([]);
});

test('移动端和工作区的连接器位置及单列弹窗', async ({page}) => {
  await mockSettings(page);
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/');
  await expect(page.getByRole('button', {name: '模型设置'})).toBeVisible();
  await page.screenshot({animations:'disabled', path: 'test-results/composer-controls-mobile.png'});
  await page.getByRole('button', {name: '连接器设置'}).click();
  expect(await page.locator('.cx-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({animations:'disabled', path: 'test-results/connectors-catalog-mobile.png'});
  await page.keyboard.press('Escape');
  await page.goto('/projects/ui-project');
  await page.getByRole('button', {name: '对话', exact: true}).click();
  await expect(page.locator('.chat-bottom .model-settings-trigger')).toBeVisible();
  await expect(page.locator('.chat-bottom .connector-trigger')).toBeVisible();
  await expect(page.locator('.workspace-nav .model-settings-trigger, .workspace-nav .connector-trigger')).toHaveCount(0);
  await page.getByRole('button', {name: '模型设置'}).click();
  await expect(page.getByRole('menu', {name: '选择构建模型'})).toBeVisible();
  await page.getByRole('menuitem', {name: '配置自定义模型'}).click();
  const modelDialog = page.getByRole('dialog', {name: '配置自定义模型'});
  await expect(modelDialog).toBeVisible();
  await expect(modelDialog.getByText('Anthropic')).toBeVisible();
  await expect(modelDialog.getByText('Ollama')).toBeVisible();
  await expect(modelDialog.locator('.provider-mark img')).toHaveCount(6);
  await page.screenshot({animations:'disabled', path: 'test-results/providers-cards.png'});
  expect(await modelDialog.locator('.provider-mark img').evaluateAll(nodes => nodes.every(node => {
    const image = node as HTMLImageElement;
    return image.complete && image.naturalWidth > 0;
  }))).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: '连接器设置'}).click();
  await page.getByRole('button', {name: '配置 自定义 MCP', exact: true}).click();
  await expect(page.getByLabel('MCP 端点 URL')).toBeVisible();
  await expect(page.getByLabel('Bearer Token')).toHaveValue('');
  await page.screenshot({animations:'disabled', path: 'test-results/connector-detail-mobile.png'});
});
