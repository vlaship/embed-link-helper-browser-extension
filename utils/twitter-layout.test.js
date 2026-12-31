/**
 * @jest-environment-options {"url": "https://x.com/home"}
 *
 * Regression tests for the X layout without data-testid / <time> / role="article",
 * where every share menu item sits in its own wrapper element.
 */

window.Logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };

const Detector = require('./share-menu-detector');
const Injector = require('./share-menu-injector');
const { extractTweetUrl } = require('./post-url-extractor');

const row = (label) =>
  `<div><div role="menuitem" class="native-row"><span><svg></svg></span><div>${label}</div></div></div>`;
const menuHtml = (...labels) => `<div role="menu"><div>${labels.map(row).join('')}</div></div>`;
const post = (id, body = '') => `
  <article id="p${id}">
    <a href="/user${id}">user</a>${body}
    <a href="/user${id}/status/${id}">1h</a>
    <button aria-label="Share"><svg></svg></button>
  </article>`;

const labelsOf = (menu) => [...menu.querySelectorAll('[role="menuitem"]')].map((i) => i.textContent.trim());

afterEach(() => {
  document.body.innerHTML = '';
  window.history.pushState({}, '', '/home');
});

describe('post detection', () => {
  test('finds the post whose share button was clicked', () => {
    document.body.innerHTML = post(1) + post(2) + post(3) + menuHtml('Copy link');
    const observer = Detector.observeShareMenus('twitter', jest.fn());
    document.querySelector('#p2 svg').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const found = Detector.findAssociatedPost(document.querySelector('[role="menu"]'), 'twitter');
    observer.disconnect();
    expect(found && found.id).toBe('p2');
  });

  describe('X opens the menu on press, before "click", and mounts it unpositioned', () => {
    let observer;
    beforeEach(() => { observer = Detector.observeShareMenus('twitter', jest.fn()); });
    afterEach(() => observer.disconnect());
    const press = (selector) => document.querySelector(selector)
      .dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    const found = () => Detector.findAssociatedPost(document.querySelector('[role="menu"]'), 'twitter');

    test('uses the pressed post, not the previously clicked one', () => {
      document.body.innerHTML = post(1) + post(2) + menuHtml('Copy link');
      press('#p1 svg');
      document.querySelector('#p1 svg').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      press('#p2 svg');
      expect(found().id).toBe('p2');
    });

    test('does not guess a post for menus opened outside posts', () => {
      document.body.innerHTML = post(1) + '<button id="account">me</button>' + menuHtml('Log out');
      press('#account');
      expect(found()).toBeNull();
    });

    test('photo viewer: the share button outside posts means the open post', () => {
      window.history.pushState({}, '', '/user2/status/2/photo/1');
      document.body.innerHTML = post(1) + post(2) +
        '<div role="dialog"><button id="viewer" aria-label="Share"></button></div>' + menuHtml('Copy link');
      press('#viewer');
      expect(found().id).toBe('p2');
    });
  });

  test('tracks right-clicked photos', () => {
    document.body.innerHTML = post(1, '<a href="/user1/status/1/photo/1"><img src="https://pbs.twimg.com/media/A"></a>');
    const img = document.querySelector('img');
    img.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
    expect(Detector.getRecentContextImage()).toBe(img);
  });
});

describe('post URL', () => {
  const photo = '<a href="/user1/status/1/photo/1"><img></a>';

  test('prefers the permalink over a preceding photo link', () => {
    document.body.innerHTML = post(1, photo);
    expect(extractTweetUrl(document.querySelector('article'))).toBe('https://x.com/user1/status/1');
  });

  test('strips the photo suffix when there is no permalink', () => {
    document.body.innerHTML = `<article>${photo}</article>`;
    expect(extractTweetUrl(document.querySelector('article'))).toBe('https://x.com/user1/status/1');
  });

  test('on a post page, a quoted post does not win over the open post', () => {
    window.history.pushState({}, '', '/user1/status/1');
    document.body.innerHTML = post(1, '<a href="/quoted/status/9">2h</a>');
    expect(extractTweetUrl(document.querySelector('article'))).toBe('https://x.com/user1/status/1');
  });

  test('on a post page, a reply quoting the open post keeps its own URL', () => {
    window.history.pushState({}, '', '/user1/status/1');
    document.body.innerHTML = post(1) +
      '<article><a href="/r/status/5">1m</a><a href="/user1/status/1">1h</a></article>';
    expect(extractTweetUrl(document.querySelectorAll('article')[1])).toBe('https://x.com/r/status/5');
  });
});

describe('menu injection', () => {
  const inject = (label, showIcon) => {
    const menu = document.querySelector('[role="menu"]');
    const item = Injector.createEmbedLinkMenuItem('https://x.com/a/status/1', 'fixvx.com', 'twitter', label, showIcon);
    return { menu, item, ok: Injector.injectMenuItem(item, menu, 'twitter') };
  };

  test('inserts right after a wrapped "Copy link", styled like it', () => {
    document.body.innerHTML = menuHtml('Send via Chat', 'Copy link', 'Share post via …');
    const { menu, item, ok } = inject();
    expect(ok).toBe(true);
    expect(labelsOf(menu)).toEqual(['Send via Chat', 'Copy link', 'Copy embed link', 'Share post via …']);
    expect(item.classList.contains('native-row')).toBe(true);
    expect(item.querySelectorAll('svg')).toHaveLength(1);
  });

  test('works when "Copy link" is the last item', () => {
    document.body.innerHTML = menuHtml('Send via Chat', 'Copy link');
    expect(labelsOf(inject().menu)).toEqual(['Send via Chat', 'Copy link', 'Copy embed link']);
  });

  test('works in the single-item photo menu', () => {
    document.body.innerHTML = menuHtml('Copy photo link');
    const { menu, item, ok } = inject('Copy image', false);
    expect(ok).toBe(true);
    expect(labelsOf(menu)).toEqual(['Copy image', 'Copy photo link']);
    expect(item.classList.contains('native-row')).toBe(true);
  });
});
