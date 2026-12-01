'use strict';
// 所有畫面。規則和計算都在 core.js，資料庫在 store.js。
(() => {
  const C = BentoCore;
  const Store = BentoStore;
  const Icons = BentoIcons;
  const METHODS = ['炒', '煎', '燙', '蒸', '滷', '烤', '炸', '涼拌', '生食'];
  const TABS = [['box', '便', '便當'], ['list', '暦', '總覽'], ['stock', '蔵', '庫存'], ['money', '帳', '記帳'], ['settings', '設', '設定']];
  const DELETE_MODES = [['return', '退回庫存'], ['other', '記為其他料理'], ['waste', '記為丟掉']];
  const CARD_PAGE = 30;

  let state = null;
  let tab = 'box';
  let draft = null; // 正在編輯的便當，按「儲存便當」後才會存進資料庫。
  let draftBase = '';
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
      else if (key === 'style') Object.assign(element.style, value);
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
  function openSheet(title, build, { small = false, isChanged = () => false, onclose } = {}) {
    const body = h('div', { class: 'body stack' });
    const footer = h('footer');
    const error = h('p', { class: 'error', role: 'alert' });
    const dialog = h('dialog', { class: small ? 'small' : '', 'aria-label': title });
    const sheet = {
      body,
      footer,
      fail: (problem) => { error.textContent = problem ? explain(problem) : ''; },
      close: () => {
        if (!dialog.isConnected) return;
        dialog.close();
        dialog.remove();
        onclose?.();
        if (stale) queueMicrotask(() => { if (stale) refresh(); });
      },
    };
    const leave = async () => {
      if (busy) return;
      if (isChanged() && await ask('放棄修改？', '剛才修改的內容還沒有保留。', [['leave', '放棄修改', 'danger'], ['stay', '繼續編輯', 'main']]) !== 'leave') return;
      sheet.close();
    };
    dialog.append(h('header', {}, h('h2', {}, title), button('✕', leave, 'plain icon-button', { 'aria-label': '關閉' })), body, footer);
    dialog.addEventListener('cancel', (event) => {
      if (event.target !== dialog) return;
      event.preventDefault();
      leave();
    });
    // 瀏覽器有時會強制關閉，這時也要清理乾淨。
    dialog.addEventListener('close', (event) => {
      if (event.target === dialog && dialog.isConnected) sheet.close();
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
    document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
    toast('資料剛剛還原或清除過，所以關閉了編輯畫面。請重新選擇。');
  }

  // 執行會寫入資料庫的動作。同時只能執行一個，避免連按兩次就存兩筆。
  async function write(action, { sheet, done, confirm } = {}) {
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
      if (sheet) sheet.fail(problem);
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

  // ---------- 正在編輯的便當 ----------

  function defaultMeal() {
    const hour = new Date().getHours();
    if (hour < 10) return '早餐';
    return hour < 15 ? '午餐' : '晚餐';
  }

  function setDraft(bento) {
    draft = { ...copy(bento), epoch: state.epoch };
    draftBase = JSON.stringify(draft);
  }
  const newDraft = (date = today()) => setDraft({ date, meal: defaultMeal(), memo: '', dishes: [] });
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
    return await ask('放棄還沒儲存的便當？', '目前的便當還沒儲存。放棄後不會扣庫存，但剛才修改的內容會消失。',
      [['leave', '放棄修改', 'danger'], ['stay', '回去編輯', 'main']]) === 'leave';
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
  function preview(value) {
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

  async function saveDraft() {
    const isNew = draft.id == null;
    const saving = copy(draft);
    const ids = new Set(state.bentos.map((one) => one.id));
    await write(async () => {
      const next = await Store.commit({ type: 'saveBento', epoch: saving.epoch, draft: saving }, time());
      const saved = isNew ? next.bentos.filter((one) => !ids.has(one.id)).at(-1) : next.bentos.find((one) => one.id === saving.id);
      draft = { ...copy(saved), epoch: next.epoch };
      draftBase = JSON.stringify(draft);
      return next;
    }, { done: '便當已儲存，庫存也更新了。' });
  }

  async function copyDraft() {
    if (!await canLeaveDraft()) return;
    if (isDirty()) {
      const original = state.bentos.find((one) => one.id === draft.id);
      if (!original) return;
      setDraft(original);
    }
    const next = copy(draft);
    delete next.id;
    delete next.rev;
    next.date = today();
    for (const dish of next.dishes) {
      delete dish.id;
      for (const item of dish.items) delete item.id;
    }
    draft = next;
    draftBase = '';
    render();
    toast('已複製。選好日期後，按「儲存便當」才會扣庫存。');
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
  const place = (size, x, y) => ({
    left: percent(x, C.COLS), top: percent(y, C.ROWS), width: percent(C.SIZES[size].w, C.COLS), height: percent(C.SIZES[size].h, C.ROWS),
  });
  function dishClass(size) {
    const { w, h: height } = C.SIZES[size];
    return `dish${height === 1 ? ' wide-low' : ''}${w * height >= 12 ? ' big' : ''}`;
  }

  function thumb(bento, mini = false) {
    return h('div', { class: `bento thumb${mini ? ' mini' : ''}`, 'aria-hidden': 'true' },
      h('div', { class: 'inside' }, bento.dishes.map((dish) => h('div', {
        class: 'dish', style: { ...place(dish.size, dish.x, dish.y), background: Icons.color(dish.icon) },
      }, Icons.draw(dish.icon)))));
  }

  function enableDrag(tile, inside, index) {
    let start = null;
    let drop = null;
    let target = null;
    const reset = () => {
      drop?.remove();
      tile.classList.remove('dragging');
      tile.style.transform = '';
      start = null;
      drop = null;
      target = null;
    };
    tile.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      start = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
      tile.dataset.dragged = '';
      tile.setPointerCapture(event.pointerId);
    });
    tile.addEventListener('pointermove', (event) => {
      if (!start || event.pointerId !== start.pointer) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!drop && Math.hypot(dx, dy) < 8) return; // 手指稍微晃動，仍然算點選。
      const dish = draft.dishes[index];
      const area = inside.getBoundingClientRect();
      target = {
        ...dish,
        x: Math.round(dish.x + dx / (area.width / C.COLS)),
        y: Math.round(dish.y + dy / (area.height / C.ROWS)),
      };
      if (!drop) {
        drop = inside.appendChild(h('div', { class: 'drop' }));
        tile.classList.add('dragging');
        tile.dataset.dragged = 'yes';
      }
      tile.style.transform = `translate(${dx}px, ${dy}px)`;
      Object.assign(drop.style, place(target.size, target.x, target.y));
      drop.classList.toggle('bad', !C.canPlace(draft.dishes.filter((_, i) => i !== index), target));
    });
    tile.addEventListener('pointerup', (event) => {
      if (!start || event.pointerId !== start.pointer) return;
      const goal = target;
      reset();
      if (!goal || busy) return;
      if (C.canPlace(draft.dishes.filter((_, i) => i !== index), goal)) {
        Object.assign(draft.dishes[index], { x: goal.x, y: goal.y });
        render();
      } else toast('這裡放不下：會和其他菜重疊，或超出便當盒。已經放回原位。');
    });
    tile.addEventListener('pointercancel', reset);
    // 不讓瀏覽器把拖曳當成滑動；否則放開後馬上按其他按鈕，可能會沒有反應。
    tile.addEventListener('touchmove', (event) => {
      if (drop && event.cancelable) event.preventDefault();
    }, { passive: false });
  }

  const NUTRITION_LABELS = { none: ['未計算', 'warn'], stale: ['需要重算', 'warn'], manual: ['手動填寫', 'ok'], gpt: ['ChatGPT 估算', 'ok'] };
  function nutritionTag(result) {
    const [label, kind] = NUTRITION_LABELS[result.status];
    return h('span', { class: `tag ${kind}` }, result.shared && result.values ? `${label}（按份數分配）` : label);
  }

  const nutritionRows = (values) => C.NUTRIENTS.map((one, i) => h('tr', {},
    h('th', { scope: 'row' }, one.label), h('td', {}, `${C.formatTenths(values[i])} ${one.unit}`)));

  function drawBox() {
    const result = preview(draft);
    const inside = h('div', { class: 'inside', id: 'box' }, !draft.dishes.length && h('p', { class: 'hint' }, '便當盒還是空的。\n按下方的「＋ 加一道菜」開始。'));
    draft.dishes.forEach((dish, index) => {
      const cost = result.costs[index];
      const [status, kind] = NUTRITION_LABELS[C.dishNutrition(state, dish).status];
      const tile = h('button', {
        type: 'button',
        class: dishClass(dish.size),
        'data-dish': dish.name,
        'aria-label': `編輯${dish.name}，${C.SIZES[dish.size].label}${cost == null ? '' : `，${money(cost)}`}，營養${status}`,
        style: { ...place(dish.size, dish.x, dish.y), background: Icons.color(dish.icon) },
        onclick: () => {
          if (tile.dataset.dragged !== 'yes') editDish(index);
          tile.dataset.dragged = '';
        },
      }, Icons.draw(dish.icon), h('div', { class: 'words' }, h('span', {}, dish.name),
        h('div', { class: 'line' }, cost != null && h('span', { class: 'price num' }, money(cost)), h('span', { class: `state ${kind}` }, status))));
      enableDrag(tile, inside, index);
      inside.append(tile);
    });

    const nutrition = C.bentoNutrition(state, draft);
    const saved = draft.id != null;
    const bar = h('div', { class: 'savebar' });
    const drawBar = () => {
      const dirty = isDirty();
      bar.classList.toggle('active', dirty); // 有修改時，按鈕才固定在下方。
      bar.replaceChildren(
        ...(dirty ? [button('放棄修改', async () => {
          if (!await canLeaveDraft()) return;
          const original = state.bentos.find((one) => one.id === draft.id);
          if (original) setDraft(original);
          else newDraft();
          render();
        }, '', { id: 'discard' })] : []),
        button(dirty || !saved ? '儲存便當' : '已儲存', saveDraft, 'main grow', { id: 'save-bento', disabled: !dirty }),
      );
      drawTabs();
    };
    const change = (key) => (event) => {
      draft[key] = event.target.value;
      drawBar();
    };
    drawBar();

    return h('div', { class: 'stack' },
      h('div', { class: 'row between' },
        h('h1', {}, saved ? '便當' : '新便當'),
        saved && h('div', { class: 'row' },
          button('＋ 新便當', async () => {
            if (!await canLeaveDraft()) return;
            newDraft();
            render();
          }, '', { id: 'new-bento' }))),
      h('div', { class: 'row' },
        h('input', {
          type: 'date', id: 'bento-date', 'aria-label': '吃的日期', value: draft.date, onchange: (event) => {
            draft.date = event.target.value;
            render(); // 日期會影響可以使用的庫存，所以要重新試算。
          },
        }),
        h('select', { id: 'bento-meal', 'aria-label': '餐別', value: draft.meal, onchange: change('meal') },
          C.MEALS.map((meal) => h('option', { value: meal }, meal)))),
      h('div', { class: 'bento' }, inside),
      draft.dishes.length > 0 && h('p', { class: 'soft' }, '點一下可以編輯，按住可以拖曳。'),
      button('＋ 加一道菜', () => editDish(-1), '', { id: 'add-dish' }),
      result.error && h('p', { class: 'error', id: 'box-error' }, result.error instanceof C.RuleError ? result.error.message : '無法試算成本。'),
      h('section', { class: 'card stack tight', id: 'box-summary' },
        h('div', { class: 'row between' }, h('h2', {}, '便當花費'), h('b', { class: 'num', id: 'box-cost' }, result.total === null ? '—' : money(result.total))),
        isDirty() && h('p', { class: 'soft' }, '這是試算金額，儲存後才會扣庫存。'),
        h('div', { class: 'row between' }, h('h2', {}, '營養'), !nutrition.complete && h('span', { class: 'tag warn', id: 'box-incomplete' }, '尚未算完')),
        nutrition.complete && h('table', { id: 'box-nutrition' }, h('tbody', {}, nutritionRows(nutrition.values))),
        h('p', { class: 'soft' }, '營養是估算值，不能當成醫療依據。')),
      field('便當 memo', h('textarea', { id: 'bento-memo', maxlength: 500, value: draft.memo, oninput: change('memo') })),
      saved && h('div', { class: 'row' },
        button('複製便當', copyDraft, 'grow', { id: 'copy-bento' }),
        button('刪除便當', deleteDraft, 'danger grow', { id: 'delete-bento' })),
      bar);
  }

  // ---------- 編輯材料、調味料和營養（菜色和做好的菜共用） ----------

  // saved 傳回這份紀錄已經儲存的材料。減少用量後，退出來的材料也可以選用。
  function mixEditor(record, { onchange, date, saved, locked = false }) {
    const form = {
      items: record.items.map((item) => ({ ...item, text: tenthsText(item.qty) })),
      seasonings: copy(record.seasonings),
      method: record.method,
    };
    const itemsBox = h('div', { class: 'stack' });
    const seasoningBox = h('div', { class: 'stack tight' });

    function drawItems() {
      const free = C.freeByBatch(state);
      const inStock = (id) => C.stockOf(state, id);
      const own = saved();
      const ownText = (material, qty) => (qty > 0 ? `，原本用了 ${amount(material, qty)}` : '');
      const ownQty = (id) => sumOf(own.filter((one) => one.materialId === id), 'qty');
      const ownBatch = (id) => sumOf(own.flatMap((one) => one.allocs).filter((alloc) => alloc.batchId === id), 'qty');
      itemsBox.replaceChildren(...form.items.map((item, index) => {
        const material = materialOf(item.materialId);
        const batches = state.batches.filter((batch) => batch.materialId === item.materialId
          && (free.get(batch.id) > 0 || batch.id === item.batchId || ownBatch(batch.id) > 0)).sort(C.byPurchase);
        const lostBatch = item.batchId !== null && !batches.some((batch) => batch.id === item.batchId);
        const options = state.materials.filter((one) => inStock(one.id) > 0 || ownQty(one.id) > 0 || one.id === item.materialId);
        return h('div', { class: 'part stack tight item' },
          h('div', { class: 'row' },
            h('select', {
              class: 'item-material', 'aria-label': '材料', value: item.materialId, disabled: locked, onchange: (event) => {
                item.materialId = Number(event.target.value);
                item.batchId = null;
                item.allocs = [];
                drawItems();
                onchange();
              },
            }, !material && h('option', { value: item.materialId }, '（已刪除的材料）'),
            options.map((one) => h('option', { value: one.id }, `${one.name}（庫存 ${amount(one, inStock(one.id))}${ownText(one, ownQty(one.id))}）`))),
            !locked && button('✕', () => {
              form.items.splice(index, 1);
              drawItems();
              onchange();
            }, 'plain icon-button', { 'aria-label': `移除${material?.name ?? '已刪除的材料'}` })),
          h('div', { class: 'two' },
            field(material ? `用量（${material.unit}）` : '用量', numberInput({
              class: 'item-qty', value: item.text, disabled: locked, oninput: (event) => {
                item.text = event.target.value;
                onchange();
              },
            })),
            field('用哪一批', h('select', {
              class: 'item-batch', value: item.batchId ?? '', disabled: locked, onchange: (event) => {
                item.batchId = event.target.value ? Number(event.target.value) : null;
                onchange();
              },
            }, h('option', { value: '' }, '先買的先扣'), lostBatch && h('option', { value: item.batchId }, '（已刪除的批次）'),
            batches.map((batch) => h('option', { value: batch.id },
              `${batch.date}・剩 ${amount(material, free.get(batch.id))}${ownText(material, ownBatch(batch.id))}`))))));
      }));
      if (!form.items.length) itemsBox.append(h('p', { class: 'soft' }, '還沒選材料。'));
    }

    function addItem(materialId) {
      const id = materialId ?? state.materials.find((one) => C.stockOf(state, one.id) > 0)?.id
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

    function drawSeasonings() {
      seasoningBox.replaceChildren(...form.seasonings.map((one, index) => h('div', { class: 'row' },
        textInput({ 'aria-label': '調味料名稱', placeholder: '例如：油', maxlength: 20, value: one.name, oninput: (event) => { one.name = event.target.value; onchange(); } }),
        textInput({ 'aria-label': '調味料用量', placeholder: '例如：1 小匙', maxlength: 20, value: one.amount, oninput: (event) => { one.amount = event.target.value; onchange(); } }),
        button('✕', () => {
          form.seasonings.splice(index, 1);
          drawSeasonings();
          onchange();
        }, 'plain icon-button', { 'aria-label': '移除這個調味料' }))));
    }

    drawItems();
    drawSeasonings();
    const method = h('div', { class: 'stack tight' },
      field('料理方式', textInput({ class: 'method', list: 'methods', maxlength: 30, placeholder: '例如：炒', value: form.method, oninput: (event) => { form.method = event.target.value; onchange(); } })),
      h('datalist', { id: 'methods' }, METHODS.map((one) => h('option', { value: one }))));
    const materials = h('section', { class: 'stack tight' },
      h('h3', {}, '材料'),
      h('p', { class: 'soft' }, '填下鍋前的用量，從庫存扣除。'),
      locked && h('p', { class: 'soft' }, '已經用過這道菜，所以不能改材料和份數。請先把用掉的份數退回。'),
      itemsBox,
      !locked && h('div', { class: 'row wrap' },
        button('＋ 從庫存選', () => addItem(), 'grow add-item'),
        button('＋ 補登購買', () => purchaseSheet({ date: date() < today() ? date() : today(), onsaved: afterPurchase }), 'grow add-purchase')));
    const seasonings = h('section', { class: 'stack tight' },
      h('h3', {}, '油、鹽和調味料'),
      h('p', { class: 'soft' }, '只用來算營養，不扣庫存，也不算進便當花費。'),
      seasoningBox,
      button('＋ 加調味料', () => {
        form.seasonings.push({ name: '', amount: '' });
        drawSeasonings();
      }));
    return {
      materials,
      method,
      seasonings,
      refresh: drawItems,
      // 用量沒填好時會說明原因。
      read: () => ({
        method: form.method,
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

  // readRecord 傳回目前的內容；內容還沒填好時會丟出錯誤。
  function nutritionEditor(record, readRecord, resultOf) {
    let current = record.nutrition ? copy(record.nutrition) : null;
    let texts = C.NUTRIENTS.map((_, i) => tenthsText(current?.values[i]));
    let touched = false;
    let confirmed = false;
    // 每一項分別記住是依什麼內容填寫的。只改一項時，其他舊數值才不會跟著變成有效。
    let bases = texts.map(() => current?.basis ?? null);
    const info = h('div', { class: 'stack tight' });
    const inputs = C.NUTRIENTS.map((one, i) => numberInput({
      'data-nutrient': one.key, value: texts[i], oninput: (event) => {
        texts[i] = event.target.value;
        touched = true;
        // 之後再改材料，就會標示需要重算。
        try { bases[i] = C.nutritionBasis(state, readRecord()); } catch { bases[i] = null; }
        update();
      },
    }));
    const filled = () => texts.some((text) => text.trim());

    function read(value) {
      if (!touched) return current;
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

    function update() {
      let result;
      try {
        const value = readRecord();
        result = resultOf({ ...value, nutrition: read(value) });
      } catch {
        info.replaceChildren(h('p', { class: 'soft' }, '材料、份數和五項營養都填好後，會顯示狀態。'));
        return;
      }
      info.replaceChildren(h('div', { class: 'row' }, nutritionTag(result)),
        ...(result.shared && result.values ? [h('table', {}, h('tbody', {}, nutritionRows(result.values)))] : []),
        ...(result.status === 'stale' && !result.shared ? [
          h('p', { class: 'soft' }, '材料、用量或料理方式已經改變。請重新填寫五項；如果其他數值仍然正確，請按下面的按鈕。'),
          button('數值仍然正確', () => {
            const value = readRecord();
            const now = C.nutritionBasis(state, value);
            bases = bases.map(() => now);
            if (!touched) current = { ...current, source: 'manual', basis: now };
            confirmed = true;
            update();
          }, '', { class: 'still-right' })] : []),
        ...(result.status === 'stale' && result.shared ? [h('p', { class: 'soft' }, '請到「庫存 → 做好的菜」更新整批營養。')] : []));
    }
    const note = h('p', { class: 'soft' });
    return {
      element: h('section', { class: 'stack tight' },
        h('h3', {}, '營養（可以不填）'), note, info,
        h('div', { class: 'two' }, C.NUTRIENTS.map((one, i) => field(`${one.label}（${one.unit}）`, inputs[i])))),
      setNote: (text) => { note.textContent = text; },
      // 換成另一種來源時，舊的營養不再適用。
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
      isChanged: () => touched || confirmed,
    };
  }

  // ---------- 編輯一道菜 ----------

  function editDish(index) {
    const isNew = index < 0;
    const original = isNew ? {
      name: '', icon: 'greens', size: 'quarter', x: 0, y: 0, method: '', memo: '', source: 'items', items: [],
      cookId: null, portions: null, seasonings: [], nutrition: null,
    } : copy(draft.dishes[index]);
    const form = { ...copy(original), portionsText: tenthsText(original.portions) || '1' };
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
        size: form.size,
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
      };
      if (form.source === 'items') return { ...base, ...mix.read() };
      if (form.cookId == null) throw new C.RuleError('請選擇做好的菜。');
      return { ...base, cookId: form.cookId, portions: C.parseTenths(form.portionsText, '份數') };
    }

    function positioned(dish) {
      const size = C.SIZES[dish.size];
      const near = { ...dish, x: Math.min(dish.x, C.COLS - size.w), y: Math.min(dish.y, C.ROWS - size.h) };
      if (!isNew && C.canPlace(others, near)) return near;
      const spot = C.findSpot(others, dish.size);
      if (!spot) throw new C.RuleError(`便當盒放不下 ${size.label} 的菜。可以改小一點，或先移動、縮小其他菜。`);
      return { ...dish, ...spot };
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
        if (result.error) problem = result.error.message;
        else text = money(result.costs[at]);
      } catch (error) {
        if (!(error instanceof C.RuleError)) throw error;
      }
      costLine.replaceChildren(h('span', { class: problem ? 'error' : 'soft' }, problem || '這道菜的成本（試算）'), h('b', { class: 'num', id: 'dish-cost' }, text));
      nutrition?.update();
    }

    const snapshot = () => JSON.stringify([form, mix.raw()]);
    let before = '';
    openSheet(isNew ? '加一道菜' : '編輯菜色', (sheet) => {
      const savedDishes = () => state.bentos.find((one) => one.id === draft.id)?.dishes ?? [];
      mix = mixEditor(original, { onchange: update, date: () => draft.date, saved: () => savedDishes().flatMap((dish) => dish.items) });
      nutrition = nutritionEditor(original, content, (dish) => C.dishNutrition(state, dish));
      const free = C.freeByCook(state);
      const ownPortions = (id) => sumOf(savedDishes().filter((dish) => dish.cookId === id), 'portions');
      const cooks = state.cooks.filter((cook) => free.get(cook.id) > 0 || ownPortions(cook.id) > 0 || cook.id === original.cookId);
      const nameInput = textInput({ id: 'dish-name', maxlength: 20, placeholder: '例如：炒高麗菜', value: form.name, oninput: (event) => { form.name = event.target.value; } });
      const iconBox = h('div');
      const drawIcons = () => iconBox.replaceChildren(choices('圖案', Icons.keys.map((key) => [key, Icons.label(key)]), form.icon,
        (key) => { form.icon = key; }, { kind: 'icons', draw: Icons.draw }));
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
        nutrition.setNote(form.source === 'cooked' ? '預設按份數分配。填在下面的數值會取代分配結果。' : '填這一格的數值。五項都要填，或全部留空。');
      };
      sheet.body.append(
        field('菜名', nameInput),
        choices('大小（只影響畫面，不影響克數和成本）', Object.entries(C.SIZES).map(([key, size]) => [key, size.label]), form.size,
          (key) => { form.size = key; update(); }, { kind: 'sizes' }),
        iconBox,
        choices('內容', [['items', '選材料'], ['cooked', '做好的菜']], form.source, (key) => {
          if (key === form.source) return;
          form.source = key;
          nutrition.clear();
          drawSource();
          update();
        }, { kind: 'even' }),
        itemPart,
        cookPart,
        field('這道菜的 memo', h('textarea', { id: 'dish-memo', maxlength: 500, value: form.memo, oninput: (event) => { form.memo = event.target.value; } })),
        nutrition.element,
      );
      drawSource();
      update();
      before = snapshot();
      sheet.footer.append(costLine, h('div', { class: 'buttons' },
        !isNew && button('移除', () => {
          draft.dishes.splice(index, 1);
          sheet.close();
          render();
        }, 'danger', { id: 'remove-dish' }),
        button('完成', () => {
          try {
            const value = content();
            const dish = positioned({ ...value, nutrition: nutrition.read(value) });
            if (isNew) draft.dishes.push(dish);
            else draft.dishes[index] = dish;
            sheet.close();
            render();
          } catch (error) {
            sheet.fail(error);
          }
        }, 'main', { id: 'dish-done' })));
    }, { isChanged: () => snapshot() !== before || nutrition.isChanged() });
  }

  // ---------- 總覽 ----------

  const MEAL_ORDER = Object.fromEntries(C.MEALS.map((meal, i) => [meal, i]));
  const byDate = (a, b) => a.date.localeCompare(b.date) || MEAL_ORDER[a.meal] - MEAL_ORDER[b.meal] || a.id - b.id;

  function bentoCard(bento, costs) {
    const nutrition = C.bentoNutrition(state, bento);
    return h('button', { type: 'button', class: 'card row bento-card', onclick: () => openBento(bento) },
      thumb(bento),
      h('div', { class: 'stack tight grow' },
        h('b', {}, `${bento.date} ${bento.meal}`),
        h('span', { class: 'soft' }, bento.dishes.map((dish) => dish.name).join('、')),
        h('span', { class: 'row wrap' },
          h('span', { class: 'num' }, money(costs.bento.get(bento.id))),
          nutrition.complete ? h('span', { class: 'num' }, `${C.formatTenths(nutrition.values[0])} 大卡`) : h('span', { class: 'tag warn' }, '尚未算完'))));
  }

  const monthBar = (month, onpick) => h('div', { class: 'row between' },
    button('‹', () => onpick(shiftMonth(month, -1)), 'icon-button', { 'aria-label': '上個月' }),
    h('b', { class: 'num' }, monthLabel(month)),
    button('›', () => onpick(shiftMonth(month, 1)), 'icon-button', { 'aria-label': '下個月' }));

  function drawCalendar(costs) {
    view.month ||= today().slice(0, 7);
    view.day ||= today();
    const [y, m] = view.month.split('-').map(Number);
    const byDay = new Map();
    for (const bento of [...state.bentos].sort(byDate)) byDay.set(bento.date, [...(byDay.get(bento.date) ?? []), bento]);
    const cells = ['日', '一', '二', '三', '四', '五', '六'].map((day) => h('span', { class: 'week' }, day));
    for (let i = 0; i < new Date(y, m - 1, 1).getDay(); i += 1) cells.push(h('span'));
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d += 1) {
      const date = `${view.month}-${pad(d)}`;
      const list = byDay.get(date) ?? [];
      cells.push(h('button', {
        type: 'button', 'data-date': date, 'aria-pressed': String(date === view.day), 'aria-label': `${m} 月 ${d} 日，${list.length} 個便當`,
        onclick: () => {
          view.day = date;
          render();
        },
      }, h('span', { class: date === today() ? 'today' : '' }, String(d)), list.length > 0 && thumb(list[0], true), list.length > 1 && h('small', {}, `共 ${list.length} 個`)));
    }
    const chosen = byDay.get(view.day) ?? [];
    return [
      monthBar(view.month, (month) => {
        view.month = month;
        view.day = month === today().slice(0, 7) ? today() : `${month}-01`;
        render();
      }),
      h('div', { class: 'calendar' }, cells),
      h('h2', {}, view.day),
      chosen.length ? chosen.map((bento) => bentoCard(bento, costs)) : empty('這一天還沒有便當。'),
      button('＋ 新增這一天的便當', async () => {
        if (!await canLeaveDraft()) return;
        newDraft(view.day);
        show('box');
      }),
    ];
  }

  function drawList() {
    const { costs } = C.summarize(state);
    const all = [...state.bentos].sort((a, b) => byDate(b, a));
    return h('div', { class: 'stack' },
      h('h1', {}, '便當總覽'),
      choices('顯示方式', [['calendar', '月曆'], ['cards', '卡片']], view.list, (key) => {
        view.list = key;
        render();
      }, { kind: 'even', hideLabel: true }),
      view.list === 'calendar' ? drawCalendar(costs) : [
        all.length ? all.slice(0, view.cards).map((bento) => bentoCard(bento, costs)) : empty('還沒有便當。到「便當」做第一個吧！'),
        all.length > view.cards && button(`看更多（還有 ${all.length - view.cards} 個）`, () => {
          view.cards += CARD_PAGE;
          render();
        }),
      ]);
  }

  // ---------- 庫存 ----------

  // 登記購買。也可以用來補登，存好後會把材料編號交給 onsaved。
  function purchaseSheet({ materialId = null, date = today(), onsaved } = {}) {
    const from = state;
    const form = { stocked: 'yes', materialId: materialId ?? '', name: '', unit: 'g', grams: '', edible: '100', qty: '', price: '', date };
    const start = JSON.stringify(form);
    openSheet('登記購買', (sheet) => {
      const set = (key, after) => (event) => {
        form[key] = event.target.value;
        after?.();
      };
      const parts = h('div', { class: 'stack' });
      const draw = () => {
        const chosen = materialOf(Number(form.materialId));
        const unit = chosen ? chosen.unit : form.unit.trim();
        parts.replaceChildren(...[
          form.stocked === 'yes' && field('材料', h('select', { id: 'buy-material', value: form.materialId, onchange: set('materialId', draw) },
            h('option', { value: '' }, '＋ 新的材料'), state.materials.map((one) => h('option', { value: one.id }, one.name)))),
          !(form.stocked === 'yes' && chosen) && field('名稱', textInput({ id: 'buy-name', maxlength: 20, placeholder: form.stocked === 'yes' ? '例如：高麗菜' : '例如：醬油', value: form.name, oninput: set('name') })),
          form.stocked === 'yes' && !chosen && [
            h('div', { class: 'two' },
              field('單位（g、ml、顆…）', textInput({ id: 'buy-unit', maxlength: 4, value: form.unit, oninput: set('unit'), onchange: draw })),
              field('可以吃的比例（%）', priceInput({ id: 'buy-edible', value: form.edible, oninput: set('edible') }))),
            unit !== 'g' && field(`每 1${unit} 大約幾克（可以不填）`, numberInput({ id: 'buy-grams', value: form.grams, oninput: set('grams') })),
          ],
          h('div', { class: 'two' },
            form.stocked === 'yes' && field(`數量（${unit}）`, numberInput({ id: 'buy-qty', value: form.qty, oninput: set('qty') })),
            field('總價（元）', priceInput({ id: 'buy-price', value: form.price, oninput: set('price') }))),
          field('購買日', h('input', { type: 'date', id: 'buy-date', max: today(), value: form.date, onchange: set('date') })),
        ].flat().filter(Boolean));
      };
      draw();
      sheet.body.append(
        !onsaved && materialId == null && choices('要放進庫存嗎？', [['yes', '放進庫存'], ['no', '不放進庫存（調味料、耗材）']], form.stocked, (key) => {
          form.stocked = key;
          draw();
        }),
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
    }, { isChanged: () => JSON.stringify(form) !== start });
  }

  function readMaterialForm(form) {
    if (!/^\d+$/.test(form.edible.trim())) throw new C.RuleError('可以吃的比例要填 1～100 的整數。');
    return {
      name: form.name,
      unit: form.unit.trim(),
      gramsPerUnit: form.unit.trim() !== 'g' && form.grams.trim() ? C.parseTenths(form.grams, '每單位的克數') : null,
      ediblePct: Number(form.edible),
    };
  }

  function editPurchaseSheet(batch) {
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
    }, { isChanged: () => JSON.stringify(form) !== start });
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

  // 把材料或做好的菜，記為其他料理或丟掉。
  function outSheet({ material, cook }) {
    const from = state;
    const form = { kind: 'other', qty: '', batchId: '', date: today(), note: '' };
    const start = JSON.stringify(form);
    const set = (key) => (event) => { form[key] = event.target.value; };
    const left = cook ? `${C.formatTenths(C.freeByCook(state).get(cook.id))} 份` : amount(material, C.stockOf(state, material.id));
    openSheet(`${(cook ?? material).name}：記錄其他用途`, (sheet) => {
      const free = C.freeByBatch(state);
      sheet.body.append(
        h('p', { class: 'soft' }, `目前剩 ${left}。這裡記錄的數量不算便當花費。`),
        choices('用途', [['other', '其他料理'], ['waste', '丟掉']], form.kind, (key) => { form.kind = key; }, { kind: 'even' }),
        field(cook ? '份數（可以填 0.5）' : `數量（${material.unit}）`, numberInput({ id: 'out-qty', value: '', oninput: set('qty') })),
        ...(cook ? [] : [field('用哪一批', h('select', { id: 'out-batch', value: '', onchange: set('batchId') },
          h('option', { value: '' }, '先買的先扣'),
          state.batches.filter((b) => b.materialId === material.id && free.get(b.id) > 0).sort(C.byPurchase)
            .map((b) => h('option', { value: b.id }, `${b.date}・剩 ${amount(material, free.get(b.id))}`))))]),
        field('日期', h('input', { type: 'date', id: 'out-date', max: today(), value: form.date, onchange: set('date') })),
        field('memo（可以不填）', textInput({ maxlength: 100, value: '', oninput: set('note') })));
      sheet.footer.append(h('div', { class: 'buttons' }, button('儲存紀錄', async () => {
        try {
          const qty = C.parseTenths(form.qty, cook ? '份數' : '數量');
          await commit('addOut', {
            kind: form.kind, date: form.date, note: form.note,
            ...(cook ? { cookId: cook.id, portions: qty } : { materialId: material.id, qty, batchId: Number(form.batchId) || null }),
          }, { sheet, from, done: `已記為「${C.OUT_TYPES[form.kind]}」，庫存也更新了。` });
        } catch (error) {
          sheet.fail(error);
        }
      }, 'main', { id: 'out-save' })));
    }, { isChanged: () => JSON.stringify(form) !== start });
  }

  function stocktakeSheet(material) {
    const from = state;
    const seen = C.stockOf(state, material.id);
    let text = '';
    openSheet(`盤點：${material.name}`, (sheet) => {
      sheet.body.append(
        h('p', {}, `app 裡的庫存是 ${amount(material, seen)}。`),
        field(`實際數量（${material.unit}）`, numberInput({ id: 'count-qty', value: '', oninput: (event) => { text = event.target.value; } })),
        h('p', { class: 'soft' }, '比較少時，減少的金額會記為「盤點差額」；比較多時，會增加一批 0 元庫存。'));
      sheet.footer.append(h('div', { class: 'buttons' }, button('修正庫存', async () => {
        try {
          await commit('stocktake', { materialId: material.id, actual: C.parseTenths(text, '實際數量', { zero: true }), seen },
            { sheet, from, done: '庫存已修正。' });
        } catch (error) {
          sheet.fail(error);
        }
      }, 'main', { id: 'count-save' })));
    }, { isChanged: () => text !== '' });
  }

  function editMaterialSheet(material) {
    const from = state;
    const form = { name: material.name, unit: material.unit, grams: tenthsText(material.gramsPerUnit), edible: String(material.ediblePct) };
    const start = JSON.stringify(form);
    const set = (key) => (event) => { form[key] = event.target.value; };
    const hasBatch = state.batches.some((batch) => batch.materialId === material.id);
    openSheet('編輯材料', (sheet) => {
      sheet.body.append(
        field('名稱', textInput({ maxlength: 20, value: form.name, oninput: set('name') })),
        field(hasBatch ? '單位（已經有紀錄，不能修改）' : '單位', textInput({ maxlength: 4, value: form.unit, disabled: hasBatch, oninput: set('unit') })),
        ...(hasBatch && material.unit === 'g' ? [] : [field('每單位大約幾克（單位是 g 時不用填）', numberInput({ id: 'material-grams', value: form.grams, oninput: set('grams') }))]),
        field('可以吃的比例（%）', priceInput({ id: 'material-edible', value: form.edible, oninput: set('edible') })),
        h('p', { class: 'soft' }, '修改後，用到這個材料的菜會標示「需要重算」營養；成本不變。'));
      sheet.footer.append(h('div', { class: 'buttons' },
        !hasBatch && button('刪除材料', async () => {
          if (await ask('刪除這個材料？', `要刪除「${material.name}」。`, [['yes', '確定刪除', 'danger'], ['', '不刪除', 'main']]) === 'yes') {
            await commit('deleteMaterial', { id: material.id, rev: material.rev }, { sheet, from, done: '材料已刪除。' });
          }
        }, 'danger'),
        button('儲存修改', async () => {
          try {
            await commit('editMaterial', { id: material.id, rev: material.rev, ...readMaterialForm(form) }, { sheet, from, done: '材料已修改。' });
          } catch (error) {
            sheet.fail(error);
          }
        }, 'main')));
    }, { isChanged: () => JSON.stringify(form) !== start });
  }

  function materialSheet(material) {
    const { costs } = C.summarize(state);
    const free = C.freeByBatch(state);
    const batches = state.batches.filter((batch) => batch.materialId === material.id).sort(C.byPurchase);
    openSheet(material.name, (sheet) => {
      // 先關閉這個畫面，再打開下一個，畫面才會是最新內容。
      const next = (action) => () => {
        sheet.close();
        if (materialOf(material.id)) action();
        else toast('這個材料已經不在了。');
      };
      sheet.body.append(
        h('div', { class: 'row between' }, h('b', { class: 'num' }, `庫存 ${amount(material, C.stockOf(state, material.id))}`),
          h('span', { class: 'soft' }, `可以吃的比例 ${material.ediblePct}%${material.gramsPerUnit ? `・每 1${material.unit} 約 ${C.formatTenths(material.gramsPerUnit)}g` : ''}`)),
        h('div', { class: 'buttons' },
          button('再買一批', next(() => purchaseSheet({ materialId: material.id }))),
          button('其他料理／丟掉', next(() => outSheet({ material })), '', { id: 'material-out' }),
          button('盤點', next(() => stocktakeSheet(material)), '', { id: 'material-count' }),
          button('編輯材料', next(() => editMaterialSheet(material)), '', { id: 'material-edit' })),
        h('h3', {}, '購買批次'),
        h('p', { class: 'soft' }, '點一下可以修改或刪除。'),
        batches.length ? h('div', { class: 'stack tight' }, batches.map((batch) => h('button', {
          type: 'button', class: 'card line batch', 'data-batch': batch.id, onclick: next(() => editPurchaseSheet(batch)),
        },
        h('div', { class: 'row between' }, h('b', {}, batch.kind === 'gain' ? `${batch.date} 盤點增加` : `${batch.date} 購買`),
          h('span', { class: 'num' }, `${amount(material, batch.qty)}・${batch.price} 元`)),
        h('span', { class: 'soft' }, `剩 ${amount(material, free.get(batch.id))}，價值 ${money(costs.batchLeft.get(batch.id))}`)))) : empty('還沒有購買紀錄。'));
      sheet.footer.append(h('div', { class: 'buttons' }, button('關閉', () => sheet.close())));
    });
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
      nutrition = nutritionEditor(original, content, (value) => C.ownNutrition(state, value));
      nutrition.setNote('填整批的數值，裝便當時會按份數分配。五項都要填，或全部留空。');
      const set = (key, after) => (event) => {
        form[key] = event.target.value;
        after?.();
      };
      if (!isNew) {
        const { costs } = C.summarize(state);
        sheet.body.append(
          h('p', {}, `剩 ${C.formatTenths(C.freeByCook(state).get(cook.id))} 份，價值 ${money(costs.cookLeft.get(cook.id))}`),
          button('其他料理／丟掉', async () => {
            if ((snapshot() !== before || nutrition.isChanged()) && await ask('放棄修改？', '要先離開這個畫面，剛才的修改不會保留。',
              [['leave', '放棄修改', 'danger'], ['', '繼續編輯', 'main']]) !== 'leave') return;
            sheet.close();
            outSheet({ cook });
          }, '', { id: 'cook-out' }));
      }
      sheet.body.append(
        field('菜名', textInput({ id: 'cook-name', maxlength: 20, placeholder: '例如：滷紅蘿蔔', value: form.name, oninput: set('name') })),
        h('div', { class: 'two' },
          field('烹煮日', h('input', { type: 'date', id: 'cook-date', max: today(), value: form.date, onchange: set('date', update) })),
          field('可以分成幾份', priceInput({ id: 'cook-portions', value: form.portions, disabled: used, oninput: set('portions', update) }))),
        choices('圖案', Icons.keys.map((key) => [key, Icons.label(key)]), form.icon, (key) => { form.icon = key; }, { kind: 'icons', draw: Icons.draw }),
        mix.materials, mix.method, mix.seasonings,
        field('memo', h('textarea', { id: 'cook-memo', maxlength: 500, value: form.memo, oninput: set('memo') })),
        nutrition.element);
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
      ...out.cooked.map((one) => `${state.cooks.find((cook) => cook.id === one.cookId).name} ${C.formatTenths(one.portions)} 份`),
    ].join('、');
  }

  function drawStock() {
    const { costs } = C.summarize(state);
    const free = C.freeByBatch(state);
    const freeCook = C.freeByCook(state);
    const newest = (a, b) => b.date.localeCompare(a.date) || b.id - a.id;

    const materialCard = (material) => {
      const value = state.batches.filter((batch) => batch.materialId === material.id)
        .reduce((all, batch) => ({ qty: all.qty + free.get(batch.id), cost: all.cost + costs.batchLeft.get(batch.id) }), { qty: 0, cost: 0n });
      return { qty: value.qty, card: h('button', { type: 'button', class: 'card row between material', 'data-name': material.name, onclick: () => materialSheet(material) },
        h('b', {}, material.name),
        h('span', { class: 'num' }, `${amount(material, value.qty)}・${money(value.cost)}`)) };
    };
    const cookCard = (cook) => h('button', { type: 'button', class: 'card row cook', 'data-name': cook.name, onclick: () => cookSheet(cook) },
      h('span', { style: { width: '44px', flex: 'none' } }, Icons.draw(cook.icon)),
      h('div', { class: 'grow' }, h('b', {}, cook.name), h('p', { class: 'soft' }, `${cook.date} 煮`)),
      h('span', { class: 'num' }, `剩 ${C.formatTenths(freeCook.get(cook.id))}/${C.formatTenths(cook.portions)} 份・${money(costs.cookLeft.get(cook.id))}`));
    const used = (label, cards) => cards.length > 0 && h('details', {}, h('summary', {}, `${label}（${cards.length}）`), h('div', { class: 'stack' }, cards));

    const sections = {
      materials: () => {
        const cards = state.materials.map(materialCard);
        return [
          button('＋ 登記購買', () => purchaseSheet(), 'main', { id: 'add-buy' }),
          cards.length ? cards.filter((one) => one.qty > 0).map((one) => one.card) : empty('還沒有材料。買菜後先在這裡登記。'),
          used('已經用完', cards.filter((one) => one.qty === 0).map((one) => one.card)),
        ];
      },
      cooks: () => {
        const list = [...state.cooks].sort(newest);
        return [
          button('＋ 煮好一批菜', () => cookSheet(null), 'main', { id: 'add-cook' }),
          h('p', { class: 'soft' }, '一次煮好、分裝成好幾份時才需要。平常做一個便當，直接在便當裡選材料就好。'),
          list.length ? list.filter((cook) => freeCook.get(cook.id) > 0).map(cookCard) : empty('還沒有做好的菜。'),
          used('已經用完', list.filter((cook) => freeCook.get(cook.id) === 0).map(cookCard)),
        ];
      },
      outs: () => [
        h('p', { class: 'soft' }, '這裡是其他料理、丟掉和盤點減少的紀錄。撤回後，數量會退回庫存。'),
        state.outs.length ? [...state.outs].sort(newest).map((out) => h('div', { class: 'card row between out' },
          h('div', { class: 'grow' },
            h('div', { class: 'row wrap' }, h('span', { class: 'tag' }, C.OUT_TYPES[out.type]), h('span', { class: 'soft' }, out.date), h('b', { class: 'num' }, money(costs.out.get(out.id)))),
            h('p', {}, outLabel(out)), out.note && h('p', { class: 'soft' }, out.note)),
          button('撤回', async () => {
            const from = state;
            if (await ask('撤回這筆紀錄？', `${outLabel(out)} 會退回去。`, [['yes', '確定撤回', 'main'], ['', '不撤回']]) === 'yes') {
              await commit('undoOut', { id: out.id, rev: out.rev }, { from, done: '已撤回，數量也退回去了。' });
            }
          }))) : empty('還沒有紀錄。'),
      ],
    };
    return h('div', { class: 'stack' },
      h('h1', {}, '庫存'),
      choices('庫存種類', [['materials', '材料'], ['cooks', '做好的菜'], ['outs', '其他用途']], view.stock, (key) => {
        view.stock = key;
        render();
      }, { kind: 'even', hideLabel: true }),
      sections[view.stock]());
  }

  // ---------- 記帳 ----------

  function drawMoney() {
    const month = view.moneyMonth;
    const total = C.summarize(state, month);
    const inMonth = (one) => !month || one.date.startsWith(`${month}-`);
    const isActual = view.money === 'actual';
    const entries = isActual ? [
      ...state.batches.filter((batch) => batch.kind === 'buy').map((batch) => {
        const material = materialOf(batch.materialId);
        return { id: batch.id, date: batch.date, name: material.name, note: amount(material, batch.qty), cost: `${batch.price} 元`, open: () => editPurchaseSheet(batch) };
      }),
      ...state.expenses.map((one) => ({ id: one.id, date: one.date, name: one.name, note: '不放進庫存', cost: `${one.price} 元`, open: () => expenseSheet(one) })),
    ] : state.bentos.map((bento) => ({
      id: bento.id, date: bento.date, name: `${bento.meal}便當`, note: bento.dishes.map((dish) => dish.name).join('、'),
      cost: money(total.costs.bento.get(bento.id)), open: () => openBento(bento),
    }));
    const list = entries.filter(inMonth).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const row = (label, value, kind = '') => h('tr', { class: kind }, h('th', { scope: 'row' }, label), h('td', {}, money(value)));

    return h('div', { class: 'stack' },
      h('h1', {}, '記帳'),
      choices('花費種類', [['actual', '實際花費'], ['bento', '便當花費']], view.money, (key) => {
        view.money = key;
        render();
      }, { kind: 'even', hideLabel: true }),
      choices('期間', [['', '全部期間'], ['month', '單月']], month ? 'month' : '', (key) => {
        view.moneyMonth = key ? today().slice(0, 7) : '';
        render();
      }, { kind: 'even', hideLabel: true }),
      month && monthBar(month, (next) => {
        view.moneyMonth = next;
        render();
      }),
      h('section', { class: 'card' },
        h('p', { class: 'soft' }, isActual ? '依購買日計算，包含調味料和耗材' : '依吃的日期計算，包含預排的便當'),
        h('p', { class: 'amount num', id: 'money-total' }, money(isActual ? total.actual : total.bento))),
      h('section', { class: 'card', id: 'money-check' },
        h('h2', {}, month ? '這個月的其他金額' : '金額核對'),
        month ? [
          h('table', {}, h('tbody', {}, row('其他料理', total.other), row('丟掉', total.waste), row('盤點差額', total.adjust))),
          h('p', { class: 'soft' }, '買菜和使用可能在不同月份，所以單月金額不一定能互相核對。請切換到「全部期間」核對。'),
        ] : h('table', {}, h('tbody', {},
          row('便當', total.bento), row('其他料理', total.other), row('丟掉', total.waste), row('盤點差額', total.adjust),
          row('庫存剩餘價值', total.stock), row('做好的菜剩餘價值', total.cooked), row('調味料和耗材', total.nonStock),
          row('合計＝實際花費', total.bento + total.other + total.waste + total.adjust + total.stock + total.cooked + total.nonStock, 'total')))),
      h('h2', {}, isActual ? '購買紀錄' : '便當紀錄'),
      list.length ? h('div', { class: 'stack tight' }, list.map((one) => h('button', { type: 'button', class: 'card line row between entry', onclick: one.open },
        h('div', { class: 'grow' }, h('b', {}, one.name), h('p', { class: 'soft' }, `${one.date}・${one.note}`)),
        h('span', { class: 'num' }, one.cost)))) : empty('這段期間沒有紀錄。'));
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

  async function exportBackup() {
    if (isDirty()) toast('還沒儲存的便當不會放進備份。');
    await write(async () => {
      const latest = await Store.load();
      const now = Date.now();
      download(C.makeBackup(latest, now), `boxed-lunch-backup-${fileTime()}.json`);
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
      if (file.size > 50 * 1024 * 1024) throw new C.RuleError('檔案太大，不是便當 app 的備份檔。');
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
      newDraft(); // 舊的便當已經不適用，要先換掉才能重畫畫面。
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
      h('section', { class: 'card stack' },
        h('h2', {}, '備份'),
        h('p', {}, exportedAt === null ? '還沒有匯出過備份。' : `上次備份：${new Date(exportedAt).toLocaleString('zh-TW')}${
          state.rev === exportedRev ? '，之後沒有變動。' : '，之後有新的變動。'}`),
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
      h('p', { class: 'error' }, `原因：${error?.message || '瀏覽器無法打開資料庫'}`),
      h('p', {}, '原本的資料沒有被清除或修改。請先不要清除 Chrome 的資料，也不要解除安裝。'),
      button('重新讀取', () => window.location.reload(), 'main'),
      isData && button('下載原始資料', () => download(JSON.stringify(error.raw), `boxed-lunch-raw-${fileTime()}.json`)),
      isData && h('p', { class: 'soft' }, '原始資料可以留著查原因，但不是備份檔，不能用來還原。還原備份前，建議先下載。'),
      isData && button('還原備份', pickBackup, 'danger')));
  }

  // ---------- 顯示畫面 ----------

  function drawTabs() {
    $('tabs').replaceChildren(...TABS.map(([key, mark, label]) => h('button', {
      type: 'button', 'data-tab': key, 'aria-current': key === tab ? 'page' : null, onclick: () => show(key),
    }, h('b', { 'aria-hidden': 'true' }, mark), label,
    key === 'box' && isDirty() && h('span', { class: 'dot', role: 'img', 'aria-label': '有還沒儲存的便當' }))));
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
  function refresh() {
    if (!state) return;
    syncDraft();
    if (stale) return; // 編輯畫面關閉後會再執行一次。
    const active = document.activeElement;
    const typing = active?.matches('input, textarea');
    if (typing && isDirty()) {
      drawNotices(); // 正在輸入時不重畫，避免打斷輸入；儲存時會再檢查。
      return;
    }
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
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reload();
  });
  Store.onChange(reload);

  (async () => {
    try {
      state = await Store.load();
    } catch (error) {
      drawProblem(error);
      return;
    }
    const todays = state.bentos.filter((bento) => bento.date === today()).sort(byDate);
    if (todays.length) setDraft(todays[0]);
    else newDraft();
    render();
    try {
      if (await navigator.storage.persisted()) storage = 'kept';
    } catch { /* 無法得知時，維持「還不知道」。 */ }
  })();
  setupOffline();
})();
