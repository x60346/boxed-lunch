'use strict';
// 所有畫面。規則和計算都在 core.js，資料庫在 store.js。
(() => {
  const C = BentoCore;

  // 資料沒變時，沿用算好的結果（速度測試：3 年的資料，算一次全部花費約 0.02 秒，手機上更久）。
  // 每次儲存或還原，state 都會換成新的物件，所以只要 state 不同就重算，不會用到舊的結果。
  // 算好的結果只能讀，不能修改。
  function cached(compute) {
    let seen = null;
    const results = new Map();
    return (data, key = '') => {
      if (data !== seen) {
        seen = data;
        results.clear();
      }
      if (!results.has(key)) results.set(key, compute(data, key));
      return results.get(key);
    };
  }
  const summaryOf = cached((data, month) => C.summarize(data, month));
  const freeBatches = cached((data) => C.freeByBatch(data));
  const freeCooks = cached((data) => C.freeByCook(data));
  const stockTotals = cached((data) => {
    const free = freeBatches(data);
    const totals = new Map();
    for (const batch of data.batches) totals.set(batch.materialId, (totals.get(batch.materialId) ?? 0) + free.get(batch.id));
    return totals;
  });
  const stockLeft = (data, materialId) => stockTotals(data).get(materialId) ?? 0;
  const Store = BentoStore;
  const Icons = BentoIcons;
  const METHODS = ['炒', '煎', '燙', '蒸', '水煮', '烤', '炸', '涼拌', '生食', '滷'];
  // 底部選單的順序：便當在中間，圖示較大（主要畫面）。圖示是自己畫的線條，f 是可以填色的部分。
  const TABS = [
    ['list', '總覽', '<path class="f" d="M5.5 8c7-.8 14-.6 21-.2.6 6.4.5 12.5 0 18.7-7 .7-14 .6-21 .1-.6-6.3-.5-12.4 0-18.6z"/><path d="M11 4.2l.2 5.5M21 4l-.2 5.8"/><path d="M5.4 14c7 .4 14-.3 21.3.1M11 20l2.5.1M18.5 19.8l2.6.2"/>'],
    ['stock', '庫存', '<path class="f" d="M8.5 4.5c5-.6 10-.5 15.2 0 .5 7.8.4 15.4-.1 23-5 .5-10 .4-15 0-.6-7.7-.5-15.3-.1-23z"/><path d="M8.3 13.3c5 .5 10-.2 15.4.1M12 8l.1 2.4M12 17l-.1 4.5"/>'],
    ['box', '便當', '<path class="f" d="M4 9.5c.2-1.9 1.6-2.5 3.5-2.6 6-.4 12-.3 17.6.1 2 .2 3 1 3.1 2.8.3 4.3.3 8.5-.1 12.7-.2 1.8-1.3 2.5-3 2.6-6 .4-12 .3-18-.1-2.1-.2-3.1-1-3.2-2.7-.3-4.3-.2-8.5.1-12.8z"/><path d="M15.6 7.2c.4 6 .3 12-.1 17.6M15.8 15.6c4 .4 8-.1 12.2.2"/>'],
    ['money', '記帳', '<path class="f" d="M6.5 4.6c6.5-.5 12.7-.4 19 0 .6 7.6.5 15.2 0 22.8-6.4.6-12.6.5-19 0-.5-7.6-.5-15.2 0-22.8z"/><path d="M11.3 4.6c.4 7.6.3 15.2 0 22.8M15 11c2.5.3 4.6-.1 7 .1M15 16.3c2 .2 4-.1 6 0"/>'],
    ['settings', '設定', '<path d="M4 10.2c8-.4 16 .3 24-.1M4 22c8 .4 16-.2 24 .1"/><path class="f" d="M20 6.2c2.3-.1 3.9 1.6 3.8 3.9-.1 2.2-1.7 3.8-3.9 3.7-2.2 0-3.7-1.7-3.7-3.9.1-2.1 1.7-3.6 3.8-3.7z"/><path class="f" d="M12 18.2c2.3-.1 3.9 1.6 3.8 3.9-.1 2.2-1.7 3.8-3.9 3.7-2.2 0-3.7-1.7-3.7-3.9.1-2.1 1.7-3.6 3.8-3.7z"/>'],
  ];
  // 按鈕裡的小線條圖示。
  const ICO = {
    plus: '<path d="M12 4.5v15M4.5 12h15"/>',
    edit: '<path d="M4 20l1.2-4.4L15.6 5.2l3.2 3.2L8.4 18.8zM13.4 7.4l3.2 3.2"/>',
    trash: '<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 10.5v6M14 10.5v6"/>',
    fridge: '<path d="M7 3.5h10v17H7zM7 10h10M10 6v2M10 13v3"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.5M4.5 12h.5M4.5 18h.5"/>',
    calendar: '<path d="M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4"/>',
    grid: '<path d="M5 5h5.5v5.5H5zM13.5 5H19v5.5h-5.5zM5 13.5h5.5V19H5zM13.5 13.5H19V19h-5.5z"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    ai: '<path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9zM18.5 16v4M16.5 18h4"/>',
    alert: '<path d="M12 4l9 16H3zM12 10v4.5M12 17v.5"/>',
    share: '<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5v7h14v-7"/>',
    copy: '<path d="M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4"/>',
    camera: '<path d="M3.5 8h4l1.5-2.5h6L16.5 8h4v11h-17zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7"/>',
  };
  function ico(name) {
    const span = document.createElement('span');
    span.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICO[name]}</svg>`; // 固定的圖案，沒有使用者輸入。
    return span.firstChild;
  }
  const DELETE_MODES = [['return', '退回庫存'], ['other', '記為其他料理'], ['waste', '記為丟掉']];
  const CARD_PAGE = 30;
  const MAX_PORTION_DOTS = 30; // 份數更多時只顯示數字（第二輪審查：一百萬份會畫不出來）。

  let state = null;
  let tab = 'box';
  let draft = null; // 正在編輯的便當，按「儲存便當」後才會存進資料庫。
  let draftBase = '';
  let selected = null; // 便當盒裡選取的是第幾道菜（B9）。
  let busy = false;
  let stale = false; // 有最新資料還沒顯示，要等編輯畫面關閉後再更新。
  let missed = false; // 儲存期間收到更新通知，儲存後要再讀取一次。
  let storage = 'unknown';
  let waitingWorker = null;
  let offlineReady = false;
  const view = { list: 'calendar', day: '', month: '', cards: CARD_PAGE, stock: 'materials', money: 'actual', moneyMonth: '' };

  // ---------- 小工具 ----------

  const $ = (id) => document.getElementById(id);
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const pad = (n) => String(n).padStart(2, '0');
  const dateText = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => dateText(new Date());
  const time = () => ({ today: today(), now: Date.now() });
  const money = (value) => `${C.formatMoney(value ?? 0n)} 元`;
  const amount = (material, tenths) => `${C.formatTenths(tenths)}${material.unit}`;
  const materialOf = (id) => state.materials.find((one) => one.id === id);
  const sumOf = (list, key) => list.reduce((all, one) => all + one[key], 0);
  const sheetOpen = () => Boolean(document.querySelector('dialog[open]'));
  const monthLabel = (month) => `${Number(month.slice(0, 4))} 年 ${Number(month.slice(5))} 月`;
  const tenthsText = (value) => (value == null ? '' : C.formatTenths(value));
  // 「12月2日（三）」
  function dayLabel(date) {
    const [y, m, d] = date.split('-').map(Number);
    return `${m}月${d}日（${'日一二三四五六'[new Date(y, m - 1, d).getDay()]}）`;
  }

  function shiftMonth(month, step) {
    const [y, m] = month.split('-').map(Number);
    return dateText(new Date(y, m - 1 + step, 1)).slice(0, 7);
  }

  // 建立畫面元素。文字一律當成純文字，不會被當成網頁程式執行。
  function h(tag, props = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null || value === false) continue;
      if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
      else if (key === 'class') element.className = value;
      else if (key === 'style') for (const [name, one] of Object.entries(value)) { if (name.startsWith('--')) element.style.setProperty(name, one); else element.style[name] = one; }
      else if (key === 'value') continue; // 選項加進去以後才能設定。
      else element.setAttribute(key, value === true ? '' : value);
    }
    element.append(...children.flat(Infinity).filter((child) => child != null && child !== false));
    if (props.value != null) element.value = props.value;
    return element;
  }

  const button = (label, onclick, kind = '', more = {}) => h('button', { type: 'button', class: kind, onclick, ...more }, label);
  const field = (label, input) => h('label', { class: 'field' }, label, input);
  const numberInput = (props) => h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 9, ...props });
  const priceInput = (props) => h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 8, ...props });
  const textInput = (props) => h('input', { type: 'text', autocomplete: 'off', ...props });
  const empty = (text) => h('p', { class: 'empty' }, text);

  // 一組只能選一個的按鈕。
  function choices(label, options, value, onpick, { kind = '', hideLabel = false, draw } = {}) {
    const buttons = options.map(([key, text]) => h('button', {
      type: 'button',
      'data-key': key,
      'aria-pressed': String(key === value),
      onclick: () => {
        buttons.forEach((one) => one.setAttribute('aria-pressed', String(one.dataset.key === key)));
        onpick(key);
      },
    }, draw ? [draw(key), h('span', {}, text)] : text));
    return h('fieldset', { class: `choices ${kind}`, 'aria-label': label }, !hideLabel && h('legend', {}, label), buttons);
  }

  let toastTimer = 0;
  function toast(text) {
    clearTimeout(toastTimer);
    document.querySelectorAll('.sheet-toast').forEach((one) => one.remove());
    $('toast').textContent = '';
    // 編輯畫面會蓋住一般訊息，所以有開啟時要放在編輯畫面裡。
    const sheet = [...document.querySelectorAll('dialog[open]')].at(-1);
    const target = sheet ? sheet.appendChild(h('div', { class: 'sheet-toast', role: 'status' })) : $('toast');
    target.textContent = text;
    toastTimer = setTimeout(() => {
      if (sheet) target.remove();
      else target.textContent = '';
    }, 5000);
  }

  function explain(error) {
    if (error instanceof C.RuleError) return error.message;
    console.error(error);
    if (error instanceof Store.DataProblem) return `資料有問題，所以沒有儲存：${error.message}。原本的資料沒有改動。`;
    if (error?.name === 'QuotaExceededError') return '手機空間不足，沒有儲存。原本的資料沒有改動。';
    return `沒有儲存成功，原本的資料沒有改動。（${error?.message ?? '原因不明'}）`;
  }

  // 打開編輯畫面。按返回鍵或 Esc，等於按右上角的關閉。
  // back：從另一個畫面打開時，左上角有「返回」，回到原本的畫面（試用回饋第四輪 12）。
  function openSheet(title, build, { small = false, isChanged = () => false, onclose, back } = {}) {
    const body = h('div', { class: 'body stack' });
    const footer = h('footer');
    for (const one of [body, footer]) {
      const add = one.append.bind(one);
      one.append = (...items) => add(...items.flat(Infinity).filter((item) => item != null && item !== false));
    }
    const error = h('p', { class: 'error', role: 'alert' });
    const dialog = h('dialog', { class: small ? 'small' : '', 'aria-label': title });
    const heading = h('h2', {}, title);
    let closing = false; // 是 app 自己要關閉，不是瀏覽器強制關閉。
    let asking = false; // 「放棄修改？」已經打開，不要再疊一個。
    const sheet = {
      title: heading,
      body,
      footer,
      fail: (problem) => { error.textContent = problem ? explain(problem) : ''; },
      close: () => {
        if (!dialog.isConnected) return;
        closing = true;
        dialog.close();
        dialog.remove();
        onclose?.();
        if (stale) queueMicrotask(() => { if (stale) refresh(); });
      },
      // 有修改時先問，確定放棄才關閉，再做 then。
      leave: async (then) => {
        if (busy || asking) return;
        asking = true;
        try {
          if (isChanged() && await ask('放棄修改？', '剛才修改的內容還沒有保留。', [['leave', '放棄修改', 'danger'], ['stay', '回去編輯', 'main']]) !== 'leave') return;
        } finally {
          asking = false;
        }
        sheet.close();
        then?.();
      },
    };
    const leave = sheet.leave;
    dialog.append(h('header', {}, back && button(ico('left'), () => leave(back), 'plain icon-button', { 'aria-label': '返回', id: 'sheet-back' }),
      heading, button('✕', () => leave(), 'plain icon-button', { 'aria-label': '關閉' })), body, footer);
    dialog.addEventListener('cancel', (event) => {
      if (event.target !== dialog) return;
      // 連按返回鍵時，瀏覽器不讓網頁擋住關閉；交給下面的 close 處理。
      if (!event.cancelable) return;
      event.preventDefault();
      leave();
    });
    // 瀏覽器強制關閉時：有修改就重新打開再問，沒有修改就清理乾淨。
    dialog.addEventListener('close', (event) => {
      if (event.target !== dialog || !dialog.isConnected) return;
      if (!closing && !dialog.dataset.forced && isChanged()) {
        dialog.showModal();
        leave();
        return;
      }
      sheet.close();
    });
    build(sheet);
    footer.prepend(error);
    document.body.append(dialog);
    dialog.showModal();
    return sheet;
  }

  // 顯示確認訊息，傳回按下的選項；關閉就傳回空字串。
  function ask(title, message, options) {
    return new Promise((resolve) => {
      let answer = '';
      openSheet(title, (sheet) => {
        sheet.body.append(h('p', { class: 'pre' }, message));
        sheet.footer.append(h('div', { class: 'buttons' }, options.map(([key, label, kind = '']) => button(label, () => {
          answer = key;
          sheet.close();
        }, kind, { 'data-answer': key }))));
      }, { small: true, onclose: () => resolve(answer) });
    });
  }

  // 儲存期間不能操作畫面，避免剛輸入的內容被儲存結果蓋掉。
  let focused = null;
  function setBusy(value) {
    if (value) focused = document.activeElement;
    busy = value;
    if (value) document.body.setAttribute('aria-busy', 'true');
    else document.body.removeAttribute('aria-busy');
    [$('notices'), $('view'), $('tabs'), ...document.querySelectorAll('dialog')].forEach((one) => { one.inert = value; });
    if (!value && focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
  }

  // 換成最新資料。如果資料已經還原或清除，編號可能會重複使用，所以要關閉所有舊的編輯畫面。
  function useState(next) {
    const replaced = state !== null && next.epoch !== state.epoch;
    state = next;
    if (!replaced || !sheetOpen()) return;
    document.querySelectorAll('dialog[open]').forEach((dialog) => {
      dialog.dataset.forced = '1'; // 舊資料的修改已經不能用，直接關閉，不再問。
      dialog.close();
    });
    toast('資料剛剛還原或清除過，所以關閉了編輯畫面。請重新選擇。');
  }

  // 執行會寫入資料庫的動作。同時只能執行一個，避免連按兩次就存兩筆。
  async function write(action, { sheet, done, confirm, onfail } = {}) {
    if (busy) return false;
    setBusy(true);
    sheet?.fail(null);
    let problem = null;
    try {
      useState(await action());
    } catch (error) {
      problem = error;
    } finally {
      setBusy(false);
    }
    if (missed) {
      missed = false;
      setTimeout(reload);
    }
    if (problem) {
      if (confirm && problem.code === 'CONFIRM') return confirm(problem);
      if (problem.code === 'STALE') await reload();
      if (onfail) onfail(problem);
      else if (sheet) sheet.fail(problem);
      else toast(explain(problem));
      return false;
    }
    if (storage !== 'kept') askToKeep();
    sheet?.close();
    syncDraft();
    render();
    if (done) toast(done);
    return true;
  }

  function commit(type, op, options) {
    const { epoch } = options?.from ?? state;
    return write(() => Store.commit({ type, epoch, ...op }, time()), options);
  }

  async function askToKeep() {
    try {
      storage = await navigator.storage.persist() ? 'kept' : 'refused';
    } catch {
      storage = 'unknown';
    }
    if (tab === 'settings') render();
  }

  // ---------- 這支手機的偏好（不放進備份） ----------

  const PREF = 'boxed-lunch-pref-';
  function pref(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(PREF + key);
      localStorage.setItem(PREF + key, value);
    } catch { /* 無法儲存時，維持預設值。 */ }
    return value ?? null;
  }
  const positionSetting = () => pref('position') === 'on';

  // ---------- 正在編輯的便當 ----------

  function defaultMeal() {
    const hour = new Date().getHours();
    if (hour < 10) return '早餐';
    return hour < 15 ? '午餐' : '晚餐';
  }

  function setDraft(bento) {
    selected = null;
    draft = { ...copy(bento), epoch: state.epoch };
    draftBase = JSON.stringify(draft);
  }
  // 那一天、那一餐已經有便當，就打開它；不能另外再做一個同一餐的便當。
  const newDraft = (date = today(), meal = defaultMeal()) => setDraft(bentoAt(date, meal) ?? { date, meal, memo: '', photo: null, dishes: [] });
  // 複製出來的便當還沒存過，所以就算沒再修改，也算尚未儲存。
  const isDirty = () => draft !== null && JSON.stringify(draft) !== draftBase;

  // 資料更新後，如果便當沒有修改，就換成最新內容；有修改就保留，儲存時再檢查。
  function syncDraft() {
    stale = sheetOpen();
    if (!draft || isDirty() || stale) return; // 正在編輯菜色時，不能換掉便當；關閉後會再更新。
    const latest = state.bentos.find((one) => one.id === draft.id);
    if (latest) setDraft(latest);
    else if (draft.id != null || draft.epoch !== state.epoch) newDraft();
  }

  async function canLeaveDraft() {
    if (!isDirty()) return true;
    const answer = await ask('放棄還沒儲存的便當？', '目前的便當還沒儲存。放棄後不會扣庫存，但剛才修改的內容會消失。',
      [['leave', '放棄修改', 'danger'], ['stay', '回去編輯', 'main']]);
    if (answer === 'stay' && tab !== 'box') show('box'); // 業主試用回饋 6
    return answer === 'leave';
  }

  async function openBento({ id }) {
    const find = () => state.bentos.find((one) => one.id === id);
    const isLatest = () => draft?.id === id && draft.epoch === state.epoch && draft.rev === find()?.rev;
    if (!isLatest()) {
      if (!await canLeaveDraft()) return;
      if (!find()) {
        toast('這個便當已經不在了。');
        return;
      }
      setDraft(find());
    }
    show('box');
  }

  // 先試算，不會真的儲存。
  // 試算花費。便當和資料都沒變時，沿用上次的結果。
  let lastPreview = { data: null, key: '', result: null };
  function preview(value) {
    const key = JSON.stringify([today(), value]);
    if (lastPreview.data === state && lastPreview.key === key) return lastPreview.result;
    const result = tryPreview(value);
    lastPreview = { data: state, key, result };
    return result;
  }

  function tryPreview(value) {
    if (!value.dishes.length) return { costs: [], total: 0n };
    try {
      const next = C.apply(state, { type: 'saveBento', epoch: value.epoch, draft: value }, time());
      const saved = value.id == null ? next.bentos.at(-1) : next.bentos.find((one) => one.id === value.id);
      const { costs } = C.summarize(next);
      return { costs: saved.dishes.map((dish) => costs.dish.get(dish.id) ?? 0n), total: costs.bento.get(saved.id) ?? 0n };
    } catch (error) {
      if (!(error instanceof C.RuleError)) console.error(error);
      return { costs: [], total: null, error };
    }
  }

  async function saveDraft(replace = draft.replace ?? null, done = '便當已儲存，庫存也更新了。') {
    const isNew = draft.id == null;
    const saving = copy(draft);
    delete saving.replace;
    const ids = new Set(state.bentos.map((one) => one.id));
    return write(async () => {
      const photo = saving.photo && photoCache.get(saving.photo.id);
      const next = await Store.commit({ type: 'saveBento', epoch: saving.epoch, draft: saving, ...(replace ? { replace } : {}) }, time(),
        photo ? { [saving.photo.id]: photo } : {});
      const saved = isNew ? next.bentos.filter((one) => !ids.has(one.id)).at(-1) : next.bentos.find((one) => one.id === saving.id);
      draft = { ...copy(saved), epoch: next.epoch };
      draftBase = JSON.stringify(draft);
      return next;
    }, {
      done,
      onfail: (problem) => {
        render();
        toast(problem instanceof C.RuleError ? `沒有儲存：${problem.message}` : explain(problem));
        document.querySelector('#box .dish.blocked')?.scrollIntoView({ block: 'center' });
      },
    });
  }

  async function deleteDraft() {
    const { id, rev, epoch } = draft;
    const saved = state.bentos.find((one) => one.id === id);
    if (!saved) {
      toast('這個便當已經不在了，請按「放棄修改」。');
      return;
    }
    // 要顯示真正會刪除的內容，不是還沒儲存的修改。
    const { date, meal } = saved;
    const mode = await ask('刪除這個便當？', `要刪除 ${date} 的${meal}。${isDirty() ? '還沒儲存的修改也會消失。' : ''}裡面的材料和做好的菜要怎麼處理？`,
      [...DELETE_MODES.map(([key, label]) => [key, label, 'danger']), ['', '不刪除', 'main']]);
    if (!mode) return;
    if (await ask('再確認一次', `刪除 ${date} 的${meal}，並將材料和做好的菜${DELETE_MODES.find((one) => one[0] === mode)[1]}。刪除後無法復原這個便當。`,
      [['yes', '確定刪除', 'danger'], ['', '不刪除', 'main']]) !== 'yes') return;
    if (await write(() => Store.commit({ type: 'deleteBento', epoch, id, rev, mode }, time()), { done: '便當已刪除。' })) {
      newDraft();
      render();
    }
  }

  // ---------- 便當盒 ----------

  const percent = (value, total) => `${(value / total) * 100}%`;
  const place = (dish, x = dish.x, y = dish.y) => ({
    left: percent(x, C.COLS), top: percent(y, C.ROWS), width: percent(dish.w, C.COLS), height: percent(dish.h, C.ROWS),
  });
  function dishClass(dish) {
    const { w, h: height } = dish;
    return `dish${height === 1 ? ' wide-low' : ''}${w * height >= 12 ? ' big' : ''}`;
  }

  function thumb(bento, mini = false) {
    return h('div', { class: `bento thumb${mini ? ' mini' : ''}`, 'aria-hidden': 'true' },
      h('div', { class: 'inside' }, bento.dishes.map((dish) => h('div', {
        class: 'dish', style: { ...place(dish), '--fill': Icons.color(dish.icon) },
      }, Icons.draw(dish.icon)))));
  }

  // ---------- 便當盒的操作：點選、長按拖曳、四角拉伸 ----------

  const HOLD_MS = 350; // 按住多久才開始拖曳。手指一動就算滑動畫面，不會移動菜。
  const MOVE_SLOP = 8; // 手指晃動多少 px 以內，仍然算按著不動。
  const CORNERS = [['tl', '左上角'], ['tr', '右上角'], ['bl', '左下角'], ['br', '右下角']];

  // 營養狀態的小圖示（U5）。名稱寫在格子的說明裡，螢幕閱讀器會讀出來。
  const NUTRITION_MARKS = {
    none: '<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2"/>',
    stale: '<path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    manual: '<path d="M3 13l1-3.2 7-7 2.2 2.2-7 7zM9.6 4.2l2.2 2.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    gpt: '<path d="M8 2l1.4 4.6L14 8l-4.6 1.4L8 14l-1.4-4.6L2 8l4.6-1.4z" fill="currentColor"/>',
  };
  function nutritionMark(status) {
    const mark = h('span', { class: `nut ${status === 'none' || status === 'stale' ? 'warn' : 'ok'}`, 'aria-hidden': 'true', 'data-status': status });
    mark.innerHTML = `<svg viewBox="0 0 16 16" focusable="false">${NUTRITION_MARKS[status]}</svg>`; // 固定的圖案，沒有使用者輸入。
    return mark;
  }

  // 便當盒裡沒有菜的小格。
  function emptyCells(dishes) {
    const cells = [];
    for (let y = 0; y < C.ROWS; y += 1) {
      for (let x = 0; x < C.COLS; x += 1) {
        if (!dishes.some((d) => x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h)) cells.push({ x, y });
      }
    }
    return cells;
  }

  function tapEmpty(x, y) {
    if (selected !== null) {
      selected = null; // B9：已經選取一道菜時，點空格只會取消選取。
      render();
      return;
    }
    const spot = C.addSpot(draft.dishes, x, y);
    if (spot) editDish(-1, spot);
    else toast('這裡放不下新的菜。最小是 2×2 或 3×1，可以先縮小或移動旁邊的菜。');
  }

  // 長按拖曳（B3）。拖曳中就照交換規則顯示每道菜的新位置，放開後用同一個結果。
  function enableDrag(tile, inside, index) {
    let press = null;
    let drag = null;
    const marks = [];
    const others = () => [...inside.querySelectorAll('.dish')].filter((one) => one !== tile);
    const showResult = (result, target) => {
      marks.splice(0).forEach((one) => one.remove());
      const frame = h('div', { class: `drop${result.ok ? '' : ' bad'}`, style: place(target) },
        !result.ok && h('span', { class: 'drop-label' }, '空間不足'));
      marks.push(inside.appendChild(frame));
      for (const other of others()) {
        const i = Number(other.dataset.index);
        const moved = result.ok && result.moved.includes(i);
        Object.assign(other.style, place(moved ? result.dishes[i] : draft.dishes[i]));
        other.classList.toggle('shifting', moved);
      }
      $('box-drag').textContent = result.ok ? (result.moved.length ? '放開後會交換位置。' : '放開後放在這裡。') : '空間不足，放開後會回到原位。';
    };
    const stop = () => {
      clearTimeout(press?.timer);
      press = null;
      if (!drag) return;
      drag = null;
      marks.splice(0).forEach((one) => one.remove());
      tile.classList.remove('dragging');
      tile.style.transform = '';
      inside.classList.remove('moving');
      for (const other of others()) {
        Object.assign(other.style, place(draft.dishes[Number(other.dataset.index)]));
        other.classList.remove('shifting');
      }
      $('box-drag').textContent = '';
    };
    const move = (event) => {
      const dish = draft.dishes[index];
      const area = inside.getBoundingClientRect();
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      const clamp = (value, max) => Math.min(Math.max(value, 0), max);
      const target = {
        ...dish,
        x: clamp(Math.round(dish.x + dx / (area.width / C.COLS)), C.COLS - dish.w),
        y: clamp(Math.round(dish.y + dy / (area.height / C.ROWS)), C.ROWS - dish.h),
      };
      tile.style.transform = `translate(${dx}px, ${dy}px)`;
      if (drag.target && drag.target.x === target.x && drag.target.y === target.y) return;
      drag.target = target;
      drag.result = C.dropDish(draft.dishes, index, target.x, target.y);
      showResult(drag.result, target);
    };
    const begin = () => {
      if (!press || busy) return;
      try {
        tile.setPointerCapture(press.pointer);
      } catch {
        press = null;
        return; // 手指已經離開。
      }
      drag = { x: press.x, y: press.y, target: null, result: null };
      press = null;
      tile.dataset.dragged = 'yes';
      tile.classList.add('dragging');
      inside.classList.add('moving');
      if (selected !== index) {
        selected = index; // 拿起來時同時選取。
        inside.querySelectorAll('.dish.selected').forEach((one) => one.classList.remove('selected'));
        tile.classList.add('selected');
      }
      move({ clientX: drag.x, clientY: drag.y });
    };
    tile.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0 || busy || event.target.closest('.handle')) return;
      tile.dataset.dragged = '';
      press = { x: event.clientX, y: event.clientY, pointer: event.pointerId, timer: setTimeout(begin, HOLD_MS) };
    });
    tile.addEventListener('pointermove', (event) => {
      if (press && event.pointerId === press.pointer && Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_SLOP) {
        clearTimeout(press.timer); // 在滑動畫面，不是要拖曳。
        press = null;
      }
      if (drag) move(event);
    });
    tile.addEventListener('pointerup', () => {
      const result = drag?.result;
      const index2 = index;
      const dragged = Boolean(drag);
      stop();
      if (!dragged) return;
      if (result?.ok) result.dishes.forEach((spot, i) => Object.assign(draft.dishes[i], { x: spot.x, y: spot.y }));
      selected = index2;
      render();
      if (result && !result.ok) toast('空間不足，已經放回原位。');
    });
    tile.addEventListener('pointercancel', stop);
    tile.addEventListener('contextmenu', (event) => event.preventDefault()); // 長按時不要跳出選單。
    // 拖曳時不讓瀏覽器捲動畫面；還沒開始拖曳時，可以正常滑動。
    tile.addEventListener('touchmove', (event) => {
      if (drag && event.cancelable) event.preventDefault();
    }, { passive: false });
  }

  // 四角拉伸（B10）：拉的角跟著手指，對角不動，碰到其他菜或邊界就停住。
  function enableStretch(handle, tile, inside, index, corner) {
    let active = null;
    const sizeTag = () => tile.querySelector('.size-tag');
    handle.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || busy) return;
      event.stopPropagation();
      try { handle.setPointerCapture(event.pointerId); } catch { /* 手指已經離開時，照樣可以拉。 */ }
      // 記住手指和「角所在那一格的中心」差多少。控制點比菜大一圈，從外緣按下時，
      // 只用手指的位置會直接多算一格（第二輪審查）；改成跟著手指移動的距離走。
      const dish = draft.dishes[index];
      const area = inside.getBoundingClientRect();
      const col = corner[1] === 'r' ? dish.x + dish.w - 1 : dish.x;
      const row = corner[0] === 'b' ? dish.y + dish.h - 1 : dish.y;
      const offset = {
        x: area.left + ((col + 0.5) * area.width) / C.COLS - event.clientX,
        y: area.top + ((row + 0.5) * area.height) / C.ROWS - event.clientY,
      };
      active = { pointer: event.pointerId, rect: null, offset };
      tile.classList.add('stretching');
      handle.classList.add('active');
    });
    handle.addEventListener('pointermove', (event) => {
      if (!active || event.pointerId !== active.pointer) return;
      const area = inside.getBoundingClientRect();
      const x = Math.floor(((event.clientX + active.offset.x - area.left) / area.width) * C.COLS);
      const y = Math.floor(((event.clientY + active.offset.y - area.top) / area.height) * C.ROWS);
      active.rect = C.stretchDish(draft.dishes, index, corner, x, y);
      Object.assign(tile.style, place(active.rect));
      sizeTag().textContent = `${active.rect.w}×${active.rect.h}`;
      $('box-drag').textContent = `${active.rect.w}×${active.rect.h}`;
    });
    const end = (apply) => () => {
      if (!active) return;
      const { rect } = active;
      active = null;
      tile.classList.remove('stretching');
      handle.classList.remove('active');
      $('box-drag').textContent = '';
      if (apply && rect) Object.assign(draft.dishes[index], rect);
      render();
    };
    handle.addEventListener('pointerup', end(true));
    handle.addEventListener('pointercancel', end(false));
    handle.addEventListener('click', (event) => event.stopPropagation());
    handle.addEventListener('touchmove', (event) => { if (active && event.cancelable) event.preventDefault(); }, { passive: false });
  }

  function dishTile(inside, dish, index, { problem, status }) {
    const isSelected = selected === index;
    const [statusText] = NUTRITION_LABELS[status];
    const tile = h('button', {
      type: 'button',
      class: `${dishClass(dish)}${problem ? ' blocked' : ''}${isSelected ? ' selected' : ''}`,
      'data-dish': dish.name,
      'data-index': index,
      'aria-pressed': String(isSelected),
      'aria-label': `${problem ? `${problem}，不能儲存。` : ''}${dish.name}，${dish.w}×${dish.h}，營養${statusText}。${isSelected ? '再點一次可以編輯。' : '點一下選取。'}`,
      style: { ...place(dish), '--fill': Icons.color(dish.icon) }, 'data-tex': Icons.texture(dish.icon),
      onclick: (event) => {
        if (tile.dataset.dragged === 'yes') {
          tile.dataset.dragged = '';
          return;
        }
        // 手指其實按在便當框上，手機把點擊算給旁邊的菜時，不算點這道菜（試用回饋第二輪 6）。
        if (!pressedOn(event, tile)) return;
        if (selected === index) editDish(index);
        else {
          selected = index;
          render();
        }
      },
    }, Icons.draw(dish.icon), h('div', { class: 'words' }, h('span', {}, dish.name),
      problem && h('span', { class: 'alert' }, `！${problem}`)),
    (status === 'none' || status === 'stale') && nutritionMark(status),
    h('span', { class: 'size-tag', 'aria-hidden': 'true' }));
    if (isSelected) {
      for (const [corner, name] of CORNERS) {
        const handle = h('span', { class: `handle ${corner}`, 'data-corner': corner, title: `拉${name}改大小` });
        enableStretch(handle, tile, inside, index, corner);
        tile.append(handle);
      }
    }
    enableDrag(tile, inside, index);
    return tile;
  }

  const NUTRITION_LABELS = { none: ['未計算', 'warn'], stale: ['需要重算', 'warn'], manual: ['手動填寫', 'ok'], gpt: ['ChatGPT 估算', 'ok'] };
  function nutritionTag(result) {
    const [label, kind] = NUTRITION_LABELS[result.status];
    return h('span', { class: `tag ${kind}` }, result.shared && result.values ? `${label}（按份數分配）` : label);
  }

  const nutritionRows = (values) => C.NUTRIENTS.map((one, i) => h('tr', {},
    h('th', { scope: 'row' }, one.label), h('td', {}, `${C.formatTenths(values[i])} ${one.unit}`)));

  function blockedLabel(dish, code) {
    if (code === 'DATE') return '日期不符';
    if (code === 'SHORT') return dish.source === 'cooked' ? '份數不夠' : '庫存不夠';
    return '不能儲存';
  }

  // N7：一次計算所有需要 AI 的菜。只看已經儲存的便當。
  function aiButton() {
    const asked = draft.id != null && C.aiRequest(state, 'bento', draft.id);
    if (!asked) return null;
    return button([ico('ai'), h('span', {}, `AI 計算（${asked.entries.length} 道）`)], () => {
      if (isDirty()) toast('便當有還沒儲存的修改。請先儲存或放棄，才能 AI 計算。');
      else aiSheet('bento', draft.id);
    }, 'ai-start', { id: 'ai-start' });
  }

  // ---------- 便當頁上方：一週日期列、餐別、整個月（試用回饋第三輪 2、3） ----------
  // 換日期和換餐別都是「去看那一天、那一餐」，不會搬動便當；搬便當用「移到其他日期」。
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const bentoAt = (date, meal) => state.bentos.find((one) => one.date === date && one.meal === meal);
  const hasBento = (date) => state.bentos.some((one) => one.date === date);
  function addDays(date, days) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + days);
    return dateText(d);
  }
  const weekStart = (date) => addDays(date, -new Date(`${date}T12:00:00`).getDay());

  // 切到某一天、某一餐。現在的便當還沒儲存時，先問要儲存、放棄還是回去編輯。傳回有沒有切過去。
  async function goTo(date, meal) {
    if (date === draft.date && meal === draft.meal) return true;
    if (isDirty()) {
      const answer = await ask('還沒儲存', `${dayLabel(draft.date)}${draft.meal}的便當還沒儲存。`,
        [['save', '儲存後切換', 'main'], ['leave', '放棄修改', 'danger'], ['stay', '回去編輯', '']]);
      if (answer === 'save') {
        if (!await saveDraft()) return false;
      } else if (answer !== 'leave') return false;
    }
    const saved = bentoAt(date, meal);
    setDraft(saved ?? { date, meal, memo: '', photo: null, dishes: [] });
    render();
    return true;
  }

  function dateNav() {
    const start = weekStart(draft.date);
    const [y, m] = draft.date.split('-').map(Number);
    return [
      h('div', { class: 'month-row' },
        button(ico('left'), () => goTo(addDays(draft.date, -7), draft.meal), 'icon-button', { id: 'prev-week', 'aria-label': '上一週' }),
        button([h('span', {}, `${y}年${m}月`), ico('down')], monthSheet, 'month', { id: 'month-pick', 'aria-label': `${y}年${m}月，選日期` }),
        draft.date !== today() && button('今天', () => goTo(today(), draft.meal), 'to-today', { id: 'to-today' }),
        button(ico('right'), () => goTo(addDays(draft.date, 7), draft.meal), 'icon-button', { id: 'next-week', 'aria-label': '下一週' })),
      h('div', { class: 'week-strip', role: 'group', 'aria-label': '這一週' }, Array.from({ length: 7 }, (_, i) => {
        const date = addDays(start, i);
        return h('button', {
          type: 'button', 'data-date': date, class: hasBento(date) ? 'has' : '', 'aria-current': date === draft.date ? 'date' : null,
          'aria-label': `${dayLabel(date)}${date === today() ? '，今天' : ''}${hasBento(date) ? '，有便當' : ''}`, onclick: () => goTo(date, draft.meal),
        }, h('span', { class: 'wd', 'aria-hidden': 'true' }, WEEKDAYS[i]), h('span', { class: 'dn', 'aria-hidden': 'true' }, String(Number(date.slice(8)))));
      })),
      // 照片只有一張，放在餐別旁邊，不另外佔一排。
      h('div', { class: 'meal-row' },
        h('div', { class: 'meal-tabs', role: 'group', 'aria-label': '餐別' }, C.MEALS.map((meal) => h('button', {
          type: 'button', 'data-meal': meal, class: bentoAt(draft.date, meal) ? 'has' : '', 'aria-pressed': String(meal === draft.meal),
          'aria-label': `${meal}${bentoAt(draft.date, meal) ? '，有便當' : ''}`, onclick: () => goTo(draft.date, meal),
        }, meal))),
        photoButton()),
    ];
  }

  // 整個月：點一天就切過去。
  function monthSheet() {
    let month = draft.date.slice(0, 7);
    openSheet('選日期', (sheet) => {
      const box = h('div', { class: 'stack' });
      const draw = () => {
        const [y, m] = month.split('-').map(Number);
        const cells = WEEKDAYS.map((day) => h('span', { class: 'wd', 'aria-hidden': 'true' }, day));
        for (let i = 0; i < new Date(y, m - 1, 1).getDay(); i += 1) cells.push(h('span'));
        for (let d = 1; d <= new Date(y, m, 0).getDate(); d += 1) {
          const date = `${month}-${pad(d)}`;
          cells.push(h('button', {
            type: 'button', class: hasBento(date) ? 'has' : '', 'data-date': date, 'aria-current': date === draft.date ? 'date' : null,
            'aria-label': `${m}月${d}日${hasBento(date) ? '，有便當' : ''}`,
            onclick: async () => {
              sheet.close();
              await goTo(date, draft.meal);
            },
          }, String(d)));
        }
        box.replaceChildren(monthBar(month, (next) => {
          month = next;
          draw();
        }), h('div', { class: 'month-grid' }, cells));
      };
      draw();
      sheet.body.append(box);
    });
  }

  // 移到其他日期、複製到：選日期和餐別；那裡已經有便當時，按鈕變成「覆蓋」（試用回饋第三輪 2）。
  function targetSheet(kind) {
    if (kind === 'move' && isDirty()) {
      toast('便當有還沒儲存的修改。請先儲存或放棄，才能移到其他日期。');
      return;
    }
    const source = draft;
    const form = { date: source.date, meal: source.meal };
    const occupied = () => {
      const one = bentoAt(form.date, form.meal);
      return one && one.id !== source.id ? one : null;
    };
    openSheet(kind === 'move' ? '移到其他日期' : '複製到', (sheet) => {
      const warn = h('p', { class: 'tag warn', id: 'target-warn' });
      const go = button('', async () => {
        const one = occupied();
        const replace = one ? { id: one.id, rev: one.rev } : null;
        sheet.close();
        if (kind === 'move') {
          const before = { date: draft.date, meal: draft.meal };
          Object.assign(draft, form);
          if (!await saveDraft(replace, `已移到${dayLabel(form.date)}${form.meal}。`)) {
            Object.assign(draft, before);
            render();
          }
          return;
        }
        const next = copy(source);
        delete next.id;
        delete next.rev;
        next.photo = null; // 複製的是另一餐，不複製照片（B16）。
        for (const dish of next.dishes) {
          delete dish.id;
          for (const item of dish.items) delete item.id;
        }
        Object.assign(next, form, { replace });
        selected = null;
        draft = next;
        draftBase = '';
        render();
        toast('已複製。按「儲存便當」才會扣庫存。');
      }, 'main', { id: 'target-go' });
      const update = () => {
        const one = occupied();
        warn.hidden = !one;
        warn.textContent = one ? `${dayLabel(form.date)}${form.meal}已經有便當` : '';
        go.textContent = one ? '覆蓋' : (kind === 'move' ? '移過去' : '複製過去');
        go.disabled = kind === 'move' && form.date === source.date && form.meal === source.meal;
      };
      sheet.body.classList.add('side');
      sheet.body.append(
        field('日期', h('input', {
          type: 'date', id: 'target-date', value: form.date, onchange: (event) => {
            if (!event.target.value) return;
            form.date = event.target.value;
            update();
          },
        })),
        group('餐別', choices('餐別', C.MEALS.map((meal) => [meal, meal]), form.meal, (key) => {
          form.meal = key;
          update();
        }, { kind: 'even', hideLabel: true })),
        warn);
      sheet.footer.append(h('div', { class: 'buttons' }, go));
      update();
    });
  }

  // ---------- 便當照片（B14～B17、U15） ----------

  const photoCache = new Map(); // 照片代號 → 照片文字。還沒儲存的新照片也在這裡。
  const photoMissing = new Set(); // 讀過但找不到的照片，不再一直重讀。
  const PHOTO_EDGE = 1600;

  // 縮小並重新存成 JPEG：照片變小，拍攝地點等資料也不會留下（B17）。
  async function shrinkPhoto(file) {
    let image;
    try {
      image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      throw new C.RuleError('這個檔案打不開，請選一張照片。');
    }
    const scale = Math.min(1, PHOTO_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#fff'; // 透明的圖片存成 JPEG 時是白底。
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close?.();
    let text = canvas.toDataURL('image/jpeg', 0.82);
    if (text.length > 700 * 1024) text = canvas.toDataURL('image/jpeg', 0.68);
    if (!C.isPhotoData(text)) throw new C.RuleError('這張照片無法使用，請換一張。');
    return text;
  }

  function pickPhoto() {
    $('photo-file')?.remove();
    const input = h('input', {
      type: 'file', accept: 'image/*', id: 'photo-file', style: { display: 'none' }, onchange: async () => {
        const file = input.files?.[0];
        input.remove();
        if (!file || !draft) return;
        try {
          const text = await shrinkPhoto(file);
          const id = `p${crypto.randomUUID()}`;
          photoCache.set(id, text);
          draft.photo = { id, size: text.length };
          render();
        } catch (error) {
          toast(error instanceof C.RuleError ? error.message : '照片沒有放進來，請再試一次。');
        }
      },
    });
    document.body.append(input);
    input.click();
  }

  // 照片文字；還沒讀進來時先傳回 null，讀到後再重畫。
  function photoSrc(id) {
    if (photoCache.has(id)) return photoCache.get(id);
    if (photoMissing.has(id)) return null;
    Store.readPhotos([id]).then((found) => {
      if (found[id]) photoCache.set(id, found[id]);
      else photoMissing.add(id);
      if (draft?.photo?.id === id && !sheetOpen()) render();
    }, () => photoMissing.add(id));
    return null;
  }

  function viewPhoto() {
    const src = photoSrc(draft.photo.id);
    openSheet('便當照片', (sheet) => {
      sheet.body.append(src ? h('img', { class: 'photo-full', id: 'photo-full', src, alt: '便當照片' })
        : h('p', { class: 'soft' }, '讀不到這張照片。可以換一張或刪除。'));
      sheet.footer.append(h('div', { class: 'buttons' },
        button([ico('trash'), h('span', {}, '刪除')], () => {
          draft.photo = null;
          sheet.close();
          render();
        }, 'danger', { id: 'photo-delete' }),
        button([ico('camera'), h('span', {}, '換一張')], () => {
          sheet.close();
          pickPhoto();
        }, 'main grow', { id: 'photo-change' })));
    });
  }

  // 餐別右邊的小方塊：有照片時是小圖，點了放大；沒有時是相機圖案（U15）。
  function photoButton() {
    const { photo } = draft;
    if (!photo) return button(ico('camera'), pickPhoto, 'photo-add', { id: 'photo-add', 'aria-label': '加照片' });
    const src = photoSrc(photo.id);
    return h('button', { type: 'button', class: 'photo-thumb', id: 'photo-thumb', 'aria-label': '便當照片，點一下放大', onclick: viewPhoto },
      src ? h('img', { src, alt: '' }) : ico('camera'));
  }

  const NUTRITION_NOTE = '營養是估算值，不能當成醫療依據。'; // 整個便當和單一道菜都顯示（試用回饋第三輪 1）

  // 便當下面的花費和營養。選取一道菜時只顯示這一格，取消選取後顯示整個便當（業主試用回饋 1、2）。
  function summary(chosen, result, nutrition) {
    const costCard = (label, value) => h('div', { class: 'sum-card sum-cost' }, h('span', {}, label), value);
    const nutritionCard = (state, table) => h('div', { class: 'sum-card sum-nutrition' }, h('div', { class: 'sum-head' }, h('span', {}, '營養'), state), table);
    if (chosen) {
      const own = C.dishNutrition(state, chosen);
      const [statusText, kind] = NUTRITION_LABELS[own.status];
      const cost = result.costs[selected];
      const done = own.status === 'manual' || own.status === 'gpt';
      return h('section', { class: 'sums chosen', id: 'box-summary', 'aria-label': `${chosen.name}的花費和營養` },
        costCard('花費', h('b', { class: 'num', id: 'chosen-cost' }, cost == null ? '還不能計算' : money(cost))),
        nutritionCard(h('span', { class: `tag ${kind}`, id: 'chosen-nutrition' }, own.shared && own.values ? `${statusText}（按份數分配）` : statusText),
          done && h('table', { id: 'chosen-values' }, h('tbody', {}, nutritionRows(own.values)))),
        h('p', { class: 'sum-note' }, NUTRITION_NOTE));
    }
    return h('section', { class: 'sums', id: 'box-summary', 'aria-label': '便當的花費和營養' },
      costCard('便當花費', h('b', { class: 'num', id: 'box-cost' }, result.total === null ? '還不能計算' : money(result.total))),
      nutritionCard(nutrition.complete ? null : h('b', { id: 'box-incomplete' }, '尚未算完'),
        nutrition.complete && h('table', { id: 'box-nutrition' }, h('tbody', {}, nutritionRows(nutrition.values)))),
      aiButton(),
      h('p', { class: 'sum-note' }, NUTRITION_NOTE));
  }

  function drawBox() {
    const result = preview(draft);
    const blocked = new Map((result.error?.dishes ?? []).map((one) => [one.index, one.code]));
    if (selected !== null && !draft.dishes[selected]) selected = null;
    const inside = h('div', { class: 'inside', id: 'box' });
    if (!draft.dishes.length) inside.append(h('span', { class: 'start', 'aria-hidden': 'true' }, '＋入料理'));
    // B11：空格顯示淡淡的「＋」，點一下就能加菜（B8）。
    for (const { x, y } of emptyCells(draft.dishes)) {
      inside.append(h('button', {
        type: 'button', class: 'cell', 'data-cell': `${x},${y}`, style: place({ x, y, w: 1, h: 1 }),
        'aria-label': selected === null ? `第 ${y + 1} 列第 ${x + 1} 欄，加一道菜` : '取消選取',
        onclick: () => tapEmpty(x, y),
      }, h('span', { 'aria-hidden': 'true' }, '＋')));
    }
    draft.dishes.forEach((dish, index) => {
      const problem = blocked.has(index) ? blockedLabel(dish, blocked.get(index)) : '';
      inside.append(dishTile(inside, dish, index, { problem, status: C.dishNutrition(state, dish).status }));
    });
    const chosen = selected === null ? null : draft.dishes[selected];
    const chosenBar = chosen && (() => {
      return h('div', { class: 'dish-bar', id: 'dish-bar' },
        h('b', { class: 'grow', id: 'chosen-name' }, chosen.name),
        button([ico('edit'), h('span', {}, '編輯')], () => editDish(selected), '', { id: 'edit-dish' }),
        button([ico('trash'), h('span', {}, '移除')], () => {
          draft.dishes.splice(selected, 1);
          selected = null;
          render();
        }, 'danger', { id: 'remove-chosen' }));
    })();
    const nutrition = C.bentoNutrition(state, draft);
    const saved = draft.id != null;
    const bar = h('div', { class: 'savebar' });
    const unsaved = h('b', { id: 'box-unsaved' });
    const why = result.error && h('div', { class: 'why', role: 'status', id: 'box-error' },
      h('b', {}, '還不能儲存'),
      h('p', {}, result.error instanceof C.RuleError ? result.error.message : '無法試算成本。'),
      blocked.size > 0 && h('p', {}, '請修改紅框的菜，或補登購買。'));
    const drawBar = () => {
      const dirty = isDirty();
      unsaved.textContent = dirty ? '還沒儲存' : '';
      bar.classList.toggle('active', dirty); // 有修改時，原因和按鈕才固定在下方。
      bar.replaceChildren(
        ...(dirty && !why ? [h('p', {}, unsaved)] : [unsaved]),
        ...(why ? [why] : []),
        h('div', { class: 'buttons' }, ...(dirty ? [button('放棄修改', async () => {
          if (!await canLeaveDraft()) return;
          const original = state.bentos.find((one) => one.id === draft.id);
          if (original) setDraft(original);
          else newDraft(draft.date, draft.meal);
          render();
        }, '', { id: 'discard' })] : []),
        // 還沒存過、也沒有修改的空白便當，不用顯示儲存按鈕。
        (dirty || saved) && button(dirty ? '儲存便當' : '已儲存', () => saveDraft(), 'main grow', { id: 'save-bento', disabled: !dirty })),
      );
      if (!dirty || why) unsaved.className = 'visually-hidden';
      else unsaved.className = '';
      drawTabs();
    };
    const change = (key) => (event) => {
      draft[key] = event.target.value;
      drawBar();
    };
    drawBar();

    return h('div', { class: 'stack' },
      h('section', { class: 'cloth', 'aria-labelledby': 'box-title' },
        h('h1', { class: 'visually-hidden', id: 'box-title' }, saved ? '便當' : '新便當'),
        dateNav(),
        h('div', { class: 'bento' }, inside),
        h('p', { class: 'visually-hidden', id: 'box-drag', 'aria-live': 'polite' }),
        chosenBar),
      summary(chosen, result, nutrition),
      field('便當 memo', h('textarea', { id: 'bento-memo', maxlength: 500, value: draft.memo, oninput: change('memo') })),
      saved && h('div', { class: 'box-actions' },
        button('複製', () => targetSheet('copy'), '', { id: 'copy-bento' }),
        button('移到其他日期', () => targetSheet('move'), '', { id: 'move-bento' }),
        button('刪除', deleteDraft, 'danger', { id: 'delete-bento' })),
      bar);
  }

  // ---------- AI 計算：複製到 ChatGPT，再貼回結果（N7、G1～G4） ----------

  const CHATGPT = 'https://chatgpt.com/';
  const step = (no, title) => h('b', { class: 'step' }, h('span', { class: 'no', 'aria-hidden': 'true' }, String(no)), title);

  // 複製文字。手機不允許時，選取文字讓使用者自己複製。
  async function copyText(text, box) {
    try {
      await navigator.clipboard.writeText(text);
      toast('已複製。請到 ChatGPT 貼上並送出。');
    } catch {
      box.focus();
      box.select();
      toast('沒有複製成功。請長按上面的內容，自己選取並複製。');
    }
  }

  function aiSheet(kind, id) {
    const from = state;
    const asked = C.aiRequest(state, kind, id);
    if (!asked) {
      toast('沒有需要 AI 計算的菜。');
      return;
    }
    let read = null;
    const canShare = typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ text: asked.text }));
    openSheet(kind === 'cook' ? 'AI 計算整批營養' : 'AI 計算', (sheet) => {
      const request = h('textarea', { id: 'ai-request', class: 'ai-text', readonly: true, rows: 7, 'aria-label': '要交給 ChatGPT 的內容', value: asked.text });
      const result = h('div', { class: 'stack', id: 'ai-result', 'aria-live': 'polite' });
      const save = button('確認存入', async () => {
        if (!read) return;
        if (kind === 'bento' && isDirty()) {
          sheet.fail(new C.RuleError('便當有還沒儲存的修改。請先關閉這個畫面，儲存或放棄後再算。'));
          return;
        }
        await commit('saveAi', { kind, id, request: read.request, results: read.results.map(({ code, values }) => ({ code, values })) },
          { sheet, from, done: 'AI 的結果已存入。' });
      }, 'main grow', { id: 'ai-save', disabled: true });
      const paste = h('textarea', {
        id: 'ai-paste', class: 'ai-text', rows: 4, 'aria-label': 'ChatGPT 的回答', placeholder: '長按這裡，貼上 ChatGPT 的回答', oninput: () => check(),
      });
      function check() {
        read = null;
        save.disabled = true;
        result.replaceChildren();
        sheet.fail(null);
        if (!paste.value.trim()) return;
        try {
          read = C.readAiResult(state, kind, id, paste.value);
        } catch (error) {
          if (!(error instanceof C.RuleError)) throw error;
          sheet.fail(new C.RuleError(`不能存入：${error.message}`));
          return;
        }
        save.disabled = false;
        result.replaceChildren(...read.results.map((one) => h('div', { class: 'ai-dish', 'data-code': one.code },
          h('b', {}, kind === 'cook' ? '整批' : one.name),
          h('table', {}, h('tbody', {}, nutritionRows(one.values))),
          one.gap && h('p', { class: 'ai-warn' }, ico('alert'),
            h('span', {}, `熱量 ${C.formatTenths(Math.round(one.gap.kcal * 10))} 大卡，用三大營養素換算約 ${C.formatTenths(Math.round(one.gap.counted * 10))} 大卡，差很多，請檢查。仍然可以存入。`)))),
        h('p', { class: 'soft' }, '確認後，才會取代原本的營養。'));
      }
      sheet.body.append(
        h('ol', { class: 'ai-steps' },
          h('li', {}, step(1, canShare ? '交給 ChatGPT' : '複製並打開 ChatGPT'), h('span', {}, `${kind === 'cook' ? '整批' : `${asked.entries.length} 道菜`}的食材、重量和料理方式。沒有日期、餐別、價格和 memo。`),
            fold('看要傳送的內容', '', request, { id: 'ai-request-fold' }),
            // 手機支援分享時，可以直接分享到 ChatGPT（業主試用回饋 3，要在手機上試過才知道能不能用）。
            canShare && button([ico('share'), h('span', {}, '分享到 ChatGPT')], async () => {
              try {
                await navigator.share({ text: asked.text });
              } catch (error) {
                if (error?.name !== 'AbortError') toast('沒有分享成功，請改用「複製並打開 ChatGPT」。');
              }
            }, 'main', { id: 'ai-share' }),
            h('a', {
              class: `button ${canShare ? 'soft' : 'main'}`, id: 'ai-copy', href: CHATGPT, target: '_blank', rel: 'noopener noreferrer', onclick: () => copyText(asked.text, request),
            }, ico('copy'), h('span', {}, '複製並打開 ChatGPT'))),
          h('li', {}, step(2, canShare ? '在 ChatGPT 送出' : '在 ChatGPT 貼上並送出'),
            h('span', {}, canShare ? '用分享時，選 ChatGPT，內容會帶到輸入框；用複製時要自己貼上。等它回答後，複製整個回答。' : '等它回答後，複製整個回答。')),
          h('li', {}, step(3, '貼回這裡'),
            h('div', { class: 'row' }, paste),
            button('貼上', async () => {
              try {
                paste.value = await navigator.clipboard.readText();
                check();
              } catch {
                paste.focus();
                toast('請長按框框，選「貼上」。');
              }
            }, 'soft-button', { id: 'ai-clip' }))),
        result);
      sheet.footer.append(h('div', { class: 'buttons' }, save));
    }, { isChanged: () => paste().trim() !== '' });
    function paste() {
      return document.getElementById('ai-paste')?.value ?? '';
    }
  }

  // ---------- 編輯材料、調味料和營養（菜色和做好的菜共用） ----------

  // saved 傳回這份紀錄已經儲存的材料。減少用量後，退出來的材料也可以選用。
  // 編輯畫面的一組：標題在左邊，內容在右邊（放不下時，內容移到標題下面）。
  const group = (title, ...body) => h('section', { class: 'group' }, h('h3', {}, title), h('div', { class: 'group-body' }, ...body));
  // 收起來的區塊；已經填過內容時，標題旁邊會顯示填了什麼（U2）。
  function fold(title, filled, body, more = {}) {
    const summary = h('summary', {}, h('span', {}, title), filled && h('span', { class: 'has' }, filled), ico('down'));
    return h('details', { class: 'fold', open: more.open || null, id: more.id }, summary, h('div', { class: 'fold-body' }, body));
  }
  const COMMON_METHODS = ['煎', '炒', '水煮', '烤', '蒸'];

  function mixEditor(record, { onchange, date, saved, locked = false }) {
    const form = {
      items: record.items.map((item) => ({ ...item, text: tenthsText(item.qty) })),
      seasonings: copy(record.seasonings),
      method: record.method,
    };
    const itemsBox = h('div', { class: 'stack tight' });
    const seasoningBox = h('div', { class: 'stack tight' });

    function drawItems() {
      const free = freeBatches(state);
      const own = saved();
      const ownQty = (id) => sumOf(own.filter((one) => one.materialId === id), 'qty');
      const ownBatch = (id) => sumOf(own.flatMap((one) => one.allocs).filter((alloc) => alloc.batchId === id), 'qty');
      // S13、S14：剩餘量包含這道菜原本用的；總量只加總還有剩的批次。
      const left = (id) => stockLeft(state, id) + ownQty(id);
      const total = (id) => sumOf(state.batches.filter((batch) => batch.materialId === id && (free.get(batch.id) ?? 0) + ownBatch(batch.id) > 0), 'qty');
      const stockText = (one) => `${C.formatTenths(left(one.id))}／${amount(one, total(one.id))}`;
      itemsBox.replaceChildren(...form.items.map((item, index) => {
        const material = materialOf(item.materialId);
        const batches = state.batches.filter((batch) => batch.materialId === item.materialId
          && ((free.get(batch.id) ?? 0) > 0 || batch.id === item.batchId || ownBatch(batch.id) > 0)).sort(C.byPurchase);
        const lostBatch = item.batchId !== null && !batches.some((batch) => batch.id === item.batchId);
        const chosenBatch = state.batches.find((batch) => batch.id === item.batchId);
        const options = state.materials.filter((one) => left(one.id) > 0 || one.id === item.materialId);
        return h('div', { class: 'item' },
          h('div', { class: 'item-line' },
            h('select', {
              class: 'item-material', 'aria-label': '材料', value: item.materialId, disabled: locked, onchange: (event) => {
                item.materialId = Number(event.target.value);
                item.batchId = null;
                item.allocs = [];
                drawItems();
                onchange();
              },
            }, !material && h('option', { value: item.materialId }, '（已刪除的材料）'),
            options.map((one) => h('option', { value: one.id }, `${one.name}　${stockText(one)}`))),
            h('label', { class: 'qty' },
              numberInput({
                class: 'item-qty', 'aria-label': `${material?.name ?? '材料'}的用量`, value: item.text, disabled: locked, oninput: (event) => {
                  item.text = event.target.value;
                  onchange();
                },
              }),
              h('span', {}, material?.unit ?? '')),
            !locked && button('✕', () => {
              form.items.splice(index, 1);
              drawItems();
              onchange();
            }, 'plain icon-button', { 'aria-label': `移除${material?.name ?? '已刪除的材料'}` })),
          fold('批次', chosenBatch ? chosenBatch.date : '', h('select', {
            class: 'item-batch', 'aria-label': '用哪一批', value: item.batchId ?? '', disabled: locked, onchange: (event) => {
              item.batchId = event.target.value ? Number(event.target.value) : null;
              drawItems();
              onchange();
            },
          }, h('option', { value: '' }, '先買的先扣'), lostBatch && h('option', { value: item.batchId }, '（已刪除的批次）'),
          batches.map((batch) => h('option', { value: batch.id },
            `${batch.date} 買的・剩 ${amount(material, (free.get(batch.id) ?? 0) + ownBatch(batch.id))}`)))));
      }));
    }

    function addItem(materialId) {
      const id = materialId ?? state.materials.find((one) => stockLeft(state, one.id) > 0)?.id
        ?? saved().find((one) => materialOf(one.materialId))?.materialId;
      if (id == null) {
        toast('目前沒有庫存，請先登記購買。');
        return;
      }
      form.items.push({ materialId: id, batchId: null, text: '', allocs: [] });
      drawItems();
      onchange();
    }

    // 補登後，如果已經選了這種材料，就更新庫存和試算，不用再加一列。
    function afterPurchase(materialId) {
      if (!form.items.some((item) => item.materialId === materialId)) {
        addItem(materialId);
        return;
      }
      drawItems();
      onchange();
    }

    const seasoningText = () => form.seasonings.filter((one) => one.name.trim()).map((one) => `${one.name.trim()} ${one.amount.trim()}`.trim()).join('、');
    function drawSeasonings() {
      seasoningBox.replaceChildren(...form.seasonings.map((one, index) => h('div', { class: 'row' },
        textInput({ 'aria-label': '調味料名稱', placeholder: '例如：醬油', maxlength: 20, value: one.name, oninput: (event) => { one.name = event.target.value; onchange(); } }),
        textInput({ 'aria-label': '調味料用量', placeholder: '例如：5ml', maxlength: 20, value: one.amount, oninput: (event) => { one.amount = event.target.value; onchange(); } }),
        button('✕', () => {
          form.seasonings.splice(index, 1);
          drawSeasonings();
          onchange();
        }, 'plain icon-button', { 'aria-label': '移除這個調味料' }))),
      button([ico('plus'), h('span', {}, '加調味料')], () => {
        form.seasonings.push({ name: '', amount: '' });
        drawSeasonings();
      }, 'soft-button'));
    }

    drawItems();
    drawSeasonings();

    // 料理方式：常用的用按鈕選，「其他」可以自己輸入（U2）。
    const methodInput = textInput({ class: 'method', 'aria-label': '其他料理方式', list: 'methods', maxlength: 30, placeholder: '例如：涼拌', value: COMMON_METHODS.includes(form.method) ? '' : form.method,
      oninput: (event) => { form.method = event.target.value; onchange(); } });
    const methodPicked = () => (COMMON_METHODS.includes(form.method) ? form.method : (form.method || otherOpen ? 'other' : ''));
    let otherOpen = Boolean(form.method) && !COMMON_METHODS.includes(form.method);
    const methodBox = h('div', { class: 'stack tight' });
    const drawMethod = () => {
      methodInput.hidden = methodPicked() !== 'other';
      methodBox.replaceChildren(choices('料理方式', [...COMMON_METHODS.map((one) => [one, one]), ['other', '其他']], methodPicked(), (key) => {
        if (key === 'other') {
          otherOpen = true;
          form.method = methodInput.value;
        } else {
          otherOpen = false;
          form.method = key;
        }
        drawMethod();
        onchange();
        if (key === 'other') methodInput.focus();
      }, { kind: 'methods', hideLabel: true }), methodInput, h('datalist', { id: 'methods' }, METHODS.map((one) => h('option', { value: one }))));
    };
    drawMethod();

    const materials = group('材料',
      locked && h('p', { class: 'soft' }, '已經用過這道菜，所以不能改材料和份數。請先把用掉的份數退回。'),
      itemsBox,
      !locked && button([ico('plus'), h('span', {}, '加材料')], () => addItem(), 'soft-button add-item'),
      !locked && button('補登購買', () => purchaseSheet({ date: date() < today() ? date() : today(), onsaved: afterPurchase }), 'plain add-purchase'));
    const seasonings = fold('調味料', seasoningText(), seasoningBox, { id: 'seasonings' });
    return {
      materials,
      method: group('料理方式', methodBox),
      seasonings,
      refresh: drawItems,
      // 用量沒填好時會說明原因。
      read: () => ({
        method: form.method.trim(),
        seasonings: copy(form.seasonings),
        items: form.items.map((item) => {
          const material = materialOf(item.materialId);
          if (!material) throw new C.RuleError('有一種材料已經刪除，請換成別種材料或移除。');
          return {
            ...(item.id == null ? {} : { id: item.id }),
            materialId: item.materialId,
            batchId: item.batchId,
            qty: C.parseTenths(item.text, `「${material.name}」的用量`),
            allocs: item.allocs,
          };
        }),
      }),
      raw: () => JSON.stringify([form.items.map((item) => [item.materialId, item.batchId, item.text]), form.seasonings, form.method]),
    };
  }

  // 營養：先選計算方式（N5、N8）。選手動才顯示五個輸入框。
  // kind：items 是一般的菜（手動或 AI），cooked 是裝進便當的做好的菜（整批營養或手動），cook 是整批的做好的菜（手動或 AI）。
  const MODE_CHOICES = {
    items: [['manual', '手動'], ['ai', 'AI 計算']],
    cooked: [['batch', '使用整批營養'], ['manual', '手動']],
    cook: [['manual', '手動'], ['ai', 'AI 計算']],
  };
  const defaultMode = (kind) => (kind === 'cooked' ? 'batch' : 'ai');

  // readRecord 傳回目前的內容；內容還沒填好時會丟出錯誤。
  function nutritionEditor(record, readRecord, resultOf, { kind: startKind = 'items' } = {}) {
    let kind = startKind;
    let mode = record.nutritionMode ?? defaultMode(kind);
    const startMode = mode;
    let current = record.nutrition ? copy(record.nutrition) : null;
    let texts = C.NUTRIENTS.map((_, i) => tenthsText(current ? current.values[i] : null));
    let touched = false;
    let confirmed = false;
    // 每一項分別記住是依什麼內容填寫的。只改一項時，其他舊數值才不會跟著變成有效。
    let bases = texts.map(() => (current ? current.basis : null));
    const info = h('div', { class: 'stack tight' });
    const modeBox = h('div', { class: 'nutri-modes' });
    const inputs = C.NUTRIENTS.map((one, i) => numberInput({
      'data-nutrient': one.key, 'aria-label': one.label, value: texts[i], oninput: (event) => {
        texts[i] = event.target.value;
        touched = true;
        // 之後再改材料，就會標示需要重算。
        try { bases[i] = C.nutritionBasis(state, readRecord()); } catch { bases[i] = null; }
        update();
      },
    }));
    const inputBox = h('div', { class: 'nutri' }, C.NUTRIENTS.map((one, i) => h('label', {}, h('span', {}, one.label),
      h('span', { class: 'qty' }, inputs[i], h('span', {}, one.unit)))));
    const filled = () => texts.some((text) => text.trim());

    function read(value) {
      // 切換計算方式不會刪除原本的營養，確認 AI 結果或重新填寫後才取代（N7）。
      if (mode !== 'manual' || !touched) return current;
      if (!filled()) return null;
      const values = texts.map((text, i) => {
        if (!text.trim()) throw new C.RuleError('五項營養都要填；不填的話，請全部留空。');
        return C.parseTenths(text, C.NUTRIENTS[i].label, { zero: true });
      });
      const now = C.nutritionBasis(state, value);
      const each = new Set(bases.map((one) => one ?? now));
      // 五項不是依同樣的內容填寫時，留空就會標示需要重算。
      return { source: 'manual', values, basis: each.size === 1 ? [...each][0] : '' };
    }

    function drawModes() {
      modeBox.replaceChildren(choices('營養的計算方式', MODE_CHOICES[kind], mode, (key) => {
        if (key === mode) return;
        mode = key;
        update();
      }, { kind: 'even', hideLabel: true }));
    }

    function update() {
      inputBox.hidden = mode !== 'manual';
      inputBox.style.display = inputBox.hidden ? 'none' : '';
      let result;
      try {
        const value = readRecord();
        result = resultOf({ ...value, nutritionMode: mode, nutrition: read(value) });
      } catch {
        info.replaceChildren();
        return;
      }
      info.replaceChildren(h('div', { class: 'row wrap' }, nutritionTag(result),
        mode === 'ai' && result.status !== 'gpt' && h('span', { class: 'soft' }, result.status === 'none' ? '儲存後，可以一次交給 AI 計算。' : '儲存後交給 AI 計算；確認結果前，先保留原本的數值。')),
      ...(result.shared && result.values ? [h('table', {}, h('tbody', {}, nutritionRows(result.values)))] : []),
      ...(result.status === 'stale' && mode === 'manual' ? [
        h('p', { class: 'soft' }, '材料或料理方式改了。請重新填寫，或確認數值仍然正確。'),
        button('數值仍然正確', () => {
          const value = readRecord();
          const now = C.nutritionBasis(state, value);
          bases = bases.map(() => now);
          if (!touched) current = { ...current, source: 'manual', basis: now };
          confirmed = true;
          update();
        }, 'soft-button', { class: 'still-right soft-button' })] : []),
      ...(result.status === 'stale' && result.shared ? [h('p', { class: 'soft' }, '請到「庫存 → 做好的菜」更新整批營養。')] : []));
    }
    drawModes();
    return {
      element: group('營養', modeBox, info, inputBox),
      mode: () => mode,
      // 換成另一種內容（材料或做好的菜）時，舊的營養不再適用。
      setKind: (next) => {
        kind = next;
        mode = defaultMode(next);
        drawModes();
      },
      clear: () => {
        current = null;
        texts = texts.map(() => '');
        inputs.forEach((input) => { input.value = ''; });
        touched = false;
        bases = texts.map(() => null);
        update();
      },
      update,
      read,
      isChanged: () => touched || confirmed || mode !== startMode,
    };
  }

  // ---------- 編輯一道菜 ----------

  // spot 是點空格時找到的位置和大小（B8）。
  function editDish(index, spot = null) {
    const isNew = index < 0;
    const original = isNew ? {
      name: '', icon: 'greens', w: 2, h: 2, x: 0, y: 0, ...spot, method: '', memo: '', source: 'items', items: [],
      cookId: null, portions: null, seasonings: [], nutrition: null,
    } : copy(draft.dishes[index]);
    const form = { ...copy(original), place: { x: original.x, y: original.y }, portionsText: tenthsText(original.portions) || '1' };
    const others = draft.dishes.filter((_, i) => i !== index);
    const costLine = h('p', { class: 'row between' });
    let mix;
    let nutrition;

    // 只整理內容，不管放不放得下。
    function content() {
      const base = {
        ...(original.id == null ? {} : { id: original.id }),
        name: form.name.trim() || Icons.label(form.icon),
        icon: form.icon,
        w: form.w,
        h: form.h,
        x: original.x,
        y: original.y,
        memo: form.memo,
        source: form.source,
        items: [],
        seasonings: [],
        method: '',
        cookId: null,
        portions: null,
        cookSeq: original.cookSeq ?? null,
        nutritionMode: nutrition?.mode() ?? defaultMode(form.source === 'cooked' ? 'cooked' : 'items'),
      };
      if (form.source === 'items') return { ...base, ...mix.read() };
      if (form.cookId == null) throw new C.RuleError('請選擇做好的菜。');
      return { ...base, cookId: form.cookId, portions: C.parseTenths(form.portionsText, '份數') };
    }

    function positioned(dish) {
      if (!C.canPlace(others, dish)) throw new C.RuleError(`這裡放不下 ${dish.w}×${dish.h} 的菜。請改小一點，或先移動、縮小其他菜。`);
      return dish;
    }

    // B12：用位置設定移動時，照交換規則算出所有菜的新位置。
    function moveResult(dish) {
      const at = isNew ? others.length : index;
      const dishes = [...others.slice(0, at), dish, ...others.slice(at)];
      if (form.place.x === dish.x && form.place.y === dish.y) return { ok: true, dishes, moved: [], at };
      return { ...C.dropDish(dishes, at, form.place.x, form.place.y), at };
    }

    function update() {
      let text = '—';
      let problem = '';
      try {
        const dish = positioned(content());
        const at = isNew ? others.length : index;
        const dishes = copy(draft.dishes);
        dishes[at] = { ...dish, nutrition: null };
        const result = preview({ ...draft, dishes });
        if (result.error) problem = `${result.error.message}\n修正前，這個便當不能儲存。`;
        else text = money(result.costs[at]);
      } catch (error) {
        if (!(error instanceof C.RuleError)) throw error;
      }
      costLine.replaceChildren(h('span', { class: problem ? 'error' : 'soft' }, problem || '這道菜的成本（試算）'), h('b', { class: 'num', id: 'dish-cost' }, text));
      nutrition?.update();
    }

    const snapshot = () => JSON.stringify([form, mix.raw()]);

    function moreSettings() {
      const box = h('div', { class: 'stack tight' });
      const draw = () => {
        const fits = (w, height) => C.canPlace(others, { x: original.x, y: original.y, w, h: height });
        const stepper = (label, key, id) => {
          const value = form[key];
          const next = (step) => (key === 'w' ? [value + step, form.h] : [form.w, value + step]);
          return h('div', { class: 'row between stepper' }, h('span', {}, label),
            h('div', { class: 'row' },
              button('－', () => { form[key] -= 1; draw(); update(); }, 'icon-button', { id: `${id}-less`, 'aria-label': `${label}減少`, disabled: !fits(...next(-1)) }),
              h('b', { class: 'num', id, 'aria-live': 'polite' }, `${value} 格`),
              button('＋', () => { form[key] += 1; draw(); update(); }, 'icon-button', { id: `${id}-more`, 'aria-label': `${label}增加`, disabled: !fits(...next(1)) })));
        };
        const parts = [stepper('寬', 'w', 'dish-width'), stepper('高', 'h', 'dish-height')];
        if (positionSetting()) {
          const pick = (label, key, count, id) => field(label, h('select', {
            id, value: String(form.place[key]), onchange: (event) => { form.place[key] = Number(event.target.value); draw(); },
          }, Array.from({ length: count }, (_, i) => h('option', { value: String(i) }, `第 ${i + 1} ${key === 'y' ? '列' : '欄'}`))));
          const dish = { ...original, w: form.w, h: form.h };
          const result = moveResult(dish);
          const moved = result.ok ? result.moved.map((i) => result.dishes[i].name).join('、') : '';
          parts.push(h('div', { class: 'row' }, pick('列', 'y', C.ROWS, 'dish-row'), pick('欄', 'x', C.COLS, 'dish-col')),
            h('div', { class: 'row', id: 'move-preview' },
              thumb({ dishes: result.ok ? result.dishes : [...others, dish] }, true),
              h('p', { class: result.ok ? 'soft' : 'error', role: 'status' }, result.ok
                ? (moved ? `按「完成」後，和${moved}交換位置。` : '按「完成」後放在這裡。')
                : '空間不足：換位置後，會有菜超出盒子或重疊。')));
        }
        box.replaceChildren(...parts);
      };
      draw();
      return fold('更多設定', '', box, { id: 'dish-more' });
    }

    let before = '';
    openSheet(isNew ? '加一道菜' : '編輯菜色', (sheet) => {
      const savedDishes = () => state.bentos.find((one) => one.id === draft.id)?.dishes ?? [];
      mix = mixEditor(original, { onchange: update, date: () => draft.date, saved: () => savedDishes().flatMap((dish) => dish.items) });
      nutrition = nutritionEditor(original, content, (dish) => C.dishNutrition(state, dish), { kind: original.source === 'cooked' ? 'cooked' : 'items' });
      sheet.body.classList.add('side');
      const free = freeCooks(state);
      const ownPortions = (id) => sumOf(savedDishes().filter((dish) => dish.cookId === id), 'portions');
      const cooks = state.cooks.filter((cook) => free.get(cook.id) > 0 || ownPortions(cook.id) > 0 || cook.id === original.cookId);
      const nameInput = textInput({ id: 'dish-name', maxlength: 20, placeholder: '例如：炒高麗菜', value: form.name, oninput: (event) => { form.name = event.target.value; } });
      const iconBox = h('div');
      const drawIcons = () => iconBox.replaceChildren(choices('圖案', Icons.keys.map((key) => [key, Icons.label(key)]), form.icon,
        (key) => { form.icon = key; }, { kind: 'icons', draw: Icons.draw, hideLabel: true }));
      drawIcons();

      const cookSelect = h('select', {
        id: 'dish-cook', value: form.cookId ?? '', onchange: (event) => {
          const cook = state.cooks.find((one) => one.id === Number(event.target.value));
          form.cookId = cook?.id ?? null;
          if (cook) {
            form.icon = cook.icon;
            if (!form.name.trim() || state.cooks.some((one) => one.name === form.name)) {
              form.name = cook.name;
              nameInput.value = cook.name;
            }
            drawIcons();
          }
          nutrition.clear();
          update();
        },
      }, h('option', { value: '' }, cooks.length ? '請選擇' : '目前沒有做好的菜'),
      cooks.map((cook) => h('option', { value: cook.id }, `${cook.name}（${cook.date}，剩 ${C.formatTenths(free.get(cook.id))} 份${
        ownPortions(cook.id) > 0 ? `，原本用了 ${C.formatTenths(ownPortions(cook.id))} 份` : ''}）`)));
      const cookPart = h('section', { class: 'part stack tight' },
        field('做好的菜', cookSelect),
        field('放幾份（可以填 0.5）', numberInput({ id: 'dish-portions', value: form.portionsText, oninput: (event) => { form.portionsText = event.target.value; update(); } })),
        h('p', { class: 'soft' }, '要新增做好的菜，請到「庫存 → 做好的菜」。'));
      const itemPart = h('div', { class: 'stack' }, mix.materials, mix.method, mix.seasonings);
      const drawSource = () => {
        itemPart.hidden = form.source !== 'items';
        itemPart.style.display = itemPart.hidden ? 'none' : '';
        cookPart.style.display = form.source === 'cooked' ? '' : 'none';
      };
      sheet.body.append(
        field('菜名', nameInput),
        group('圖案', iconBox),
        group('內容', choices('內容', [['items', '選材料'], ['cooked', '做好的菜']], form.source, (key) => {
          if (key === form.source) return;
          form.source = key;
          nutrition.setKind(key === 'cooked' ? 'cooked' : 'items');
          nutrition.clear();
          drawSource();
          update();
        }, { kind: 'even', hideLabel: true })),
        itemPart,
        cookPart,
        nutrition.element,
        fold('memo', form.memo ? '已填寫' : '', h('textarea', { id: 'dish-memo', 'aria-label': '這道菜的 memo', maxlength: 500, value: form.memo, oninput: (event) => { form.memo = event.target.value; } }),
          { id: 'dish-memo-fold' }),
        moreSettings(),
      );
      drawSource();
      update();
      before = snapshot();
      sheet.footer.append(costLine, h('div', { class: 'buttons' },
        !isNew && button('移除', () => {
          draft.dishes.splice(index, 1);
          selected = null;
          sheet.close();
          render();
        }, 'danger', { id: 'remove-dish' }),
        button('完成', () => {
          try {
            const value = content();
            const dish = positioned({ ...value, nutrition: nutrition.read(value) });
            const moved = moveResult(dish);
            if (!moved.ok) throw new C.RuleError('空間不足：換位置後，會有菜超出盒子或重疊。請選別的位置。');
            draft.dishes = moved.dishes;
            selected = isNew ? null : moved.at; // 加完菜不選取，才能接著點空格加下一道。
            sheet.close();
            render();
            if (isDirty()) toast(document.querySelector('#box .dish.blocked') ? '還沒儲存，而且現在不能儲存。請看紅框的菜。' : '還沒儲存。全部改好後，請按「儲存便當」。');
          } catch (error) {
            sheet.fail(error);
          }
        }, 'main', { id: 'dish-done' })));
    }, { isChanged: () => snapshot() !== before || nutrition.isChanged() });
  }

  // ---------- 總覽 ----------

  const MEAL_ORDER = Object.fromEntries(C.MEALS.map((meal, i) => [meal, i]));
  const byDate = (a, b) => a.date.localeCompare(b.date) || MEAL_ORDER[a.meal] - MEAL_ORDER[b.meal] || a.id - b.id;

  // 切換顯示方式的小按鈕組（冰箱／條列、月曆／卡片、全部期間／單月）。
  function look(label, options, value, onpick) {
    return h('div', { class: 'look', role: 'group', 'aria-label': label }, options.map(([key, text, icon]) => h('button', {
      type: 'button', 'data-look': key, 'aria-pressed': String(key === value), onclick: () => onpick(key),
    }, icon && ico(icon), text)));
  }

  function nutritionText(bento) {
    const nutrition = C.bentoNutrition(state, bento);
    return nutrition.complete ? h('span', { class: 'num' }, `${C.formatTenths(nutrition.values[0])} 大卡`) : h('span', { class: 'tag warn' }, '尚未算完');
  }

  // 卡片：兩欄的便當相簿（U12）。
  function bentoCard(bento, costs) {
    return h('button', { type: 'button', class: 'card bento-card', 'data-key': `${bento.date} ${bento.meal}`, onclick: () => openBento(bento) },
      thumb(bento),
      h('b', {}, dayLabel(bento.date)),
      h('span', {}, bento.meal),
      h('span', { class: 'row wrap' }, h('span', { class: 'num' }, money(costs.bento.get(bento.id))), nutritionText(bento)));
  }

  // 月曆下面列出那天的便當。
  function dayBento(bento, costs) {
    return h('button', { type: 'button', class: 'day-bento bento-card', 'data-key': `${bento.date} ${bento.meal}`, onclick: () => openBento(bento) },
      thumb(bento),
      h('div', { class: 'stack tight grow' },
        h('b', {}, bento.meal),
        h('span', {}, bento.dishes.map((dish) => dish.name).join('、')),
        h('span', { class: 'row wrap' }, h('span', { class: 'num' }, money(costs.bento.get(bento.id))), nutritionText(bento))));
  }

  const monthBar = (month, onpick) => h('div', { class: 'row between month-bar' },
    button(ico('left'), () => onpick(shiftMonth(month, -1)), 'icon-button plain-icon', { 'aria-label': '上個月' }),
    h('b', { class: 'num' }, `${Number(month.slice(0, 4))}年${Number(month.slice(5))}月`),
    button(ico('right'), () => onpick(shiftMonth(month, 1)), 'icon-button plain-icon', { 'aria-label': '下個月' }));

  function drawCalendar(costs) {
    view.month ||= today().slice(0, 7);
    view.day ||= today();
    const [y, m] = view.month.split('-').map(Number);
    const byDay = new Map();
    for (const bento of [...state.bentos].sort(byDate)) byDay.set(bento.date, [...(byDay.get(bento.date) ?? []), bento]);
    const cells = ['日', '一', '二', '三', '四', '五', '六'].map((day) => h('span', { class: 'week', 'aria-hidden': 'true' }, day));
    for (let i = 0; i < new Date(y, m - 1, 1).getDay(); i += 1) cells.push(h('span'));
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d += 1) {
      const date = `${view.month}-${pad(d)}`;
      const list = byDay.get(date) ?? [];
      cells.push(h('button', {
        type: 'button', class: date === today() ? 'today' : '', 'data-date': date, 'aria-pressed': String(date === view.day),
        'aria-label': `${m} 月 ${d} 日${date === today() ? '，今天' : ''}，${list.length} 個便當`,
        onclick: () => {
          view.day = date;
          render();
        },
      }, h('span', {}, String(d)), list.length > 0 && thumb(list[0], true), list.length > 1 && h('small', {}, `${list.length}個`)));
    }
    const chosen = byDay.get(view.day) ?? [];
    return [
      monthBar(view.month, (month) => {
        view.month = month;
        view.day = month === today().slice(0, 7) ? today() : `${month}-01`;
        render();
      }),
      h('div', { class: 'calendar' }, cells),
      h('h2', {}, dayLabel(view.day), view.day === today() && h('span', { class: 'today-tag' }, '今天')),
      chosen.length ? chosen.map((bento) => dayBento(bento, costs)) : [
        empty('這天沒有便當'),
        button('前往', async () => {
          await goTo(view.day, draft.meal);
          show('box');
        }, 'main', { id: 'go-day' }),
      ],
    ];
  }

  function drawList() {
    const { costs } = summaryOf(state);
    const all = [...state.bentos].sort((a, b) => byDate(b, a));
    return h('div', { class: 'stack' },
      h('div', { class: 'page-top' },
        h('h1', {}, '總覽'),
        h('div', { class: 'push' }, look('顯示方式', [['calendar', '月曆', 'calendar'], ['cards', '卡片', 'grid']], view.list, (key) => {
          view.list = key;
          render();
        }))),
      view.list === 'calendar' ? drawCalendar(costs) : [
        all.length ? h('div', { class: 'cards' }, all.slice(0, view.cards).map((bento) => bentoCard(bento, costs))) : empty('還沒有便當。到「便當」做第一個吧！'),
        all.length > view.cards && button(`看更多（還有 ${all.length - view.cards} 個）`, () => {
          view.cards += CARD_PAGE;
          render();
        }),
      ]);
  }

  // ---------- 庫存 ----------

  // 登記購買。也可以用來補登，存好後會把材料編號交給 onsaved。
  function purchaseSheet({ materialId = null, date = today(), onsaved, back } = {}) {
    const from = state;
    const form = { stocked: 'yes', materialId: materialId ?? '', name: '', icon: '', unit: 'g', grams: '', qty: '', price: '', date };
    const start = JSON.stringify(form);
    openSheet('登記購買', (sheet) => {
      const set = (key, after) => (event) => {
        form[key] = event.target.value;
        after?.();
      };
      const parts = h('div', { class: 'stack' });
      // 名稱改了只重畫圖案，不重畫整個表單，正在輸入的欄位才不會失去焦點。
      const pictureBox = h('div');
      const drawPicture = () => pictureBox.replaceChildren(materialChoices(form, form.name));
      const draw = () => {
        const chosen = materialOf(Number(form.materialId));
        const unit = chosen ? chosen.unit : form.unit.trim();
        parts.replaceChildren(...[
          form.stocked === 'yes' && field('材料', h('select', { id: 'buy-material', value: form.materialId, onchange: set('materialId', draw) },
            h('option', { value: '' }, '＋ 新的材料'), state.materials.map((one) => h('option', { value: one.id }, one.name)))),
          !(form.stocked === 'yes' && chosen) && field('名稱', textInput({ id: 'buy-name', maxlength: 20, placeholder: form.stocked === 'yes' ? '例如：高麗菜' : '例如：醬油', value: form.name, oninput: set('name'), onchange: drawPicture })),
          form.stocked === 'yes' && !chosen && (drawPicture(), group('圖案', pictureBox)),
          form.stocked === 'yes' && !chosen && h('div', { class: 'two' },
            field('單位（g、ml、顆…）', textInput({ id: 'buy-unit', maxlength: 4, value: form.unit, oninput: set('unit'), onchange: draw })),
            unit !== 'g' && field(`每 1${unit} 幾克`, numberInput({ id: 'buy-grams', placeholder: '可以不填', value: form.grams, oninput: set('grams') }))),
          h('div', { class: 'two' },
            form.stocked === 'yes' && field(`數量（${unit}）`, numberInput({ id: 'buy-qty', value: form.qty, oninput: set('qty') })),
            field('總價（元）', priceInput({ id: 'buy-price', value: form.price, oninput: set('price') }))),
          field('購買日', h('input', { type: 'date', id: 'buy-date', max: today(), value: form.date, onchange: set('date') })),
        ].filter(Boolean));
      };
      draw();
      sheet.body.append(
        !onsaved && materialId == null && group('要放進庫存嗎？', choices('要放進庫存嗎？', [['yes', '放進庫存'], ['no', '不放進庫存']], form.stocked, (key) => {
          form.stocked = key;
          draw();
        }, { kind: 'even', hideLabel: true })),
        parts,
        h('p', { class: 'soft' }, '別人送的，價格可以填 0。'),
      );
      sheet.footer.append(h('div', { class: 'buttons' }, button('儲存購買', async () => {
        try {
          const price = C.parsePrice(form.price);
          if (form.stocked === 'no') {
            await commit('saveExpense', { name: form.name, price, date: form.date }, { sheet, from, done: '已記帳，沒有放進庫存。' });
            return;
          }
          const id = Number(form.materialId) || null;
          const op = { materialId: id, qty: C.parseTenths(form.qty), price, date: form.date };
          if (!id) op.material = readMaterialForm(form);
          const saved = await commit('addPurchase', op, { sheet, from, done: '已登記購買，庫存增加了。' });
          if (saved) onsaved?.(id ?? state.batches.at(-1).materialId);
        } catch (error) {
          sheet.fail(error);
        }
      }, 'main', { id: 'buy-save' })));
    }, { isChanged: () => JSON.stringify(form) !== start, back });
  }

  const readMaterialForm = (form) => ({
    name: form.name,
    unit: form.unit.trim(),
    icon: form.icon || null,
    gramsPerUnit: form.unit.trim() !== 'g' && form.grams.trim() ? C.parseTenths(form.grams, '每單位的克數') : null,
  });

  function editPurchaseSheet(batch, back) {
    const from = state;
    const material = materialOf(batch.materialId);
    const form = { qty: tenthsText(batch.qty), price: String(batch.price), date: batch.date };
    const start = JSON.stringify(form);
    const set = (key) => (event) => { form[key] = event.target.value; };
    openSheet(`${material.name}：${batch.date}`, (sheet) => {
      const isGain = batch.kind === 'gain';
      sheet.body.append(isGain ? h('p', {}, `盤點時增加的 ${amount(material, batch.qty)}，成本是 0 元。還沒用過才能刪除。`) : h('div', { class: 'stack' },
        h('div', { class: 'two' },
          field(`數量（${material.unit}）`, numberInput({ id: 'edit-qty', value: form.qty, oninput: set('qty') })),
          field('總價（元）', priceInput({ id: 'edit-price', value: form.price, oninput: set('price') }))),
        field('購買日', h('input', { type: 'date', id: 'edit-date', max: today(), value: form.date, onchange: set('date') })),
        h('p', { class: 'soft' }, '修改數量或總價後，用過這一批的紀錄會重新計算成本。')));
      const save = (confirmed) => {
        try {
          const op = { id: batch.id, rev: batch.rev, qty: C.parseTenths(form.qty), price: C.parsePrice(form.price), date: form.date, confirmed };
          return commit('editPurchase', op, {
            sheet, from, done: '購買紀錄已修改。', confirm: async ({ affected }) => {
              if (await ask('重新計算成本？', `這次修改會影響 ${affected} 筆紀錄的成本，確認後會重新計算。`,
                [['yes', '確認修改', 'main'], ['', '不修改']]) === 'yes') await save(affected);
            },
          });
        } catch (error) {
          return sheet.fail(error);
        }
      };
      sheet.footer.append(h('div', { class: 'buttons' },
        button('刪除', async () => {
          if (await ask('刪除這筆紀錄？', `要刪除 ${batch.date} 的 ${material.name} ${amount(material, batch.qty)}。用過的紀錄不能刪除。`,
            [['yes', '確定刪除', 'danger'], ['', '不刪除', 'main']]) === 'yes') {
            await commit('deletePurchase', { id: batch.id, rev: batch.rev }, { sheet, from, done: '紀錄已刪除。' });
          }
        }, 'danger', { id: 'edit-delete' }),
        !isGain && button('儲存修改', () => save(), 'main', { id: 'edit-save' })));
    }, { isChanged: () => JSON.stringify(form) !== start, back });
  }

  function expenseSheet(expense) {
    const from = state;
    const form = { name: expense.name, price: String(expense.price), date: expense.date };
    const start = JSON.stringify(form);
    const set = (key) => (event) => { form[key] = event.target.value; };
    openSheet('調味料或耗材', (sheet) => {
      sheet.body.append(
        field('名稱', textInput({ maxlength: 20, value: form.name, oninput: set('name') })),
        field('總價（元）', priceInput({ value: form.price, oninput: set('price') })),
        field('購買日', h('input', { type: 'date', max: today(), value: form.date, onchange: set('date') })));
      sheet.footer.append(h('div', { class: 'buttons' },
        button('刪除', async () => {
          if (await ask('刪除這筆花費？', `要刪除 ${expense.date} 的「${expense.name}」，${expense.price} 元。`,
            [['yes', '確定刪除', 'danger'], ['', '不刪除', 'main']]) === 'yes') {
            await commit('deleteExpense', { id: expense.id, rev: expense.rev }, { sheet, from, done: '花費已刪除。' });
          }
        }, 'danger'),
        button('儲存修改', async () => {
          try {
            await commit('saveExpense', { id: expense.id, rev: expense.rev, name: form.name, price: C.parsePrice(form.price), date: form.date },
              { sheet, from, done: '花費已修改。' });
          } catch (error) {
            sheet.fail(error);
          }
        }, 'main')));
    }, { isChanged: () => JSON.stringify(form) !== start });
  }

  // 調整數量：其他料理、丟掉和盤點都會改變庫存，放在同一個畫面，用「用途」分開（試用回饋第四輪 13）。
  // 其他料理和丟掉填用掉多少；盤點填實際剩多少。做好的菜沒有盤點。
  function adjustSheet({ material, cook, back }) {
    const from = state;
    const seen = cook ? freeCooks(state).get(cook.id) : stockLeft(state, material.id);
    const form = { kind: 'other', qty: '', batchId: '', date: today(), note: '' };
    const start = JSON.stringify(form);
    const set = (key) => (event) => { form[key] = event.target.value; };
    const kinds = [['other', '其他料理'], ['waste', '丟掉'], ...(cook ? [] : [['count', '盤點']])];
    openSheet(`${(cook ?? material).name}：調整數量`, (sheet) => {
      const free = freeBatches(state);
      const parts = h('div', { class: 'side stack' });
      const draw = () => {
        const counting = form.kind === 'count';
        parts.replaceChildren(...[
          counting
            ? field('實際剩', numberInput({ id: 'count-qty', placeholder: material.unit, value: form.qty, oninput: set('qty') }))
            : field('用掉', numberInput({ id: 'out-qty', placeholder: cook ? '份（可以填 0.5）' : material.unit, value: form.qty, oninput: set('qty') })),
          !counting && !cook && field('哪一批', h('select', { id: 'out-batch', value: form.batchId, onchange: set('batchId') },
            h('option', { value: '' }, '先買的先扣'),
            state.batches.filter((b) => b.materialId === material.id && free.get(b.id) > 0).sort(C.byPurchase)
              .map((b) => h('option', { value: b.id }, `${b.date}・剩 ${amount(material, free.get(b.id))}`)))),
          !counting && field('日期', h('input', { type: 'date', id: 'out-date', max: today(), value: form.date, onchange: set('date') })),
          !counting && field('memo', textInput({ id: 'out-note', maxlength: 100, placeholder: '可以不填', value: form.note, oninput: set('note') })),
        ].filter(Boolean));
      };
      draw();
      sheet.body.classList.add('side');
      sheet.body.append(
        h('p', { class: 'adjust-left' }, '現在剩 ', h('b', { class: 'num' }, cook ? `${C.formatTenths(seen)} 份` : amount(material, seen))),
        group('用途', choices('用途', kinds, form.kind, (key) => {
          form.kind = key;
          form.qty = '';
          draw();
        }, { kind: 'even', hideLabel: true })),
        parts);
      sheet.footer.append(h('div', { class: 'buttons' }, button('儲存', async () => {
        try {
          if (form.kind === 'count') {
            await commit('stocktake', { materialId: material.id, actual: C.parseTenths(form.qty, '實際數量', { zero: true }), seen },
              { sheet, from, done: '庫存已修正。' });
            return;
          }
          const qty = C.parseTenths(form.qty, cook ? '份數' : '數量');
          await commit('addOut', {
            kind: form.kind, date: form.date, note: form.note,
            ...(cook ? { cookId: cook.id, portions: qty } : { materialId: material.id, qty, batchId: Number(form.batchId) || null }),
          }, { sheet, from, done: `已記為「${C.OUT_TYPES[form.kind]}」，庫存也更新了。` });
        } catch (error) {
          sheet.fail(error);
        }
      }, 'main', { id: 'adjust-save' })));
    }, { isChanged: () => JSON.stringify({ ...form, kind: '' }) !== JSON.stringify({ ...JSON.parse(start), kind: '' }), back }); // 只換用途不算修改
  }

  // 材料的詳細畫面：最上面是剩多少，接著是兩個常用動作和購買批次；名稱放在最下面，直接改（試用回饋第四輪 11、14）。
  function materialSheet(material) {
    const { costs } = summaryOf(state);
    const free = freeBatches(state);
    const batches = state.batches.filter((batch) => batch.materialId === material.id).sort(C.byPurchase);
    const form = { name: material.name, icon: material.icon ?? '', grams: tenthsText(material.gramsPerUnit) };
    const start = JSON.stringify(form);
    const from = state;
    openSheet(material.name, (sheet) => {
      // 先關閉這個畫面，再打開下一個，畫面才會是最新內容。下一個畫面按「返回」會回到這裡。
      const back = () => {
        const latest = materialOf(material.id);
        if (latest) materialSheet(latest);
      };
      // 換圖或改名還沒儲存時，先問要不要放棄。
      const next = (action) => () => sheet.leave(() => {
        if (materialOf(material.id)) action();
        else toast('這個材料已經不在了。');
      });
      const save = button('儲存修改', async () => {
        try {
          await commit('editMaterial', {
            id: material.id, rev: material.rev, name: form.name, unit: material.unit, icon: form.icon || null,
            gramsPerUnit: material.unit !== 'g' && form.grams.trim() ? C.parseTenths(form.grams, '每單位的克數') : null,
          }, { sheet, from, done: '材料已修改。' });
        } catch (error) {
          sheet.fail(error);
        }
      }, 'main', { id: 'material-save', hidden: true });
      const set = (key) => (event) => {
        form[key] = event.target.value;
        save.hidden = JSON.stringify(form) === start;
      };
      const total = sumOf(batches.filter((batch) => free.get(batch.id) > 0), 'qty');
      const worth = batches.reduce((all, batch) => all + costs.batchLeft.get(batch.id), 0n);
      // 名稱旁邊的筆：點了標題變成輸入欄。單位不是 g 的材料，順便可以改每 1 單位幾克。
      // 沒有自己選過圖案時，改名後照新名稱重新猜圖，畫面和儲存結果一致。
      const nameInput = textInput({ id: 'material-name', maxlength: 20, value: form.name, oninput: set('name'), onchange: () => { if (!form.icon) redrawPicture(); }, 'aria-label': '材料名稱' });
      const grams = material.unit !== 'g' && field(`每 1${material.unit} 幾克`, numberInput({ id: 'material-grams', placeholder: '可以不填', value: form.grams, oninput: set('grams') }));
      if (grams) grams.hidden = true;
      const picture = group('圖案', materialChoices(form, material.name));
      picture.hidden = true;
      // 右上角的圖本身就是按鈕：點了打開圖案選擇（業主 12-08：選過的圖要能再改）。
      const shown = () => Icons.material(form.icon || C.materialIcon({ name: form.name, icon: null }));
      const redrawPicture = () => {
        picture.querySelector('.group-body').replaceChildren(materialChoices(form, form.name));
        pictureButton.firstChild.replaceWith(shown());
      };
      const pictureButton = h('button', {
        type: 'button', class: 'picture-button', id: 'material-picture', 'aria-label': '換圖案', 'aria-expanded': 'false',
        onclick: () => { picture.hidden = !picture.hidden; pictureButton.setAttribute('aria-expanded', String(!picture.hidden)); },
      }, shown(), ico('edit'));
      picture.addEventListener('click', () => {
        save.hidden = JSON.stringify(form) === start;
        pictureButton.firstChild.replaceWith(shown());
      });
      sheet.title.append(button(ico('edit'), () => {
        sheet.title.replaceChildren(nameInput);
        picture.hidden = false;
        pictureButton.setAttribute('aria-expanded', 'true');
        if (grams) grams.hidden = false;
        nameInput.focus();
      }, 'plain icon-button', { id: 'material-rename', 'aria-label': '修改名稱' }));
      sheet.body.append(
        h('div', { class: 'stock-head' }, pictureButton,
          h('p', { class: 'stock-left' }, h('small', {}, '剩'),
            h('span', { class: 'amount num', id: 'material-left' }, C.formatTenths(stockLeft(state, material.id)), h('small', {}, material.unit))),
          h('p', { class: 'soft' }, h('span', { class: 'num' }, `共 ${amount(material, total)}`), '・', h('span', { class: 'num', id: 'material-value' }, `價值 ${money(worth)}`),
            material.gramsPerUnit != null && ['・', h('span', { class: 'num' }, `每${material.unit} ${C.formatTenths(material.gramsPerUnit)}g`)])),
        picture,
        grams,
        h('div', { class: 'buttons even' },
          button('調整數量', next(() => adjustSheet({ material, back })), '', { id: 'material-adjust' }),
          button('再買一批', next(() => purchaseSheet({ materialId: material.id, back })), '', { id: 'material-buy' })),
        h('section', {}, h('h3', {}, '購買批次'),
          batches.length ? batches.map((batch) => h('button', {
            type: 'button', class: 'entry batch', 'data-batch': batch.id, onclick: next(() => editPurchaseSheet(batch, back)),
          },
          h('span', { class: 'info' }, h('b', {}, batch.kind === 'gain' ? `${batch.date} 盤點增加` : `${batch.date} 購買`),
            h('span', { class: 'soft' }, `剩 ${amount(material, free.get(batch.id))}，價值 ${money(costs.batchLeft.get(batch.id))}`)),
          h('span', { class: 'num' }, `${amount(material, batch.qty)}・${batch.price} 元`), ico('right'))) : empty('還沒有購買紀錄。')),
        !batches.length && button('刪除材料', async () => {
          if (await ask('刪除這個材料？', `要刪除「${material.name}」。`, [['yes', '確定刪除', 'danger'], ['', '不刪除', 'main']]) === 'yes') {
            await commit('deleteMaterial', { id: material.id, rev: material.rev }, { sheet, from, done: '材料已刪除。' });
          }
        }, 'danger', { id: 'material-delete' }));
      sheet.footer.append(h('div', { class: 'buttons' }, save));
    }, { isChanged: () => JSON.stringify(form) !== start });
  }

  function cookSheet(cook) {
    const from = state;
    const isNew = !cook;
    const original = cook ? copy(cook) : { name: '', icon: 'carrot', method: '', date: today(), memo: '', portions: null, items: [], seasonings: [], nutrition: null };
    const used = cook ? C.cookUses(state).some((use) => use.cookId === cook.id) : false;
    const form = { name: original.name, icon: original.icon, date: original.date, memo: original.memo, portions: tenthsText(original.portions) };
    const costLine = h('p', { class: 'row between' });
    let mix;
    let nutrition;
    const content = () => ({
      ...(isNew ? {} : { id: original.id, rev: original.rev }),
      name: form.name.trim() || Icons.label(form.icon),
      icon: form.icon,
      date: form.date,
      memo: form.memo,
      portions: C.parseTenths(form.portions, '份數'),
      nutritionMode: nutrition?.mode() ?? defaultMode('cook'),
      ...mix.read(),
    });
    function update() {
      let text = '—';
      let problem = '';
      try {
        const next = C.apply(state, { type: 'saveCook', epoch: from.epoch, draft: { ...content(), nutrition: null } }, time());
        const saved = isNew ? next.cooks.at(-1) : next.cooks.find((one) => one.id === original.id);
        const total = C.summarize(next).costs.cook.get(saved.id) ?? 0n;
        text = `共 ${money(total)}，每份約 ${money((total * 10n) / BigInt(saved.portions))}`;
      } catch (error) {
        if (!(error instanceof C.RuleError)) throw error;
        if (error.code === 'SHORT' || error.code === 'DATE') problem = error.message;
      }
      costLine.replaceChildren(h('span', { class: problem ? 'error' : 'soft' }, problem || '成本（試算）'), h('b', { class: 'num', id: 'cook-cost' }, text));
      nutrition?.update();
    }
    const snapshot = () => JSON.stringify([form, mix.raw()]);
    let before = '';
    openSheet(isNew ? '煮好一批菜' : '做好的菜', (sheet) => {
      mix = mixEditor(original, {
        onchange: update, date: () => form.date, locked: used, saved: () => (isNew ? [] : state.cooks.find((one) => one.id === cook.id)?.items ?? []),
      });
      nutrition = nutritionEditor(original, content, (value) => C.ownNutrition(state, value), { kind: 'cook' });
      sheet.body.classList.add('side');
      const set = (key, after) => (event) => {
        form[key] = event.target.value;
        after?.();
      };
      if (!isNew) {
        const { costs } = summaryOf(state);
        sheet.body.append(
          h('p', {}, `剩 ${C.formatTenths(freeCooks(state).get(cook.id))} 份，價值 ${money(costs.cookLeft.get(cook.id))}`),
          button('調整數量', async () => {
            if ((snapshot() !== before || nutrition.isChanged()) && await ask('放棄修改？', '要先離開這個畫面，剛才的修改不會保留。',
              [['leave', '放棄修改', 'danger'], ['', '回去編輯', 'main']]) !== 'leave') return;
            sheet.close();
            adjustSheet({ cook, back: () => { const latest = state.cooks.find((one) => one.id === cook.id); if (latest) cookSheet(latest); } });
          }, '', { id: 'cook-out' }));
      }
      sheet.body.append(
        field('菜名', textInput({ id: 'cook-name', maxlength: 20, placeholder: '例如：滷紅蘿蔔', value: form.name, oninput: set('name') })),
        h('div', { class: 'two' },
          field('烹煮日', h('input', { type: 'date', id: 'cook-date', max: today(), value: form.date, onchange: set('date', update) })),
          field('可以分成幾份', priceInput({ id: 'cook-portions', value: form.portions, disabled: used, oninput: set('portions', update) }))),
        group('圖案', choices('圖案', Icons.keys.map((key) => [key, Icons.label(key)]), form.icon, (key) => { form.icon = key; }, { kind: 'icons', draw: Icons.draw, hideLabel: true })),
        mix.materials, mix.method, mix.seasonings,
        nutrition.element,
        !isNew && C.aiRequest(state, 'cook', cook.id) && button([ico('ai'), h('span', {}, 'AI 計算整批營養')], () => {
          if (snapshot() !== before || nutrition.isChanged()) {
            sheet.fail(new C.RuleError('有還沒儲存的修改。請先儲存，或關閉後重新打開，才能 AI 計算。'));
            return;
          }
          sheet.close();
          aiSheet('cook', cook.id);
        }, 'ai-start', { id: 'cook-ai' }),
        fold('memo', form.memo ? '已填寫' : '', h('textarea', { id: 'cook-memo', 'aria-label': 'memo', maxlength: 500, value: form.memo, oninput: set('memo') })));
      update();
      before = snapshot();
      sheet.footer.append(costLine, h('div', { class: 'buttons' },
        !isNew && button('刪除', async () => {
          if (await ask('刪除這批菜？', `要刪除「${cook.name}」，材料會退回庫存。用過的菜不能刪除。`,
            [['yes', '確定刪除', 'danger'], ['', '不刪除', 'main']]) === 'yes') {
            await commit('deleteCook', { id: cook.id, rev: cook.rev }, { sheet, from, done: '已刪除，材料也退回庫存了。' });
          }
        }, 'danger', { id: 'cook-delete' }),
        button(isNew ? '儲存並扣除材料' : '儲存修改', async () => {
          try {
            const value = content();
            await commit('saveCook', { draft: { ...value, nutrition: nutrition.read(value) } }, { sheet, from, done: '做好的菜已儲存。' });
          } catch (error) {
            sheet.fail(error);
          }
        }, 'main', { id: 'cook-save' })));
    }, { isChanged: () => snapshot() !== before || nutrition.isChanged() });
  }

  function outLabel(out) {
    const amounts = new Map();
    for (const alloc of out.allocs) {
      const id = state.batches.find((batch) => batch.id === alloc.batchId).materialId;
      amounts.set(id, (amounts.get(id) ?? 0) + alloc.qty);
    }
    return [
      ...[...amounts].map(([id, qty]) => `${materialOf(id).name} ${amount(materialOf(id), qty)}`),
      ...out.cooked.map((one) => `${state.cooks.find((cook) => cook.id === one.cookId).name} ${C.formatTenths(one.portions)}份`),
    ].join('、');
  }

  // 材料的圖案：選過的用選的，沒選過的依名稱猜一張。
  const materialPack = (material) => h('span', { class: 'pack', 'aria-hidden': 'true' }, Icons.material(C.materialIcon(material)));
  // 選材料圖案。還沒選的時候，先標出依名稱猜的那一張。
  const materialChoices = (form, name) => choices('圖案', Icons.materialKeys.map((key) => [key, Icons.materialLabel(key)]),
    form.icon || C.materialIcon({ name, icon: null }), (key) => { form.icon = key; }, { kind: 'icons', draw: Icons.material, hideLabel: true });

  // 其他用途的三種類型：顏色、圖示和文字（U9）。
  const OUT_LOOK = {
    other: ['t-other', '<path d="M6 13h20v7a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5zM4 13h24M12 9V6M16 9V5M20 9V6"/>'],
    waste: ['t-waste', '<path d="M7 9h18M13 9V6h6v3M9 9l1.5 16h11L23 9M14 13v8M18 13v8"/>'],
    adjust: ['t-adjust', '<path d="M9 5h14v22H9zM13 11l2 2 4-4M13 19l2 2 4-4"/>'],
  };

  // 從「其他用途」記錄：先選材料或做好的菜（S8）。
  function pickOutSheet() {
    const freeCook = freeCooks(state);
    const materials = state.materials.filter((one) => stockLeft(state, one.id) > 0);
    const cooks = state.cooks.filter((cook) => freeCook.get(cook.id) > 0);
    openSheet('記錄用途', (sheet) => {
      const pick = (action) => () => {
        sheet.close();
        action();
      };
      sheet.body.append(
        materials.length + cooks.length > 0 && h('p', { class: 'soft' }, '選一樣要記錄的材料或做好的菜。'),
        materials.length + cooks.length === 0 && empty('目前沒有庫存，也沒有做好的菜。'),
        materials.length > 0 && group('材料', h('div', { class: 'pick-list' }, materials.map((material) => button(
          [h('b', {}, material.name), h('span', { class: 'num' }, amount(material, stockLeft(state, material.id)))],
          pick(() => adjustSheet({ material })), 'soft-button', { 'data-pick': material.name })))),
        cooks.length > 0 && group('做好的菜', h('div', { class: 'pick-list' }, cooks.map((cook) => button(
          [h('b', {}, cook.name), h('span', { class: 'num' }, `${C.formatTenths(freeCook.get(cook.id))}份`)],
          pick(() => adjustSheet({ cook })), 'soft-button', { 'data-pick': cook.name })))));
    }, { small: true });
  }

  // 庫存的冰箱／條列（U7）：記住上次的選擇，存在這支手機，不放進備份。
  const stockLook = () => (pref('stock-look') === 'rows' ? 'rows' : 'fridge');

  function drawStock() {
    const { costs } = summaryOf(state);
    const free = freeBatches(state);
    const freeCook = freeCooks(state);
    const newest = (a, b) => b.date.localeCompare(a.date) || b.id - a.id;
    // S13：剩餘量／總量。總量只加總還有剩的批次。
    const leftOf = (material) => stockLeft(state, material.id);
    const totalOf = (material) => sumOf(state.batches.filter((batch) => batch.materialId === material.id && free.get(batch.id) > 0), 'qty');
    const ratio = (left, total) => `${total ? Math.round((left / total) * 1000) / 10 : 0}%`;
    const stockText = (material) => `${C.formatTenths(leftOf(material))}／${amount(material, totalOf(material))}`;
    const usedUp = (items) => items.length > 0 && h('div', { class: 'used-up' }, h('b', {}, '已經用完'),
      h('div', { class: 'row wrap' }, items));

    const sections = {
      materials: () => {
        const list = state.materials.filter((one) => leftOf(one) > 0);
        const gone = state.materials.filter((one) => leftOf(one) === 0);
        const open = (material) => () => materialSheet(material);
        const shown = stockLook() === 'fridge'
          ? h('div', { class: 'fridge' }, Array.from({ length: Math.ceil(list.length / 2) }, (_, row) => h('div', { class: 'shelf' },
            list.slice(row * 2, row * 2 + 2).map((material) => h('button', {
              type: 'button', class: 'jar material', 'data-name': material.name, onclick: open(material),
            }, materialPack(material), h('span', { class: 'label' }, h('b', {}, material.name), h('span', { class: 'num' }, stockText(material)),
              h('span', { class: 'left', style: { '--p': ratio(leftOf(material), totalOf(material)) }, 'aria-hidden': 'true' })))))))
          : h('div', { class: 'sheet-list' }, list.map((material) => h('button', {
            type: 'button', class: 'material row-item', 'data-name': material.name, onclick: open(material),
          }, materialPack(material), h('span', { class: 'info' },
            h('span', { class: 'line' }, h('b', {}, material.name), h('span', { class: 'num' }, stockText(material))),
            h('span', { class: 'ten', style: { '--p': ratio(leftOf(material), totalOf(material)) }, 'aria-hidden': 'true' })))));
        return [
          state.materials.length ? (list.length > 0 && shown) : empty('還沒有材料。買菜後先在這裡登記。'),
          usedUp(gone.map((material) => h('button', { type: 'button', class: 'plain material gone', 'data-name': material.name, onclick: open(material) },
            h('span', {}, material.name), h('span', { class: 'num' }, amount(material, 0))))),
        ];
      },
      // 做好的菜：和材料共用冰箱／條列的切換；一格是一份（U8）。
      cooks: () => {
        const list = [...state.cooks].sort(newest);
        const live = list.filter((cook) => freeCook.get(cook.id) > 0);
        const card = (cook) => {
          const left = freeCook.get(cook.id) / 10;
          return h('button', { type: 'button', class: 'material row-item cook', 'data-name': cook.name, onclick: () => cookSheet(cook) },
            h('span', { class: 'pack' }, Icons.draw(cook.icon)),
            h('span', { class: 'info' },
              h('span', { class: 'line' }, h('b', {}, cook.name), h('span', { class: 'num' }, `${C.formatTenths(freeCook.get(cook.id))}／${C.formatTenths(cook.portions)}份`)),
              cook.portions <= MAX_PORTION_DOTS * 10 && h('span', { class: 'portions', 'aria-hidden': 'true' }, Array.from({ length: Math.ceil(cook.portions / 10) }, (_, i) => h('i', { style: { '--p': `${Math.max(0, Math.min(1, left - i)) * 100}%` } }))),
              h('span', { class: 'line soft' }, h('span', {}, `${dayLabel(cook.date).replace(/（.）$/, '')}煮`), h('span', { class: 'num' }, `剩餘價值 ${money(costs.cookLeft.get(cook.id))}`))));
        };
        const jar = (cook) => h('button', { type: 'button', class: 'jar cook', 'data-name': cook.name, onclick: () => cookSheet(cook) },
          h('span', { class: 'pack', 'aria-hidden': 'true' }, Icons.keeper(cook.icon)),
          h('span', { class: 'label' }, h('b', {}, cook.name), h('span', { class: 'num' }, `${C.formatTenths(freeCook.get(cook.id))}／${C.formatTenths(cook.portions)}份`),
            cook.portions <= MAX_PORTION_DOTS * 10 && h('span', { class: 'portions', 'aria-hidden': 'true' }, Array.from({ length: Math.ceil(cook.portions / 10) }, (_, i) => h('i', { style: { '--p': `${Math.max(0, Math.min(1, freeCook.get(cook.id) / 10 - i)) * 100}%` } })))));
        const shown = stockLook() === 'fridge'
          ? h('div', { class: 'fridge' }, Array.from({ length: Math.ceil(live.length / 2) }, (_, row) => h('div', { class: 'shelf' }, live.slice(row * 2, row * 2 + 2).map(jar))))
          : h('div', { class: 'sheet-list' }, live.map(card));
        return [
          live.length ? shown : empty('還沒有做好的菜。'),
          usedUp(list.filter((cook) => freeCook.get(cook.id) === 0).map((cook) => h('button', {
            type: 'button', class: 'plain cook gone', 'data-name': cook.name, onclick: () => cookSheet(cook),
          }, h('span', {}, cook.name), h('span', { class: 'num' }, `${dayLabel(cook.date).replace(/（.）$/, '')}煮`)))),
        ];
      },
      // 其他用途：固定用條列，不顯示切換按鈕（U9）。
      outs: () => [
        state.outs.length ? h('div', { class: 'sheet-list' }, [...state.outs].sort(newest).map((out) => {
          const [kind, art] = OUT_LOOK[out.type];
          const badge = h('span', { class: `badge ${kind}`, 'aria-hidden': 'true' });
          badge.innerHTML = `<svg viewBox="0 0 32 32" focusable="false">${art}</svg>`; // 固定的圖案，沒有使用者輸入。
          return h('div', { class: 'out' },
            badge,
            h('div', { class: 'info' },
              h('span', { class: 'line' }, h('b', {}, outLabel(out)), h('span', { class: 'num' }, money(costs.out.get(out.id)))),
              h('span', { class: 'line' }, h('span', { class: `kind ${kind}` }, C.OUT_TYPES[out.type]), h('span', {}, dayLabel(out.date))),
              out.note && h('span', { class: 'soft' }, out.note)),
            button('撤回', async () => {
              const from = state;
              if (await ask('撤回這筆紀錄？', `${outLabel(out)} 會退回去。`, [['yes', '確定撤回', 'main'], ['', '不撤回']]) === 'yes') {
                await commit('undoOut', { id: out.id, rev: out.rev }, { from, done: '已撤回，數量也退回去了。' });
              }
            }));
        })) : empty('還沒有紀錄。'),
      ],
    };
    const actions = {
      materials: button([ico('plus'), h('span', {}, '登記購買')], () => purchaseSheet(), 'main', { id: 'add-buy' }),
      cooks: button([ico('plus'), h('span', {}, '煮好一批菜')], () => cookSheet(null), 'main', { id: 'add-cook' }),
      outs: button([ico('plus'), h('span', {}, '其他料理／丟掉')], pickOutSheet, 'main', { id: 'add-out' }),
    };
    return h('div', { class: 'stack' },
      h('div', { class: 'page-top' },
        h('h1', {}, '庫存'),
        view.stock !== 'outs' && look('庫存的顯示方式', [['fridge', '冰箱', 'fridge'], ['rows', '條列', 'list']], stockLook(), (key) => {
          pref('stock-look', key);
          render();
        }),
        h('div', { class: 'push' }, actions[view.stock])),
      h('div', { class: 'tabs', role: 'group', 'aria-label': '庫存種類' }, [['materials', '材料'], ['cooks', '做好的菜'], ['outs', '其他用途']].map(([key, text]) => h('button', {
        type: 'button', 'aria-pressed': String(view.stock === key), onclick: () => {
          view.stock = key;
          render();
        },
      }, text))),
      sections[view.stock]());
  }

  // ---------- 記帳 ----------

  // 錢用到哪裡（U11）：比例條和每一項的金額、比例，合計等於實際花費。
  const WHERE = [
    ['bento', '便當', '#3d78b8'], ['other', '其他料理', '#4f8a3c'], ['waste', '丟掉', '#d0a01e'], ['adjust', '盤點差額', '#8a5fb0'],
    ['nonStock', '調味料和耗材', '#1f9a8a'],
  ];
  function wherePart(total) {
    const unused = total.stock + total.cooked;
    const parts = [...WHERE.map(([key, label, color]) => ({ key, label, color, value: total[key] })), { key: 'unused', label: '未使用', value: unused }];
    const share = (value) => (total.actual > 0n ? Number((value * 10000n) / total.actual) / 100 : 0);
    const percent = (value) => `${share(value).toFixed(1)}%`;
    const bar = h('div', { class: 'where-bar', role: 'img', 'aria-label': parts.map((one) => `${one.label} ${percent(one.value)}`).join('，') },
      parts.filter((one) => one.value > 0n).map((one) => h('i', { class: one.key === 'unused' ? 'unused' : '', style: { flex: `${share(one.value)} 1 0`, ...(one.color ? { background: one.color } : {}) } })));
    const row = (one, kind = '') => h('tr', { class: kind },
      h('th', { scope: 'row' }, kind === 'sub' ? '' : h('span', { class: `chip${one.key === 'unused' ? ' unused' : ''}`, style: one.color ? { background: one.color } : {} }), one.label),
      h('td', { 'data-key': one.key }, money(one.value)), h('td', { class: 'share' }, percent(one.value)));
    return fold('錢用到哪裡', '', [bar, h('table', { class: 'where-list', id: 'money-check' }, h('tbody', {},
      parts.map((one) => row(one)),
      row({ key: 'stock', label: '庫存', value: total.stock }, 'sub'),
      row({ key: 'cooked', label: '做好的菜', value: total.cooked }, 'sub'),
      h('tr', { class: 'total' }, h('th', { scope: 'row' }, '合計＝實際花費'),
        h('td', { 'data-key': 'actual' }, money(total.bento + total.other + total.waste + total.adjust + total.nonStock + unused)), h('td'))))], { id: 'money-where' });
  }

  function drawMoney() {
    const month = view.moneyMonth;
    const total = summaryOf(state, month);
    const inMonth = (one) => !month || one.date.startsWith(`${month}-`);
    const isActual = view.money === 'actual';
    const entries = isActual ? [
      ...state.batches.filter((batch) => batch.kind === 'buy').map((batch) => {
        const material = materialOf(batch.materialId);
        return { id: batch.id, date: batch.date, name: material.name, note: amount(material, batch.qty), cost: `${batch.price} 元`, open: () => editPurchaseSheet(batch) };
      }),
      ...state.expenses.map((one) => ({ id: one.id, date: one.date, name: one.name, tag: '不放進庫存', cost: `${one.price} 元`, open: () => expenseSheet(one) })),
    ] : state.bentos.map((bento) => ({
      id: bento.id, date: bento.date, name: bento.meal, note: bento.dishes.map((dish) => dish.name).join('、'),
      cost: money(total.costs.bento.get(bento.id)), open: () => openBento(bento), bento,
    }));
    const list = entries.filter(inMonth).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const days = [];
    for (const one of list) {
      if (days.at(-1)?.date !== one.date) days.push({ date: one.date, list: [] });
      days.at(-1).list.push(one);
    }
    const sum = isActual ? total.actual : total.bento;

    return h('div', { class: 'stack' },
      h('div', { class: 'page-top' },
        h('h1', {}, '記帳'),
        h('div', { class: 'push' }, look('期間', [['', '全部期間'], ['month', '單月']], month ? 'month' : '', (key) => {
          view.moneyMonth = key ? today().slice(0, 7) : '';
          render();
        }))),
      h('div', { class: 'tabs', role: 'group', 'aria-label': '花費種類' }, [['actual', '實際花費'], ['bento', '便當花費']].map(([key, text]) => h('button', {
        type: 'button', 'aria-pressed': String(view.money === key), onclick: () => {
          view.money = key;
          render();
        },
      }, text))),
      month && monthBar(month, (next) => {
        view.moneyMonth = next;
        render();
      }),
      h('div', { class: 'row between money-head' },
        h('p', { class: 'amount num' }, h('span', { id: 'money-total' }, money(sum).replace(' 元', '')), h('small', {}, '元')),
        h('span', { class: 'soft' }, isActual ? '包含調味料和耗材' : '包含預排的便當')),
      h('section', { class: 'ledger' },
        h('h2', {}, isActual ? '購買紀錄' : '便當紀錄'),
        days.length ? days.map((day) => [h('h3', { class: 'day-head' }, dayLabel(day.date)), day.list.map((one) => h('button', { type: 'button', class: 'entry plain-entry', onclick: one.open },
          one.bento && thumb(one.bento, true),
          h('b', {}, one.name), one.note && h('span', {}, one.note), one.tag && h('span', { class: 'tag' }, one.tag),
          h('span', { class: 'num' }, one.cost), ico('right')))]) : empty('這段期間沒有紀錄。'),
      ),
      isActual && !month && h('section', { class: 'ledger where-card' }, wherePart(total)));
  }

  // ---------- 設定、備份和還原 ----------

  function download(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  const fileTime = () => {
    const now = new Date();
    return `${dateText(now).replaceAll('-', '')}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  };

  // 備份會包含照片，先讓使用者知道大概多大（K11）。
  function photoTotalText() {
    const { count, size } = C.photoTotal(state);
    if (!count) return '照片 0 張。';
    const mb = size / 1024 / 1024;
    return `照片 ${count} 張，${mb < 0.1 ? '不到 0.1' : `約 ${mb.toFixed(1)}`} MB，會一起放進備份。`;
  }

  async function exportBackup() {
    if (isDirty()) toast('還沒儲存的便當不會放進備份。');
    await write(async () => {
      const latest = await Store.load();
      const now = Date.now();
      const photos = await Store.readPhotos([...C.photoIds(latest)]);
      download(C.makeBackup(latest, now, photos), `boxed-lunch-backup-${fileTime()}.json`);
      return Store.markExported({ epoch: latest.epoch, rev: latest.rev, now });
    }, { done: '已開始匯出。請確認檔案下載完成，並存到手機以外的地方。' });
  }

  function pickBackup() {
    // 不限制檔案種類，因為有些手機會把備份檔顯示成其他種類。
    const input = h('input', { type: 'file', id: 'backup-file', style: { display: 'none' }, onchange: () => restoreFile(input.files[0]) });
    $('backup-file')?.remove();
    document.body.append(input);
    input.click();
  }

  async function restoreFile(file) {
    if (!file) return;
    let backup;
    try {
      if (file.size > 400 * 1024 * 1024) throw new C.RuleError('檔案太大，不是便當 app 的備份檔。');
      backup = C.readBackup(await file.text(), today());
    } catch (error) {
      const reason = error instanceof C.RuleError ? error.message : '無法讀取這個檔案。';
      await ask('無法還原', `${reason}\n原本的資料沒有改動。`, [['', '知道了', 'main']]);
      return;
    }
    const { counts } = backup;
    const answer = await ask('用這份備份取代全部資料？', [
      `備份時間：${new Date(backup.exportedAt).toLocaleString('zh-TW')}`,
      `便當：${counts.bentos} 個`,
      `材料：${counts.materials} 種`,
      `購買紀錄：${counts.purchases} 筆`,
      `做好的菜：${counts.cooks} 批`,
      `照片：${counts.photos} 張`,
      `實際花費：${money(backup.actual)}`,
      `便當花費：${money(backup.bento)}`,
      '',
      '目前 app 裡的資料會全部被取代，無法復原。還沒儲存的便當也會消失。',
    ].join('\n'), [['yes', '取代並還原', 'danger'], ['', '不還原', 'main']]);
    if (answer === 'yes') await replaceAll(() => Store.restore(backup), '備份已還原。');
  }

  async function replaceAll(action, done) {
    const wasBroken = state === null;
    if (await write(async () => {
      state = await action();
      openToday(); // 舊的便當已經不適用，換成今天的便當，才能重畫畫面。
      return state;
    }, { done })) {
      if (wasBroken) tab = 'settings';
      render();
    }
  }

  async function clearAll() {
    const first = await ask('清除全部資料？', '所有便當、庫存、花費和營養紀錄都會刪除，無法復原。\n建議先匯出備份，並確認檔案已經存好。',
      [['backup', '先匯出備份', 'main'], ['next', '繼續清除', 'danger'], ['', '不清除']]);
    if (first === 'backup') await exportBackup();
    if (first !== 'next') return;
    if (await ask('最後確認', '真的要刪除 app 裡的全部資料嗎？這個動作無法復原。',
      [['yes', '刪除全部資料', 'danger'], ['', '不刪除', 'main']]) === 'yes') await replaceAll(() => Store.clear(), '全部資料已清除。');
  }

  function drawSettings() {
    const { exportedAt, exportedRev } = state.meta;
    const storageText = {
      kept: 'Chrome 已同意保留資料。手機空間不足時，不會自動清除。',
      refused: 'Chrome 目前沒有同意保留資料。手機空間不足時，資料可能會被自動清除。',
      unknown: '還不知道 Chrome 是否同意保留資料。',
    };
    return h('div', { class: 'stack' },
      h('h1', {}, '設定'),
      h('section', { class: 'card stack tight' },
        h('h2', {}, '便當盒'),
        h('label', { class: 'row between switch' }, h('span', {}, '位置設定', h('br'), h('small', { class: 'soft' }, '不用拖曳，也能在「更多設定」移動菜')),
          h('input', { type: 'checkbox', role: 'switch', id: 'position-setting', checked: positionSetting(), onchange: (event) => { pref('position', event.target.checked ? 'on' : 'off'); } }))),
      h('section', { class: 'card stack' },
        h('h2', {}, '備份'),
        h('p', {}, exportedAt === null ? '還沒有匯出過備份。' : `上次備份：${new Date(exportedAt).toLocaleString('zh-TW')}${
          state.rev === exportedRev ? '，之後沒有變動。' : '，之後有新的變動。'}`),
        h('p', { id: 'photo-total' }, photoTotalText()),
        h('p', { class: 'soft' }, '備份檔沒有加密，打開就能看到飲食和花費紀錄。請存到手機以外、只有自己能看到的地方。'),
        button('匯出備份', exportBackup, 'main', { id: 'export' }),
        button('還原備份', pickBackup, '', { id: 'restore' })),
      h('section', { class: 'card stack' },
        h('h2', {}, '資料存在哪裡'),
        h('p', {}, '只存在這支手機的 Chrome 裡，不會上傳。清除 Chrome 的網站資料，也會刪除這裡的紀錄。'),
        h('p', { id: 'storage' }, storageText[storage]),
        h('p', { class: 'soft' }, '即使 Chrome 同意保留，也不能取代備份。'),
        storage !== 'kept' && button('請 Chrome 保留資料', askToKeep),
        h('p', { class: 'soft', id: 'offline' }, offlineReady ? '已經可以離線使用。' : '還不能離線使用，請先保持連線。')),
      h('section', { class: 'card stack' },
        h('h2', {}, '清除資料'),
        h('p', { class: 'soft' }, '開始記錄真實便當前，可以在這裡清除測試資料。'),
        button('清除全部資料', clearAll, 'danger', { id: 'clear' })));
  }

  // 資料有問題時，不改動原本的資料，讓使用者自己決定。
  function drawProblem(error) {
    const isData = error instanceof Store.DataProblem;
    console.error(error);
    $('tabs').replaceChildren();
    $('notices').replaceChildren();
    $('view').replaceChildren(h('div', { class: 'stack', id: 'problem' },
      h('h1', {}, '無法讀取資料'),
      h('p', { class: 'error' }, error?.name === 'QuotaExceededError'
        ? '原因：手機空間不足。請清出一些空間，再按「重新讀取」。'
        : `原因：${error?.message || '瀏覽器無法打開資料庫'}`),
      h('p', {}, '原本的資料沒有被清除或修改。請先不要清除 Chrome 的資料，也不要解除安裝。'),
      button('重新讀取', () => window.location.reload(), 'main'),
      isData && button('下載原始資料', () => download(JSON.stringify(error.raw), `boxed-lunch-raw-${fileTime()}.json`)),
      isData && h('p', { class: 'soft' }, '原始資料可以留著查原因，但不是備份檔，不能用來還原。還原備份前，建議先下載。'),
      isData && button('還原備份', pickBackup, 'danger')));
  }

  // ---------- 顯示畫面 ----------

  function drawTabs() {
    $('tabs').replaceChildren(...TABS.map(([key, label, art]) => {
      const mark = h('span', { class: 'mark', 'aria-hidden': 'true' });
      mark.innerHTML = `<svg viewBox="0 0 32 32" focusable="false">${art}</svg>`; // 固定的圖案，沒有使用者輸入。
      return h('button', {
        type: 'button', class: key === 'box' ? 'hero' : '', 'data-tab': key, 'aria-current': key === tab ? 'page' : null, onclick: () => show(key),
      }, mark, h('span', { class: 'name' }, label),
      key === 'box' && isDirty() && h('span', { class: 'dot', role: 'img', 'aria-label': '有還沒儲存的便當' }));
    }));
  }

  function drawNotices() {
    $('notices').replaceChildren(...[
      waitingWorker && h('div', { class: 'notice stack tight' },
        h('p', {}, '有新版本。更新時，還沒儲存的內容會消失；已儲存的資料不受影響。'),
        button('更新', async () => {
          if (await canLeaveDraft()) {
            draftBase = JSON.stringify(draft);
            waitingWorker.postMessage('update');
          }
        }, '', { id: 'update' })),
      C.needsBackup(state, Date.now()) && h('div', { class: 'notice stack tight', id: 'backup-notice' },
        h('p', {}, '資料有變動，而且已經超過 7 天沒有備份。'),
        button('匯出備份', exportBackup)),
    ].filter(Boolean));
  }

  function render() {
    if (!state) return;
    const draw = { box: drawBox, list: drawList, stock: drawStock, money: drawMoney, settings: drawSettings };
    const { scrollY } = window;
    $('view').replaceChildren(draw[tab]());
    drawTabs();
    drawNotices();
    window.scrollTo(0, scrollY);
  }

  function show(next) {
    tab = next;
    render();
    window.scrollTo(0, 0);
    $('view').focus({ preventScroll: true });
  }

  // 顯示最新資料。便當內容和畫面要一起更新，不能只更新其中一個。
  // 手指按下的地方。手機會把點在按鈕旁邊的點擊算給那個按鈕；便當框很窄，點框常被算成點旁邊的菜。
  let pressed = null;
  // 觸控時，連 pointerdown 的目標也會被算給旁邊的按鈕，但座標還是手指真正的位置，所以用座標找。
  document.addEventListener('pointerdown', (event) => { pressed = document.elementFromPoint(event.clientX, event.clientY) ?? event.target; }, { capture: true });
  // 鍵盤操作沒有按下的位置（detail 是 0），照點擊的目標。
  const pressedTarget = (event) => (event.detail > 0 && pressed?.isConnected ? pressed : event.target);
  const pressedOn = (event, element) => element.contains(pressedTarget(event));

  document.addEventListener('click', (event) => {
    if (tab !== 'box' || selected === null || sheetOpen() || busy) return;
    const target = pressedTarget(event);
    if (!target.isConnected || target.closest('#box .dish, #dish-bar button, #tabs, dialog')) return;
    selected = null;
    const focusId = document.activeElement?.matches('input, textarea, select') ? document.activeElement.id : '';
    render();
    if (focusId) $(focusId)?.focus({ preventScroll: true });
  });

  let drawLater = false;
  document.addEventListener('focusout', () => setTimeout(() => {
    if (drawLater && !document.activeElement?.matches('input, textarea')) refresh();
  }));

  function refresh() {
    if (!state) return;
    syncDraft();
    if (stale) return; // 編輯畫面關閉後會再執行一次。
    const active = document.activeElement;
    const typing = active?.matches('input, textarea');
    if (typing && isDirty()) {
      drawNotices(); // 正在輸入時不重畫，避免打斷輸入；儲存時會再檢查。
      drawLater = true; // 離開輸入框後補畫，花費和營養才不會停在舊的數字（第二輪審查）。
      return;
    }
    drawLater = false;
    render();
    const next = typing && active.id ? $(active.id) : null;
    next?.focus({ preventScroll: true });
    if (next?.matches('textarea')) next.setSelectionRange(next.value.length, next.value.length);
  }

  // 重新讀取最新資料。
  async function reload() {
    if (!state) return;
    if (busy) {
      missed = true;
      return;
    }
    try {
      const latest = await Store.load();
      if (busy) {
        missed = true;
        return;
      }
      const changed = latest.rev !== state.rev || latest.epoch !== state.epoch || latest.meta.exportedRev !== state.meta.exportedRev;
      useState(latest);
      if (changed || stale) refresh();
      else drawNotices(); // 資料沒變，也可能已經超過 7 天沒有備份。
    } catch (error) {
      console.error(error);
      if (error instanceof Store.DataProblem) {
        state = null;
        document.querySelectorAll('dialog').forEach((dialog) => dialog.remove());
        drawProblem(error);
      } else toast('無法讀取最新資料，請重新打開 app。');
    }
  }

  async function setupOffline() {
    if (!('serviceWorker' in navigator)) return;
    let updating = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // 第一次安裝不用重新整理，更新版本時才需要。
      if (updating) window.location.reload();
      updating = true;
    });
    try {
      const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const check = () => {
        waitingWorker = registration.active ? registration.waiting : null;
        if (state) drawNotices();
      };
      check();
      registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', check));
      await navigator.serviceWorker.ready;
      offlineReady = true;
      if (state && tab === 'settings') render();
    } catch (error) {
      console.warn('無法準備離線使用', error);
    }
  }

  window.addEventListener('beforeunload', (event) => {
    if (isDirty() || document.querySelector('dialog[open]')) event.preventDefault();
  });
  // 打開 app 時顯示今天的便當。
  let shownDay = null;
  function openToday() {
    shownDay = today();
    const todays = state.bentos.filter((bento) => bento.date === shownDay).sort(byDate);
    if (todays.length) setDraft(todays[0]);
    else newDraft();
  }
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    await reload();
    // 過了午夜才回到 app 時，手機常常不會重新打開 app。
    // 便當沒有改到一半，就像剛打開一樣換到今天；改到一半就保留內容，只更新「今天」的標示。
    if (!state || shownDay === null || shownDay === today()) return;
    if (!isDirty() && !sheetOpen() && !busy) openToday();
    else shownDay = today();
    if (!sheetOpen()) render();
  });
  Store.onChange(reload);

  (async () => {
    try {
      state = await Store.load();
    } catch (error) {
      drawProblem(error);
      return;
    }
    openToday();
    render();
    try {
      if (await navigator.storage.persisted()) storage = 'kept';
    } catch { /* 無法得知時，維持「還不知道」。 */ }
  })();
  setupOffline();
})();
