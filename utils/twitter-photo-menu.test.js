/**
 * @jest-environment-options {"url": "https://x.com/user1/status/1"}
 *
 * Runs the real modules together: right-click on a photo -> X mounts its menu -> items appear.
 */

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('adds image items to the photo context menu', async () => {
  const config = { twitter: { enabled: true, targetHostname: 'fixvx.com' }, instagram: { enabled: true, targetHostname: 'x' } };
  window.Logger = { initLogger: jest.fn(), log: jest.fn(), warn: jest.fn(), error: jest.fn() };
  window.ClipboardManager = { copyToClipboard: jest.fn().mockResolvedValue(true) };
  global.chrome = { storage: { onChanged: { addListener: jest.fn(), removeListener: jest.fn() } } };
  HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 90, left: 0, top: 0, right: 200, bottom: 90 });

  require('./url-transformer');
  require('./post-url-extractor');
  require('./feedback-manager');
  require('./share-menu-detector');
  require('./share-menu-injector');
  const { initializeShareMenuIntegration } = require('./share-menu-integration');
  const integration = await initializeShareMenuIntegration({
    platform: 'twitter', platformKey: 'twitter', getConfig: async () => config
  });

  document.body.innerHTML = `<article><a href="/user1/status/1/photo/1">
    <img src="https://pbs.twimg.com/media/ABC?format=jpg&name=small"></a></article>`;
  document.querySelector('img').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));

  const row = (label) => `<div><div role="menuitem"><span><svg></svg></span><div>${label}</div></div></div>`;
  const portal = document.createElement('div');
  portal.innerHTML = `<div role="presentation"><div role="menu"><div>${row('Copy photo link')}${row('Post photo')}</div></div></div>`;
  document.body.appendChild(portal);
  await flush();

  const items = [...portal.querySelectorAll('[role="menuitem"]')];
  expect(items.map((i) => i.textContent.trim())).toEqual(['Copy image', 'Copy image link', 'Copy photo link', 'Post photo']);

  items[1].click();
  await flush();
  expect(window.ClipboardManager.copyToClipboard).toHaveBeenCalledWith('https://pbs.twimg.com/media/ABC?format=jpg&name=orig');
  integration.cleanup();
});
