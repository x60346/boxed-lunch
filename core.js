'use strict';
// 便當紀錄的計算規則。這裡不碰畫面，也不碰資料庫，所以可以單獨測試。
//
// 數量、份數和營養都存成「十分之一」的整數，例如 200g 存成 2000。
// 成本不會存起來，每次都依照「哪一批用了多少」重新計算，單位是百萬分之一元（BigInt）。
(function expose(root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.BentoCore = core;
}(typeof self === 'undefined' ? this : self, () => {
  const APP = 'boxed-lunch';
  // 資料格式的版本。第 2 版把格子大小改成寬和高，並記錄每道菜的營養計算方式。
  const SCHEMA = 3; // 第 3 版：便當可以有一張照片（2026-12-11，B14～B17）
  // 金額用很小的整數計算，1 元是 10 的 18 次方。除不盡時捨去的部分非常小，
  // 四捨五入時再加上 TINY（一兆分之一元），剛好在邊界的總額才不會因此少進位。
  const YUAN = 10n ** 18n;
  const TINY = YUAN / 10n ** 12n;
  const COLS = 6;
  const ROWS = 4;
  const MEALS = ['早餐', '午餐', '晚餐', '點心'];
  // 第 1 版的固定大小，只用來轉換舊資料。
  const LEGACY_SIZES = {
    full: [6, 4], halfV: [3, 4], halfH: [6, 2], third: [2, 4], quarter: [3, 2], sixth: [2, 2], eighth: [3, 1],
  };
  // 營養的計算方式：一般的菜是手動或 AI；做好的菜是使用整批營養或手動。
  const MODES = { items: ['ai', 'manual'], cooked: ['batch', 'manual'], cook: ['ai', 'manual'] };
  const ICONS = ['rice', 'noodle', 'greens', 'mushroom', 'meat', 'chicken', 'fish', 'shrimp', 'egg', 'tofu',
    'fruit', 'carrot', 'tomato', 'pumpkin', 'beans', 'seaweed', 'fried', 'processed', 'other', 'sprouts', 'gourd', 'babycorn', 'broccoli', 'hotpot', 'nuts', 'dairy', 'dessert', 'oats'];
  // 材料的圖案（示意圖 K）。舊材料沒有選過，畫面上依名稱猜一張（materialIcon）。
  const MAT_ICONS = ['greens', 'roots', 'fruitveg', 'mushroom', 'meat', 'poultry', 'seafood', 'processed', 'egg', 'tofu', 'beans', 'nuts', 'dairy', 'rice', 'fruit', 'other'];
  // 由上往下找，先符合的算數：所以「地瓜葉」在「地瓜」前面、「玉米」在「米」前面、「魚丸」在「魚」前面。
  const MAT_WORDS = [
    ['greens', ['地瓜葉', '番薯葉']], ['fruitveg', ['玉米筍']], ['roots', ['牛蒡', '玉米']], ['fruit', ['西瓜', '哈密瓜', '木瓜', '香瓜']],
    ['nuts', ['堅果', '核桃', '杏仁', '腰果', '花生', '開心果', '夏威夷豆', '南瓜子', '葵花子', '松子']],
    ['dairy', ['奶', '乳', '優格', '起司', '起士']], ['egg', ['蛋']], ['tofu', ['豆腐', '豆干', '豆皮', '豆漿']],
    ['beans', ['毛豆', '黃豆', '黑豆', '紅豆', '綠豆', '鷹嘴豆', '花豆', '腰豆', '扁豆']],
    ['processed', ['香腸', '熱狗', '火腿', '培根', '丸', '甜不辣', '蟹肉棒', '餃', '雞塊']],
    ['seafood', ['魚', '蝦', '鮭', '鯖', '鮪', '花枝', '魷', '蛤', '蚵', '蟹', '干貝', '透抽', '小卷']],
    ['poultry', ['雞', '鴨', '鵝']], ['meat', ['肉', '豬', '牛', '羊', '排骨']], ['mushroom', ['菇', '蕈', '木耳']],
    ['rice', ['米', '麵', '飯', '冬粉', '粉絲', '吐司', '麵包', '燕麥']],
    ['roots', ['蘿蔔', '地瓜', '番薯', '馬鈴薯', '芋', '南瓜', '洋蔥', '蓮藕', '山藥', '薑', '蒜']],
    ['fruitveg', ['番茄', '茄', '椒', '瓜', '四季豆', '秋葵', '豌豆']],
    ['greens', ['菜', '葉', '萵苣', '蔥', '芹', '筍', '豆芽']],
    ['fruit', ['蕉', '蘋果', '橘', '柳', '莓', '葡萄', '芭樂', '奇異果', '酪梨', '檸檬', '梨', '桃', '芒果', '鳳梨', '果']],
  ];
  const materialIcon = (material) => material.icon ?? MAT_WORDS.find(([, words]) => words.some((word) => material.name.includes(word)))?.[0] ?? 'other';
  const NUTRIENTS = [
    { key: 'kcal', label: '熱量', unit: '大卡' },
    { key: 'protein', label: '蛋白質', unit: 'g' },
    { key: 'fat', label: '脂肪', unit: 'g' },
    { key: 'carb', label: '碳水化合物', unit: 'g' },
    { key: 'sodium', label: '鈉', unit: 'mg' },
  ];
  const OUT_TYPES = { other: '其他料理', waste: '丟掉', adjust: '盤點差額' };
  const MAX_TENTHS = 10000000;
  const MAX_PRICE = 1000000;
  const BACKUP_DAYS = 7;
  const MAX_COUNT = 1e12; // 備份檔的編號和修改次數上限。留下足夠空間，還原後才能繼續儲存。
  const MAX_TIME = 8.64e15; // JavaScript 能表示的最晚時間。

  class RuleError extends Error {
    constructor(message, code = 'RULE', extra = {}) {
      super(message);
      this.name = 'RuleError';
      this.code = code;
      Object.assign(this, extra);
    }
  }
  const fail = (message, code, extra) => { throw new RuleError(message, code, extra); };
  const clone = (value) => JSON.parse(JSON.stringify(value));

  // ---------- 照片（B14～B17、K11） ----------
  // 照片本身另外存（store.js 的 photos），便當只記照片的代號和大小，免得每次儲存都要複製全部照片。
  // 大小是照片文字（data:image/jpeg;base64,…）的字數，用來顯示「約 X MB」。
  const PHOTO_MAX = 4 * 1024 * 1024;
  const isPhotoId = (value) => typeof value === 'string' && /^p[0-9a-z-]{8,40}$/.test(value);
  const isPhotoData = (value) => typeof value === 'string' && value.length <= PHOTO_MAX
    && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
  function readPhoto(photo) {
    if (photo == null) return null;
    if (typeof photo !== 'object' || !isPhotoId(photo.id) || !Number.isInteger(photo.size) || photo.size < 1 || photo.size > PHOTO_MAX) fail('照片資料不正確。');
    return { id: photo.id, size: photo.size };
  }
  // 便當用到的照片代號。
  const photoIds = (state) => new Set(state.bentos.flatMap((bento) => (bento.photo ? [bento.photo.id] : [])));
  function photoTotal(state) {
    const list = state.bentos.filter((bento) => bento.photo);
    return { count: list.length, size: list.reduce((sum, bento) => sum + bento.photo.size, 0) };
  }
  const sum = (list, pick) => list.reduce((total, one) => total + pick(one), 0);

  // ---------- 輸入和顯示 ----------

  // 把輸入的文字換成十分之一的整數。最多一位小數。
  function parseTenths(text, label = '數量', { zero = false } = {}) {
    const raw = String(text ?? '').trim();
    if (!raw) fail(`請填寫${label}。`);
    if (!/^\d+(\.\d)?$/.test(raw)) fail(`${label}只能填數字，最多一位小數。`);
    const [whole, part = '0'] = raw.split('.');
    const value = Number(whole) * 10 + Number(part);
    if (value > MAX_TENTHS) fail(`${label}太大了。`);
    if (!zero && value === 0) fail(`${label}必須大於 0。`);
    return value;
  }

  function parsePrice(text) {
    const raw = String(text ?? '').trim();
    if (!raw) fail('請填寫價格；別人送的可以填 0。');
    if (!/^\d+$/.test(raw)) fail('價格只能填 0 以上的整數。');
    const value = Number(raw);
    if (value > MAX_PRICE) fail('價格太大了。');
    return value;
  }

  const formatTenths = (value) => {
    const rounded = Math.round(value);
    return rounded % 10 === 0 ? String(rounded / 10) : (rounded / 10).toFixed(1);
  };

  // 最多顯示一位小數，四捨五入。金額不會是負數。
  function formatMoney(value) {
    const tenths = (value + YUAN / 20n + TINY) / (YUAN / 10n);
    return tenths % 10n === 0n ? String(tenths / 10n) : `${tenths / 10n}.${tenths % 10n}`;
  }

  function isDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return y >= 2000 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }

  function cleanText(value, label, max, required = false) {
    const text = String(value ?? '').trim();
    if (required && !text) fail(`請填寫${label}。`);
    if ([...text].length > max) fail(`${label}最多 ${max} 個字。`);
    return text;
  }

  function checkDate(value, label, latest) {
    if (!isDate(value)) fail(`請選擇正確的${label}。`);
    if (latest && value > latest) fail(`${label}不能晚於今天。`);
    return value;
  }

  const isTenths = (value, zero = false) => Number.isSafeInteger(value) && value >= (zero ? 0 : 1) && value <= MAX_TENTHS;
  const isPrice = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_PRICE;
  const needTenths = (value, label, zero) => {
    if (!isTenths(value, zero)) fail(`${label}必須${zero ? '是 0 以上' : '大於 0'}，最多一位小數。`);
    return value;
  };
  const needPrice = (value) => {
    if (!isPrice(value)) fail('價格必須是 0 以上的整數。');
    return value;
  };

  // ---------- 便當盒排列 ----------

  // B2：任何長方形都可以，最小 2×2；高度只有 1 格時，寬度至少 3 格。
  const isSize = (w, h) => Number.isInteger(w) && Number.isInteger(h) && w >= 1 && h >= 1 && w <= COLS && h <= ROWS
    && (h >= 2 ? w >= 2 : w >= 3);

  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  function canPlace(others, dish) {
    const { x, y, w, h } = dish;
    if (!isSize(w, h) || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    if (x < 0 || y < 0 || x + w > COLS || y + h > ROWS) return false;
    return others.every((other) => !overlaps(dish, other));
  }

  // B8：點空格加菜。先試 2×2，再試 3×1，都要包含點選的小格；放不下就傳回 null。
  function addSpot(dishes, x, y) {
    const tries = [
      [2, 2, [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]]],
      [3, 1, [[x, y], [x - 1, y], [x - 2, y]]],
    ];
    for (const [w, h, corners] of tries) {
      for (const [cx, cy] of corners) {
        const spot = { x: cx, y: cy, w, h };
        if (canPlace(dishes, spot)) return spot;
      }
    }
    return null;
  }

  // B3 交換規則：把第 index 道菜拖到 (x, y)。碰到的菜當成一組，整組的左上角和拖曳的菜原本的左上角互換。
  // 傳回新的排列和被換走的菜；換完有菜超出盒子或重疊，就是空間不足，所有菜都不動。
  function dropDish(dishes, index, x, y) {
    const from = dishes[index];
    const dragged = { ...from, x, y };
    const moved = dishes.map((_, i) => i).filter((i) => i !== index && overlaps(dragged, dishes[i]));
    const left = Math.min(...moved.map((i) => dishes[i].x));
    const top = Math.min(...moved.map((i) => dishes[i].y));
    const next = dishes.map((dish, i) => {
      if (i === index) return dragged;
      if (moved.includes(i)) return { ...dish, x: dish.x - left + from.x, y: dish.y - top + from.y };
      return dish;
    });
    const ok = next.every((dish, i) => canPlace(next.filter((_, j) => j !== i), dish));
    return ok ? { ok, dishes: next, moved } : { ok: false, reason: 'NO_ROOM' };
  }

  // B10：拉第 index 道菜的一個角（tl、tr、bl、br）到小格 (x, y)，對角不動。
  // 一次動一格，碰到其他菜、邊界或最小限制就停住。先橫後直和先直後橫都試，選比較接近目標的。
  function stretchDish(dishes, index, corner, x, y) {
    const dish = dishes[index];
    const others = dishes.filter((_, i) => i !== index);
    const right = corner.endsWith('r');
    const bottom = corner.startsWith('b');
    const edges = { l: dish.x, r: dish.x + dish.w, t: dish.y, b: dish.y + dish.h };
    const goal = { l: right ? edges.l : x, r: right ? x + 1 : edges.r, t: bottom ? edges.t : y, b: bottom ? y + 1 : edges.b };
    const toRect = (e) => ({ x: e.l, y: e.t, w: e.r - e.l, h: e.b - e.t });
    const walk = (order) => {
      const now = { ...edges };
      for (const side of order) {
        while (now[side] !== goal[side]) {
          const step = { ...now, [side]: now[side] + Math.sign(goal[side] - now[side]) };
          if (!canPlace(others, toRect(step))) break;
          Object.assign(now, step);
        }
      }
      return now;
    };
    const across = right ? 'r' : 'l';
    const down = bottom ? 'b' : 't';
    const gap = (e) => Math.abs(e[across] - goal[across]) + Math.abs(e[down] - goal[down]);
    const first = walk([across, down]);
    const second = walk([down, across]);
    return toRect(gap(second) < gap(first) ? second : first);
  }

  function findSpot(others, w, h) {
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (canPlace(others, { x, y, w, h })) return { x, y };
      }
    }
    return null;
  }

  // ---------- 資料 ----------

  function emptyState(epoch) {
    return {
      app: APP,
      schema: SCHEMA,
      epoch: String(epoch),
      rev: 0,
      nextId: 1,
      meta: { firstDataAt: null, exportedAt: null, exportedRev: 0 },
      materials: [],
      batches: [],
      expenses: [],
      cooks: [],
      bentos: [],
      outs: [],
    };
  }

  const find = (list, id, label) => list.find((one) => one.id === id) ?? fail(`找不到${label}，可能已經在另一個畫面刪除。`, 'STALE');

  // 畫面上的資料不是最新時，不能直接存，以免蓋掉另一個畫面的修改。
  function findFresh(list, op, label) {
    const one = find(list, op.id, label);
    if (one.rev !== op.rev) fail(`${label}已經在另一個畫面修改，請重新打開再改一次。`, 'STALE');
    return one;
  }

  const itemsOf = (bento) => bento.dishes.flatMap((dish) => dish.items);

  // 列出所有扣庫存的紀錄。
  function batchUses(state) {
    const uses = [];
    const add = (kind, record, allocs, dishId) => allocs.forEach((alloc) => uses.push({
      kind, id: record.id, date: record.date, dishId, batchId: alloc.batchId, qty: alloc.qty, seq: alloc.seq,
    }));
    for (const bento of state.bentos) {
      for (const dish of bento.dishes) for (const item of dish.items) add('bento', bento, item.allocs, dish.id);
    }
    for (const cook of state.cooks) for (const item of cook.items) add('cook', cook, item.allocs);
    for (const out of state.outs) add('out', out, out.allocs);
    return uses;
  }

  // 列出所有用到「做好的菜」的紀錄。
  function cookUses(state) {
    const uses = [];
    for (const bento of state.bentos) {
      for (const dish of bento.dishes) {
        if (dish.source === 'cooked') {
          uses.push({ kind: 'bento', id: bento.id, date: bento.date, dishId: dish.id, cookId: dish.cookId, qty: dish.portions, seq: dish.cookSeq });
        }
      }
    }
    for (const out of state.outs) {
      for (const one of out.cooked) {
        uses.push({ kind: 'out', id: out.id, date: out.date, cookId: one.cookId, qty: one.portions, seq: one.seq });
      }
    }
    return uses;
  }

  function freeByBatch(state) {
    const free = new Map(state.batches.map((batch) => [batch.id, batch.qty]));
    for (const use of batchUses(state)) free.set(use.batchId, free.get(use.batchId) - use.qty);
    return free;
  }

  function freeByCook(state) {
    const free = new Map(state.cooks.map((cook) => [cook.id, cook.portions]));
    for (const use of cookUses(state)) free.set(use.cookId, free.get(use.cookId) - use.qty);
    return free;
  }

  function stockOf(state, materialId, date) {
    const free = freeByBatch(state);
    return sum(state.batches.filter((b) => b.materialId === materialId && (!date || b.date <= date)), (b) => free.get(b.id));
  }

  // ---------- 成本 ----------

  // 把總額依用量分給每一筆。用「累計到這一筆的金額」相減，
  // 所以每一筆加上剩餘的金額，一定剛好等於總額。
  function split(total, whole, uses, give) {
    let used = 0n;
    let paid = 0n;
    for (const use of [...uses].sort((a, b) => a.seq - b.seq)) {
      used += BigInt(use.qty);
      const upTo = (total * used) / BigInt(whole);
      give(use, upTo - paid);
      paid = upTo;
    }
    return total - paid;
  }

  function groupBy(list, key) {
    const groups = new Map();
    for (const one of list) {
      if (!groups.has(one[key])) groups.set(one[key], []);
      groups.get(one[key]).push(one);
    }
    return groups;
  }

  function computeCosts(state) {
    const costs = { dish: new Map(), bento: new Map(), cook: new Map(), out: new Map(), batchLeft: new Map(), cookLeft: new Map() };
    const add = (map, key, value) => map.set(key, (map.get(key) ?? 0n) + value);
    const give = (use, cost) => {
      add(costs[use.kind], use.id, cost);
      if (use.kind === 'bento') add(costs.dish, use.dishId, cost);
    };
    const usesByBatch = groupBy(batchUses(state), 'batchId');
    for (const batch of state.batches) {
      costs.batchLeft.set(batch.id, split(BigInt(batch.price) * YUAN, batch.qty, usesByBatch.get(batch.id) ?? [], give));
    }
    const usesByCook = groupBy(cookUses(state), 'cookId');
    for (const cook of state.cooks) {
      costs.cookLeft.set(cook.id, split(costs.cook.get(cook.id) ?? 0n, cook.portions, usesByCook.get(cook.id) ?? [], give));
    }
    return costs;
  }

  // month 是「YYYY-MM」；不填就是全部期間。
  function summarize(state, month = '') {
    const costs = computeCosts(state);
    const inMonth = (one) => !month || one.date.startsWith(`${month}-`);
    const total = (values) => [...values].reduce((all, value) => all + value, 0n);
    const priceOf = (list) => total(list.filter(inMonth).map((one) => BigInt(one.price) * YUAN));
    const outOf = (type) => total(state.outs.filter((out) => out.type === type && inMonth(out)).map((out) => costs.out.get(out.id) ?? 0n));
    const nonStock = priceOf(state.expenses);
    return {
      costs,
      actual: priceOf(state.batches) + nonStock,
      bento: total(state.bentos.filter(inMonth).map((bento) => costs.bento.get(bento.id) ?? 0n)),
      other: outOf('other'),
      waste: outOf('waste'),
      adjust: outOf('adjust'),
      nonStock,
      // 剩餘價值是「現在」的數字，不分月份。
      stock: total(costs.batchLeft.values()),
      cooked: total(costs.cookLeft.values()),
    };
  }

  // ---------- 扣庫存 ----------

  const byPurchase = (a, b) => (a.date === b.date ? a.id - b.id : a.date.localeCompare(b.date));
  const unitText = (material, tenths) => `${formatTenths(tenths)}${material.unit}`;

  // 比較舊的和新的材料，只扣增加的、只退減少的。會直接改 newItems 的 allocs。
  function allocate(state, oldItems, newItems, date, takeSeq) {
    const free = freeByBatch(state);
    const batches = new Map(state.batches.map((batch) => [batch.id, batch]));
    const leftovers = new Map(oldItems.map((item) => [item.id, item]));
    const give = (alloc, qty) => free.set(alloc.batchId, free.get(alloc.batchId) + qty);

    // 先退回，再扣除。這樣同一個便當裡，才能把材料從一道菜移到另一道。
    for (const item of newItems) {
      const old = leftovers.get(item.id);
      item.allocs = [];
      if (old && old.materialId === item.materialId && old.batchId === item.batchId) {
        leftovers.delete(item.id);
        item.allocs = clone(old.allocs).sort((a, b) => a.seq - b.seq);
        let extra = sum(item.allocs, (alloc) => alloc.qty) - item.qty;
        while (extra > 0) {
          const last = item.allocs[item.allocs.length - 1]; // 從最後扣的那批開始退。
          const back = Math.min(extra, last.qty);
          last.qty -= back;
          give(last, back);
          extra -= back;
          if (last.qty === 0) item.allocs.pop();
        }
      }
    }
    for (const old of leftovers.values()) old.allocs.forEach((alloc) => give(alloc, alloc.qty));

    const lines = new Set(); // 同樣的原因只說明一次。
    const blocked = new Map(); // 不能儲存的材料，以及原因。

    for (const item of newItems) {
      for (const alloc of item.allocs) {
        const batch = batches.get(alloc.batchId);
        if (batch.date > date) {
          lines.add(`「${find(state.materials, item.materialId, '材料').name}」用到 ${batch.date} 才買的一批，日期不能早於購買日。`);
          blocked.set(item, 'DATE');
        }
      }
    }

    // 指定批次的先扣，避免被「先買的先扣」用掉。
    const shortages = new Map();
    const ordered = [...newItems.filter((item) => item.batchId !== null), ...newItems.filter((item) => item.batchId === null)];
    for (const item of ordered) {
      let need = item.qty - sum(item.allocs, (alloc) => alloc.qty);
      const choices = state.batches
        .filter((batch) => batch.materialId === item.materialId && batch.date <= date
          && (item.batchId === null || batch.id === item.batchId))
        .sort(byPurchase);
      for (const batch of choices) {
        const take = Math.min(need, free.get(batch.id));
        if (take > 0) {
          const last = item.allocs[item.allocs.length - 1];
          if (last && last.batchId === batch.id) last.qty += take;
          else item.allocs.push({ batchId: batch.id, qty: take, seq: takeSeq() });
          free.set(batch.id, free.get(batch.id) - take);
          need -= take;
        }
      }
      if (need > 0) {
        const key = `${item.materialId}/${item.batchId ?? ''}`;
        const before = shortages.get(key) ?? { materialId: item.materialId, batchId: item.batchId, qty: 0 };
        before.qty += need;
        shortages.set(key, before);
        if (!blocked.has(item)) blocked.set(item, 'SHORT');
      }
    }
    if (shortages.size) {
      for (const { materialId, batchId, qty } of shortages.values()) {
        const material = find(state.materials, materialId, '材料');
        const later = sum(state.batches.filter((batch) => batch.materialId === materialId && batch.date > date
          && (batchId === null || batch.id === batchId)), (batch) => free.get(batch.id));
        lines.add(`「${material.name}」${batchId === null ? '庫存不夠' : '選的這一批不夠'}，還差 ${unitText(material, qty)}。${
          later > 0 ? `另外有 ${unitText(material, later)} 是 ${date} 之後才買的，不能用。` : ''}`);
      }
    }
    if (blocked.size) {
      const code = [...blocked.values()].includes('DATE') ? 'DATE' : 'SHORT';
      fail([...lines].join('\n'), code, { shortages: [...shortages.values()], blocked });
    }
  }

  // ---------- 營養 ----------

  // 會影響營養的內容。內容和填寫營養時不同，就表示需要重算。
  function nutritionBasis(state, record) {
    if (record.source === 'cooked') {
      const cook = state.cooks.find((one) => one.id === record.cookId);
      return JSON.stringify(['cooked', record.cookId, record.portions, cook ? nutritionBasis(state, cook) : '']);
    }
    const amounts = new Map();
    for (const item of record.items) amounts.set(item.materialId, (amounts.get(item.materialId) ?? 0) + item.qty);
    const materials = [...amounts].sort((a, b) => a[0] - b[0]).map(([id, qty]) => {
      const m = state.materials.find((one) => one.id === id);
      return m ? [id, qty, m.name, m.unit, m.gramsPerUnit, m.ediblePct] : [id, qty];
    });
    const seasonings = record.seasonings.map((one) => [one.name.trim(), one.amount.trim()]).filter((one) => one[0] || one[1]);
    return JSON.stringify(['items', materials, record.method.trim(), seasonings, record.source ? 0 : record.portions]);
  }

  function ownNutrition(state, record) {
    if (!record.nutrition) return { status: 'none', values: null };
    const fresh = record.nutrition.basis === nutritionBasis(state, record);
    return { status: fresh ? record.nutrition.source : 'stale', values: record.nutrition.values };
  }

  function dishNutrition(state, dish) {
    if (dish.source !== 'cooked' || dish.nutritionMode !== 'batch') return ownNutrition(state, dish);
    const cook = state.cooks.find((one) => one.id === dish.cookId);
    if (!cook) return { status: 'none', values: null };
    const { status, values } = ownNutrition(state, cook);
    return { status, shared: true, values: values && values.map((value) => (value * dish.portions) / cook.portions) };
  }

  function bentoNutrition(state, bento) {
    const each = bento.dishes.map((dish) => dishNutrition(state, dish));
    const complete = each.length > 0 && each.every((one) => one.status === 'manual' || one.status === 'gpt');
    return { complete, values: complete ? NUTRIENTS.map((_, i) => sum(each, (one) => one.values[i])) : null };
  }

// ---------- AI 計算（複製到 ChatGPT，再貼回結果） ----------

  const AI_KEYS = ['kcal', 'protein_g', 'fat_g', 'carb_g', 'sodium_mg'];
  const AI_LIMIT = MAX_TENTHS / 10;

  // 只用來比對內容有沒有改變，不是加密。
  // 用兩個不同的起點各算一次，合起來 64 位元，碰巧相同的機會很小（第二輪審查找到 32 位元會撞號）。
  function hashText(text) {
    return [0x811c9dc5, 0x2b9a7f31].map((start) => {
      let hash = start;
      for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      return hash.toString(36).padStart(7, '0');
    }).join('');
  }

  // 結果屬於哪一份資料的哪個便當（或做好的菜）。清除或還原後資料代號會換，所以舊的結果不能用（G2）。
  const aiOwner = (state, kind, id) => `${kind === 'cook' ? 'C' : 'B'}${id}.${hashText(state.epoch).slice(0, 6)}`;

  // 還沒有 AI 結果，或 AI 結果需要重算的菜（N7）。手動填的舊數值保留到 AI 結果確認為止。
  const needsAi = (state, record) => record.nutritionMode === 'ai' && ownNutrition(state, record).status !== 'gpt';

  function aiTargets(state, kind, id) {
    if (kind === 'cook') {
      const cook = state.cooks.find((one) => one.id === id);
      return cook && needsAi(state, cook) ? [cook] : [];
    }
    const bento = state.bentos.find((one) => one.id === id);
    // 沒有材料也沒有調味料的菜，沒有東西可以算，不交給 AI（第二輪審查）。
    return (bento?.dishes ?? []).filter((dish) => dish.source === 'items' && (dish.items.length || dish.seasonings.length) && needsAi(state, dish));
  }

  function ingredientLine(state, item) {
    const m = state.materials.find((one) => one.id === item.materialId);
    const per = m.unit === 'g' || m.gramsPerUnit == null ? '' : `（每${m.unit} ${formatTenths(m.gramsPerUnit)}g）`;
    return `- ${m.name} ${unitText(m, item.qty)}${per}`;
  }

  // 要交給 ChatGPT 的內容。只有食材、重量、料理方式和代號（G 的第 1 步）。
  function aiRequest(state, kind, id) {
    const targets = aiTargets(state, kind, id);
    if (!targets.length) return null;
    const entries = targets.map((record, i) => ({ code: `A${i + 1}`, dishId: kind === 'cook' ? null : record.id, record }));
    const prefix = aiOwner(state, kind, id);
    const request = `${prefix}-${hashText(JSON.stringify(entries.map((one) => [one.code, one.dishId, nutritionBasis(state, one.record)])))}`;
    const blocks = entries.map(({ code, record }) => {
      const amounts = new Map();
      for (const item of record.items) amounts.set(item.materialId, (amounts.get(item.materialId) ?? 0) + item.qty);
      return [
        code,
        `料理方式：${record.method.trim() || '沒有填寫'}`,
        '食材：',
        ...[...amounts].map(([materialId, qty]) => ingredientLine(state, { materialId, qty })),
        ...record.seasonings.map((one) => `- ${one.name || '調味料'} ${one.amount}`.trimEnd()),
      ].join('\n');
    });
    const example = JSON.stringify({ app: APP, request, dishes: entries.map((one) => ({ code: one.code, kcal: null, protein_g: null, fat_g: null, carb_g: null, sodium_mg: null })) });
    const text = [
      `請估算下面${kind === 'cook' ? '這一整批菜' : `每道菜（共 ${entries.length} 道）`}的營養。重量是下鍋前的生重；有骨頭或外皮時，只算能吃的部分。`,
      '填整道菜的總量，不是每 100 克。kcal 是大卡；protein_g、fat_g、carb_g 是公克；sodium_mg 是毫克。',
      '請只回答一個 JSON 程式碼區塊，不要加其他文字。request 和 code 照抄，把 null 換成估算的數字：',
      example,
      '',
      blocks.join('\n\n'),
    ].join('\n');
    return { request, prefix, entries, text };
  }

  function aiNumber(value, where) {
    const number = typeof value === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(value) ? Number(value) : value;
    if (typeof number !== 'number' || !Number.isFinite(number)) fail(`${where}不是數字。`);
    if (number < 0) fail(`${where}是負數。`);
    if (number > AI_LIMIT) fail(`${where}太大了。`);
    return number;
  }
  const AI_FIELDS = new Set(['code', 'name', ...AI_KEYS]);

  // 熱量和三大營養素換算的結果差太多時，提醒使用者檢查（G4）。
  function energyGap(values) {
    const kcal = values[0] / 10;
    const counted = (values[1] * 4 + values[2] * 9 + values[3] * 4) / 10;
    const gap = Math.abs(kcal - counted);
    // 以兩個數字中較大的為基準，兩個方向的結果才會相同（業主 2026-12-02 決定）。
    return gap > 20 && gap > Math.max(kcal, counted) * 0.2 ? { kcal, counted } : null;
  }

  // 讀取貼上的結果。有任何問題就丟出錯誤，不改動資料（G2、G3）。
  function readAiResult(state, kind, id, text) {
    const raw = String(text ?? '');
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    let data;
    try {
      data = JSON.parse(raw.slice(start, end + 1));
    } catch {
      data = null;
    }
    if (start < 0 || !data || typeof data !== 'object') fail('找不到 AI 的結果。請複製 ChatGPT 回答裡的整個程式碼區塊。', 'FORMAT');
    if (data.app !== APP || typeof data.request !== 'string' || !Array.isArray(data.dishes)) fail('格式不對，這不是便當手帖要的結果。', 'FORMAT');
    const prefix = aiOwner(state, kind, id);
    if (data.request.split('-')[0] !== prefix) fail(`這是其他${kind === 'cook' ? '菜' : '便當'}的結果，不能存進這裡。`, 'OTHER');
    const asked = aiRequest(state, kind, id);
    if (!asked || data.request !== asked.request) {
      fail('複製之後，菜的內容改變了，這份結果已經不能用。請重新按「AI 計算」並複製新的內容。', 'CHANGED');
    }
    const byCode = new Map();
    for (const one of data.dishes) {
      if (!one || typeof one !== 'object' || typeof one.code !== 'string') fail('格式不對，有一筆結果沒有代號。', 'FORMAT');
      if (byCode.has(one.code)) fail(`「${one.code}」出現了兩次。`, 'FORMAT');
      byCode.set(one.code, one);
    }
    const extra = [...byCode.keys()].find((code) => !asked.entries.some((entry) => entry.code === code));
    if (extra !== undefined) fail(`多了「${extra}」，這不是這次要算的菜。`, 'FORMAT');
    const results = asked.entries.map(({ code, dishId, record }) => {
      const one = byCode.get(code);
      if (!one) fail(`缺少「${code}」的結果。`, 'FORMAT');
      // 多出來的欄位可能是另一種單位（例如 sodium_unit），不能忽略。
      const unknown = Object.keys(one).find((key) => !AI_FIELDS.has(key));
      if (unknown !== undefined) fail(`「${code}」有不認得的欄位「${unknown}」。單位要照格式寫，不能另外加。`, 'FORMAT');
      const raw = AI_KEYS.map((key, i) => {
        if (!Object.hasOwn(one, key)) fail(`「${code}」缺少${NUTRIENTS[i].label}（${key}）。單位要照格式寫。`, 'FORMAT');
        return aiNumber(one[key], `「${code}」的${NUTRIENTS[i].label}`);
      });
      // 提醒用貼上的原始數字判斷，存入時才四捨五入到一位小數（G4）。
      return { code, dishId, name: record.name ?? '', values: raw.map((n) => Math.round(n * 10)), gap: energyGap(raw.map((n) => n * 10)) };
    });
    return { request: asked.request, results };
  }

  // ---------- 檢查輸入 ----------

  function readNutrition(value) {
    if (!value) return null;
    if (!['manual', 'gpt'].includes(value.source) || typeof value.basis !== 'string'
      || !Array.isArray(value.values) || value.values.length !== NUTRIENTS.length
      || !value.values.every((one) => isTenths(one, true))) {
      fail('五項營養都要填 0 以上的數字，最多一位小數；不填的話，請全部留空。');
    }
    return { source: value.source, values: [...value.values], basis: value.basis };
  }

  // 切換計算方式不會刪除原本的營養，確認 AI 結果或重新填寫後才會取代（N7）。
  function modeProblem(kind, mode) {
    return MODES[kind]?.includes(mode) ? '' : '請選擇營養的計算方式。';
  }

  function readMode(kind, mode) {
    const problem = modeProblem(kind, mode);
    if (problem) fail(problem);
    return mode;
  }

  function readMaterial(value) {
    const unit = cleanText(value.unit, '單位', 4, true);
    const gramsPerUnit = unit === 'g' || value.gramsPerUnit == null ? null : needTenths(value.gramsPerUnit, '每單位的克數');
    const icon = value.icon ?? null;
    if (icon !== null && !MAT_ICONS.includes(icon)) fail('請選擇材料的圖案。');
    return { name: cleanText(value.name, '材料名稱', 20, true), unit, gramsPerUnit, icon };
  }

  const readSeasonings = (list) => (list ?? [])
    .map((one) => ({ name: cleanText(one.name, '調味料名稱', 20), amount: cleanText(one.amount, '調味料用量', 20) }))
    .filter((one) => one.name || one.amount);

  function readItems(state, list, takeId, seen) {
    return list.map((item) => {
      const material = find(state.materials, item.materialId, '材料');
      const batchId = item.batchId ?? null;
      if (batchId !== null && find(state.batches, batchId, '購買紀錄').materialId !== material.id) fail('選的批次和材料不同。');
      const known = Number.isInteger(item.id) && seen.delete(item.id);
      return {
        id: known ? item.id : takeId(), materialId: material.id, batchId, qty: needTenths(item.qty, `「${material.name}」的用量`), allocs: [],
      };
    });
  }

  // ---------- 每一種操作 ----------

  const sameName = (state, name, exceptId) => state.materials.some((one) => one.name === name && one.id !== exceptId);

  // 修改一批購買紀錄時，成本會跟著改變的紀錄。包括用到「做好的菜」的便當。
  function affectedBy(state, batchId) {
    const keys = new Set();
    const cookIds = new Set();
    for (const use of batchUses(state).filter((one) => one.batchId === batchId)) {
      keys.add(`${use.kind}${use.id}`);
      if (use.kind === 'cook') cookIds.add(use.id);
    }
    for (const use of cookUses(state)) if (cookIds.has(use.cookId)) keys.add(`${use.kind}${use.id}`);
    return keys.size;
  }

  const actions = {
    addPurchase(state, op, { today, takeId }) {
      const qty = needTenths(op.qty, '數量');
      const price = needPrice(op.price);
      const date = checkDate(op.date, '購買日', today);
      let { materialId } = op;
      if (materialId == null) {
        // 「可以吃的比例」已經拿掉（試用回饋第四輪 14）；欄位固定是 100，舊版 app 和備份才讀得懂。
        const material = { id: takeId(), rev: 1, ...readMaterial(op.material), ediblePct: 100 };
        if (sameName(state, material.name)) fail(`已經有「${material.name}」，請從材料清單選擇。`);
        state.materials.push(material);
        materialId = material.id;
      } else find(state.materials, materialId, '材料');
      state.batches.push({ id: takeId(), rev: 1, kind: 'buy', materialId, qty, price, date });
    },

    editPurchase(state, op, { today }) {
      const batch = findFresh(state.batches, op, '購買紀錄');
      if (batch.kind !== 'buy') fail('盤點增加的庫存不能修改；如果還沒用過，可以刪除。');
      const qty = needTenths(op.qty, '數量');
      const price = needPrice(op.price);
      const date = checkDate(op.date, '購買日', today);
      const uses = batchUses(state).filter((use) => use.batchId === batch.id);
      const used = sum(uses, (use) => use.qty);
      const material = find(state.materials, batch.materialId, '材料');
      if (qty < used) fail(`這一批已經用了 ${unitText(material, used)}，數量不能改成少於這個數字。`);
      const early = uses.find((use) => use.date < date);
      if (early) fail(`${early.date} 已經用過這一批，購買日不能改成更晚。`, 'DATE');
      if (qty !== batch.qty || price !== batch.price) {
        const affected = affectedBy(state, batch.id);
        if (affected > 0 && op.confirmed !== affected) {
          fail(`會影響 ${affected} 筆紀錄的成本。`, 'CONFIRM', { affected });
        }
      }
      Object.assign(batch, { qty, price, date, rev: batch.rev + 1 });
    },

    deletePurchase(state, op) {
      const batch = findFresh(state.batches, op, '購買紀錄');
      if (batchUses(state).some((use) => use.batchId === batch.id)) fail('這一批已經用過，不能刪除。');
      state.batches = state.batches.filter((one) => one !== batch);
    },

    editMaterial(state, op) {
      const material = findFresh(state.materials, op, '材料');
      const next = readMaterial(op);
      if (sameName(state, next.name, material.id)) fail(`已經有「${next.name}」，請換一個名稱。`);
      if (next.unit !== material.unit && state.batches.some((batch) => batch.materialId === material.id)) {
        fail('已經有紀錄，不能修改單位。');
      }
      Object.assign(material, next, { rev: material.rev + 1 });
    },

    deleteMaterial(state, op) {
      const material = findFresh(state.materials, op, '材料');
      if (state.batches.some((batch) => batch.materialId === material.id)) fail('還有購買或庫存紀錄，不能刪除這個材料。');
      state.materials = state.materials.filter((one) => one !== material);
    },

    saveExpense(state, op, { today, takeId }) {
      const next = {
        name: cleanText(op.name, '名稱', 20, true), price: needPrice(op.price), date: checkDate(op.date, '購買日', today),
      };
      if (op.id == null) state.expenses.push({ id: takeId(), rev: 1, ...next });
      else {
        const expense = findFresh(state.expenses, op, '這筆花費');
        Object.assign(expense, next, { rev: expense.rev + 1 });
      }
    },

    deleteExpense(state, op) {
      const expense = findFresh(state.expenses, op, '這筆花費');
      state.expenses = state.expenses.filter((one) => one !== expense);
    },

    saveBento(state, op, { takeId }) {
      const { draft } = op;
      // 移到或複製到已經有便當的日子時，先拿掉那個便當（材料退回庫存），在同一次儲存裡完成（試用回饋第三輪 2）。
      if (op.replace != null) {
        const target = findFresh(state.bentos, op.replace, '要覆蓋的便當');
        if (target.id === draft.id) fail('不能覆蓋自己。');
        if (target.date !== draft.date || target.meal !== draft.meal) fail('要覆蓋的便當不在這一天、這一餐。');
        state.bentos = state.bentos.filter((one) => one !== target);
      }
      const old = draft.id == null ? null : findFresh(state.bentos, draft, '這個便當');
      const date = checkDate(draft.date, '日期');
      if (!MEALS.includes(draft.meal)) fail('請選擇餐別。');
      if (!draft.dishes.length) fail('請先加入一道菜。');

      const oldItems = old ? itemsOf(old) : [];
      const itemIds = new Set(oldItems.map((item) => item.id));
      const oldDishes = new Map((old?.dishes ?? []).map((dish) => [dish.id, dish]));
      const free = freeByCook(state);
      for (const dish of oldDishes.values()) {
        if (dish.source === 'cooked') free.set(dish.cookId, free.get(dish.cookId) + dish.portions);
      }

      const dishes = [];
      const lines = []; // 不能儲存的所有原因。
      const blocked = []; // 不能儲存的是哪幾格，以及原因。
      const shortCooks = new Map();
      // 找不到材料或做好的菜時，也要知道是哪一格。
      const inDish = (index, read) => {
        try {
          return read();
        } catch (error) {
          throw Object.assign(error, { dishes: [{ index, code: 'OTHER' }] });
        }
      };
      for (const [index, input] of draft.dishes.entries()) {
        const before = oldDishes.get(input.id);
        oldDishes.delete(input.id);
        const name = cleanText(input.name, '菜名', 20, true);
        if (!ICONS.includes(input.icon)) fail(`請替「${name}」選擇圖案。`);
        if (!isSize(input.w, input.h)) fail(`「${name}」的大小不正確。`);
        const dish = {
          id: before ? before.id : takeId(),
          name,
          icon: input.icon,
          w: input.w,
          h: input.h,
          x: input.x,
          y: input.y,
          method: cleanText(input.method, '料理方式', 30),
          memo: cleanText(input.memo, 'memo', 500),
          source: input.source,
          items: [],
          cookId: null,
          portions: null,
          cookSeq: null,
          seasonings: [],
          nutrition: readNutrition(input.nutrition),
          nutritionMode: null,
        };
        dish.nutritionMode = readMode(input.source === 'cooked' ? 'cooked' : 'items', input.nutritionMode);
        if (!canPlace(dishes, dish)) fail(`「${name}」和其他菜重疊，或超出便當盒。`);
        if (input.source === 'cooked') {
          const cook = inDish(index, () => find(state.cooks, input.cookId, '做好的菜'));
          const portions = needTenths(input.portions, `「${cook.name}」的份數`);
          const left = free.get(cook.id);
          if (date < cook.date) {
            const line = `「${cook.name}」是 ${cook.date} 煮的，吃的日期不能更早。`;
            if (!lines.includes(line)) lines.push(line);
            blocked.push({ index, code: 'DATE' });
          } else if (portions > left) {
            shortCooks.set(cook, (shortCooks.get(cook) ?? 0) + portions - left);
            blocked.push({ index, code: 'SHORT' });
          }
          free.set(cook.id, Math.max(0, left - portions));
          const same = before && before.source === 'cooked' && before.cookId === cook.id;
          Object.assign(dish, { cookId: cook.id, portions, cookSeq: same ? before.cookSeq : takeId() });
        } else if (input.source === 'items') {
          dish.items = inDish(index, () => readItems(state, input.items, takeId, itemIds));
          dish.seasonings = readSeasonings(input.seasonings);
        } else fail('請選擇材料或做好的菜。');
        dishes.push(dish);
      }

      const next = { id: old ? old.id : takeId(), rev: (old?.rev ?? 0) + 1, date, meal: draft.meal, memo: cleanText(draft.memo, 'memo', 500), photo: readPhoto(draft.photo), dishes };
      for (const [cook, qty] of shortCooks) lines.push(`「${cook.name}」不夠，還差 ${formatTenths(qty)} 份。`);
      let shortages = [];
      try {
        allocate(state, oldItems, itemsOf(next), date, takeId);
      } catch (error) {
        if (!error.blocked) throw error;
        ({ shortages } = error);
        lines.push(error.message);
        dishes.forEach((dish, index) => {
          const codes = dish.items.map((item) => error.blocked.get(item)).filter(Boolean);
          if (codes.length) blocked.push({ index, code: codes.includes('DATE') ? 'DATE' : 'SHORT' });
        });
      }
      if (blocked.length) {
        const code = blocked.some((one) => one.code === 'DATE') ? 'DATE' : 'SHORT';
        fail(lines.join('\n'), code, { shortages, dishes: blocked });
      }
      // 一天一餐只能有一個便當（2026-12-10 業主決定，改 B1）；畫面上已經擋住，這裡是最後一道。
      if (state.bentos.some((one) => one !== old && one.date === date && one.meal === draft.meal)) fail(`${date} ${draft.meal}已經有便當了。`);
      if (old) state.bentos[state.bentos.indexOf(old)] = next;
      else state.bentos.push(next);
    },

    deleteBento(state, op, { today, takeId }) {
      const bento = findFresh(state.bentos, op, '這個便當');
      if (!['return', 'other', 'waste'].includes(op.mode)) fail('請選擇材料要怎麼處理。');
      state.bentos = state.bentos.filter((one) => one !== bento);
      if (op.mode === 'return') return;
      const allocs = itemsOf(bento).flatMap((item) => item.allocs);
      const cooked = bento.dishes.filter((dish) => dish.source === 'cooked')
        .map((dish) => ({ cookId: dish.cookId, portions: dish.portions, seq: dish.cookSeq }));
      if (!allocs.length && !cooked.length) return;
      state.outs.push({
        id: takeId(),
        rev: 1,
        type: op.mode,
        date: bento.date > today ? today : bento.date, // 預排的便當還沒吃，所以記在今天。
        note: `刪除 ${bento.date} ${bento.meal}便當`,
        allocs,
        cooked,
      });
    },

    saveCook(state, op, { today, takeId }) {
      const { draft } = op;
      const old = draft.id == null ? null : findFresh(state.cooks, draft, '做好的菜');
      const date = checkDate(draft.date, '烹煮日', today);
      const portions = needTenths(draft.portions, '份數');
      if (portions % 10 !== 0) fail('分成幾份要填整數。');
      if (!ICONS.includes(draft.icon)) fail('請選擇圖案。');
      const oldItems = old?.items ?? [];
      const next = {
        id: old ? old.id : takeId(),
        rev: (old?.rev ?? 0) + 1,
        name: cleanText(draft.name, '菜名', 20, true),
        icon: draft.icon,
        method: cleanText(draft.method, '料理方式', 30),
        date,
        memo: cleanText(draft.memo, 'memo', 500),
        portions,
        items: readItems(state, draft.items, takeId, new Set(oldItems.map((item) => item.id))),
        seasonings: readSeasonings(draft.seasonings),
        nutrition: readNutrition(draft.nutrition),
        nutritionMode: null,
      };
      next.nutritionMode = readMode('cook', draft.nutritionMode);
      if (!next.items.length) fail('請至少選一種材料。');
      const uses = old ? cookUses(state).filter((use) => use.cookId === old.id) : [];
      if (uses.length) {
        const key = (items) => JSON.stringify(items.map((item) => [item.id, item.materialId, item.batchId, item.qty]));
        if (portions !== old.portions || key(next.items) !== key(oldItems)) {
          fail('已經用過這道菜，不能修改材料和份數。請先把用掉的份數退回。');
        }
        const early = uses.find((use) => use.date < date);
        if (early) fail(`${early.date} 已經用過這道菜，烹煮日不能改成更晚。`, 'DATE');
      }
      allocate(state, oldItems, next.items, date, takeId);
      if (old) state.cooks[state.cooks.indexOf(old)] = next;
      else state.cooks.push(next);
    },

    deleteCook(state, op) {
      const cook = findFresh(state.cooks, op, '做好的菜');
      if (cookUses(state).some((use) => use.cookId === cook.id)) fail('已經用過這道菜，請先把用掉的份數退回，才能刪除。');
      state.cooks = state.cooks.filter((one) => one !== cook);
    },

    // 存入確認過的 AI 結果。複製之後內容有改變，就不能存（G3）。
    saveAi(state, op) {
      if (op.kind !== 'bento' && op.kind !== 'cook') fail('不認得要存到哪裡。');
      const asked = aiRequest(state, op.kind, op.id);
      if (!asked || op.request !== asked.request) {
        fail('複製之後，菜的內容改變了，這份結果已經不能用。請重新按「AI 計算」並複製新的內容。', 'STALE');
      }
      if (!Array.isArray(op.results) || op.results.length !== asked.entries.length) fail('結果的數量不對。');
      asked.entries.forEach((entry, i) => {
        const one = op.results[i];
        if (one?.code !== entry.code) fail('結果的代號不對。');
        entry.record.nutrition = readNutrition({ source: 'gpt', values: one.values, basis: nutritionBasis(state, entry.record) });
      });
      const owner = op.kind === 'cook' ? asked.entries[0].record : state.bentos.find((one) => one.id === op.id);
      owner.rev += 1;
    },

    // 把庫存或做好的菜，記為「其他料理」或「丟掉」。
    addOut(state, op, { today, takeId }) {
      if (op.kind !== 'other' && op.kind !== 'waste') fail('請選擇「其他料理」或「丟掉」。');
      const out = { id: takeId(), rev: 1, type: op.kind, date: checkDate(op.date, '日期', today), note: cleanText(op.note, 'memo', 100), allocs: [], cooked: [] };
      if (op.cookId != null) {
        const cook = find(state.cooks, op.cookId, '做好的菜');
        const portions = needTenths(op.portions, '份數');
        if (out.date < cook.date) fail(`「${cook.name}」是 ${cook.date} 煮的，日期不能更早。`, 'DATE');
        const left = freeByCook(state).get(cook.id);
        if (portions > left) fail(`「${cook.name}」不夠，還差 ${formatTenths(portions - left)} 份。`, 'SHORT');
        out.cooked.push({ cookId: cook.id, portions, seq: takeId() });
      } else {
        const items = readItems(state, [op], takeId, new Set());
        allocate(state, [], items, out.date, takeId);
        out.allocs = items[0].allocs;
      }
      state.outs.push(out);
    },

    // 撤回「其他料理」「丟掉」或「盤點差額」，數量會退回去。
    undoOut(state, op) {
      const out = findFresh(state.outs, op, '這筆紀錄');
      state.outs = state.outs.filter((one) => one !== out);
    },

    stocktake(state, op, { today, takeId }) {
      const material = find(state.materials, op.materialId, '材料');
      const actual = needTenths(op.actual, '實際數量', true);
      const now = stockOf(state, material.id);
      if (op.seen !== now) fail('庫存剛剛有變動，請重新盤點。', 'STALE');
      if (actual === now) fail('實際數量和庫存相同，不用修正。');
      if (actual > now) {
        state.batches.push({ id: takeId(), rev: 1, kind: 'gain', materialId: material.id, qty: needTenths(actual - now, '數量'), price: 0, date: today });
      } else {
        const items = readItems(state, [{ materialId: material.id, qty: now - actual }], takeId, new Set());
        allocate(state, [], items, today, takeId);
        state.outs.push({ id: takeId(), rev: 1, type: 'adjust', date: today, note: '', allocs: items[0].allocs, cooked: [] });
      }
    },
  };

  // 執行一個操作，傳回新的資料。失敗時會丟出錯誤，原本的資料完全不變。
  function apply(state, op, { today, now }) {
    if (!Object.hasOwn(actions, op.type)) fail('不認得這個操作。');
    if (op.epoch !== state.epoch) fail('資料剛剛還原或清除過，請重新打開再操作。', 'STALE');
    const next = clone(state);
    const takeId = () => {
      next.nextId += 1;
      return next.nextId - 1;
    };
    actions[op.type](next, clone(op), { today, takeId });
    next.rev += 1;
    next.meta.firstDataAt ??= now;
    const problem = checkState(next);
    if (problem) throw new Error(`計算結果有問題，所以沒有儲存：${problem}`);
    return next;
  }

  // ---------- 檢查整份資料 ----------

  // 資料沒問題時傳回空字串，有問題就說明原因。讀取、儲存和還原時都會檢查。
  function checkState(state) {
    const need = (ok, message) => { if (!ok) throw new RuleError(message); };
    const isText = (value, max) => typeof value === 'string' && [...value].length <= max;
    const isId = (value) => Number.isSafeInteger(value) && value > 0 && value < state.nextId;
    try {
      need(state && typeof state === 'object' && state.app === APP, '不是便當紀錄的資料');
      need(state.schema === SCHEMA, '資料格式的版本不同');
      need(isText(state.epoch, 100) && state.epoch, '缺少資料代號');
      need(Number.isSafeInteger(state.rev) && state.rev >= 0 && Number.isSafeInteger(state.nextId) && state.nextId > 0, '編號不正確');
      const { meta } = state;
      const isTime = (value) => value === null || (Number.isSafeInteger(value) && value >= 0);
      need(meta && isTime(meta.firstDataAt) && isTime(meta.exportedAt) && Number.isSafeInteger(meta.exportedRev), '備份時間不正確');

      const ids = new Set();
      const unique = (value) => {
        need(isId(value) && !ids.has(value), '編號重複或不正確');
        ids.add(value);
      };
      for (const name of ['materials', 'batches', 'expenses', 'cooks', 'bentos', 'outs']) {
        need(Array.isArray(state[name]), '資料不完整');
        for (const one of state[name]) {
          need(one && typeof one === 'object', '資料不完整');
          unique(one.id);
          need(Number.isSafeInteger(one.rev) && one.rev > 0, '修改次數不正確');
          if (name !== 'materials') need(isDate(one.date), '日期不正確');
        }
      }

      const materials = new Map();
      const names = new Set();
      for (const m of state.materials) {
        need(isText(m.name, 20) && m.name && !names.has(m.name), '材料名稱不正確');
        need(isText(m.unit, 4) && m.unit, '單位不正確');
        need(m.gramsPerUnit === null || (m.unit !== 'g' && isTenths(m.gramsPerUnit)), '每單位的克數不正確');
        need(Number.isInteger(m.ediblePct) && m.ediblePct >= 1 && m.ediblePct <= 100, '可以吃的比例不正確');
        need(m.icon == null || MAT_ICONS.includes(m.icon), '材料的圖案不正確');
        names.add(m.name);
        materials.set(m.id, m);
      }
      const batches = new Map();
      for (const b of state.batches) {
        need(materials.has(b.materialId) && isTenths(b.qty) && isPrice(b.price), '購買紀錄不正確');
        need(b.kind === 'buy' || (b.kind === 'gain' && b.price === 0), '購買紀錄不正確');
        batches.set(b.id, b);
      }
      for (const e of state.expenses) need(isText(e.name, 20) && e.name && isPrice(e.price), '花費紀錄不正確');

      const checkAllocs = (allocs, date, materialId) => {
        need(Array.isArray(allocs), '庫存紀錄不正確');
        for (const alloc of allocs) {
          const batch = alloc && batches.get(alloc.batchId);
          need(batch && isTenths(alloc.qty) && batch.date <= date, '庫存紀錄不正確');
          need(materialId === undefined || batch.materialId === materialId, '庫存和材料不同');
          unique(alloc.seq);
        }
      };
      const checkMix = (record, date) => {
        need(Array.isArray(record.items) && Array.isArray(record.seasonings), '材料資料不完整');
        need(isText(record.name, 20) && record.name && isText(record.method, 30) && isText(record.memo, 500), '菜色文字不正確');
        need(ICONS.includes(record.icon), '圖案不正確');
        for (const item of record.items) {
          need(item && materials.has(item.materialId) && isTenths(item.qty), '材料資料不正確');
          unique(item.id);
          need(item.batchId === null || batches.get(item.batchId)?.materialId === item.materialId, '指定的批次不正確');
          checkAllocs(item.allocs, date, item.materialId);
          need(item.batchId === null || item.allocs.every((alloc) => alloc.batchId === item.batchId), '指定的批次不正確');
          need(sum(item.allocs, (alloc) => alloc.qty) === item.qty, '用量和扣除的庫存不同');
        }
        for (const one of record.seasonings) need(one && isText(one.name, 20) && isText(one.amount, 20), '調味料資料不正確');
        // 只能是 null 或完整的營養紀錄（第二輪審查：false 也被當成沒填）。
        if (record.nutrition !== null) readNutrition(record.nutrition && typeof record.nutrition === 'object' ? record.nutrition : { source: '' });
      };

      const cooks = new Map();
      for (const cook of state.cooks) {
        checkMix(cook, cook.date);
        need(isTenths(cook.portions) && cook.portions % 10 === 0 && cook.items.length > 0, '做好的菜資料不正確');
        need(!modeProblem('cook', cook.nutritionMode, cook.nutrition), '營養的計算方式不正確');
        cooks.set(cook.id, cook);
      }
      const photos = new Set();
      for (const bento of state.bentos) {
        need(MEALS.includes(bento.meal) && isText(bento.memo, 500), '便當資料不正確');
        need(Object.hasOwn(bento, 'photo'), '便當資料不完整');
        try {
          if (bento.photo !== null) need(JSON.stringify(readPhoto(bento.photo)) === JSON.stringify(bento.photo), '照片資料不正確');
        } catch (error) {
          if (error instanceof RuleError) fail('照片資料不正確');
          throw error;
        }
        if (bento.photo) {
          need(!photos.has(bento.photo.id), '照片重複');
          photos.add(bento.photo.id);
        }
        need(Array.isArray(bento.dishes) && bento.dishes.length > 0, '便當沒有菜色');
        const placed = [];
        for (const dish of bento.dishes) {
          need(dish && typeof dish === 'object', '菜色資料不完整');
          unique(dish.id);
          checkMix(dish, bento.date);
          need(!Object.hasOwn(dish, 'size') && canPlace(placed, dish), '菜色的位置不正確');
          need(!modeProblem(dish.source === 'cooked' ? 'cooked' : 'items', dish.nutritionMode, dish.nutrition), '營養的計算方式不正確');
          placed.push(dish);
          if (dish.source === 'cooked') {
            const cook = cooks.get(dish.cookId);
            need(cook && isTenths(dish.portions) && cook.date <= bento.date && !dish.items.length && !dish.seasonings.length, '做好的菜紀錄不正確');
            unique(dish.cookSeq);
          } else {
            need(dish.source === 'items' && dish.cookId === null && dish.portions === null && dish.cookSeq === null, '菜色資料不正確');
          }
        }
      }
      for (const out of state.outs) {
        need(Object.hasOwn(OUT_TYPES, out.type) && isText(out.note, 100), '扣除紀錄不正確');
        checkAllocs(out.allocs, out.date);
        need(Array.isArray(out.cooked) && out.allocs.length + out.cooked.length > 0, '扣除紀錄不完整');
        for (const one of out.cooked) {
          const cook = one && cooks.get(one.cookId);
          need(cook && isTenths(one.portions) && cook.date <= out.date, '做好的菜紀錄不正確');
          unique(one.seq);
        }
      }
      for (const left of freeByBatch(state).values()) need(left >= 0, '用掉的數量超過購買數量');
      for (const left of freeByCook(state).values()) need(left >= 0, '用掉的份數超過做好的份數');
      return '';
    } catch (error) {
      return error instanceof RuleError ? error.message : '資料格式不正確';
    }
  }

  // ---------- 轉換舊資料 ----------

  // 把舊格式轉成新格式，傳回新的一份，不改動原本的資料。已經是新格式就直接檢查。
  // 轉換後一定要通過檢查；有任何問題就說明原因，不會傳回轉了一半的資料。
  function migrate(raw) {
    if (!raw || typeof raw !== 'object' || raw.app !== APP || !Number.isSafeInteger(raw.schema)) fail('無法轉換資料：不是便當紀錄的資料。');
    if (raw.schema > SCHEMA) fail('無法轉換資料：資料的版本比這個 app 新，請更新 app。');
    if (raw.schema < 1) fail('無法轉換資料：不認得資料的版本。');
    const next = clone(raw);
    if (next.schema === 1) {
      try {
        next.schema = 2;
        const modeOf = (record, cooked) => {
          if (cooked) return record.nutrition ? 'manual' : 'batch';
          return record.nutrition?.source === 'manual' ? 'manual' : 'ai';
        };
        for (const cook of next.cooks) cook.nutritionMode = modeOf(cook, false);
        for (const bento of next.bentos) {
          for (const dish of bento.dishes) {
            if (!Object.hasOwn(LEGACY_SIZES, dish.size)) throw new RuleError('有不認得的格子大小');
            [dish.w, dish.h] = LEGACY_SIZES[dish.size];
            delete dish.size;
            dish.nutritionMode = modeOf(dish, dish.source === 'cooked');
          }
        }
      } catch (error) {
        fail(`無法轉換資料：${error instanceof RuleError ? error.message : '資料格式不正確'}。`);
      }
    }
    // 第 2 版到第 3 版：便當都還沒有照片（K12）。
    if (next.schema === 2) {
      if (!Array.isArray(next.bentos)) fail('無法轉換資料：資料格式不正確。');
      for (const bento of next.bentos) if (bento && typeof bento === 'object') bento.photo = null;
      next.schema = 3;
    }
    const problem = checkState(next);
    if (problem) fail(`無法轉換資料：${problem}。`);
    return next;
  }

  // ---------- 備份 ----------

  // photos：照片代號對照照片文字。只放便當用到的照片（K11）。
  function makeBackup(state, now, photos = {}) {
    const ids = photoIds(state);
    const kept = {};
    for (const id of ids) {
      if (!isPhotoData(photos[id])) fail('有照片讀不到，無法匯出備份。');
      kept[id] = photos[id];
    }
    return JSON.stringify({ app: APP, type: 'backup', exportedAt: now, data: state, photos: kept });
  }

  function dayAfter(date) {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  }

  // today 是手機今天的日期，用來檢查有沒有未來的紀錄。
  function readBackup(text, today) {
    let file;
    try {
      file = JSON.parse(text);
    } catch {
      fail('這不是便當 app 的備份檔，或檔案已經損壞。');
    }
    if (!file || file.app !== APP || file.type !== 'backup' || !Number.isSafeInteger(file.exportedAt)
      || file.exportedAt < 0 || file.exportedAt > MAX_TIME) {
      fail('這不是便當 app 的備份檔。');
    }
    // 舊版的備份先轉成新格式（K9），轉換時也會檢查。
    let data;
    try {
      data = migrate(file.data);
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      fail(`備份檔有問題，無法還原：${error.message.replace(/^無法轉換資料：/, '')}`);
    }
    file.data = data;
    // 舊版的備份沒有照片（K12）；有照片的便當，備份裡一定要有那張照片。
    const photos = {};
    const given = file.photos ?? {};
    if (!given || typeof given !== 'object' || Array.isArray(given)) fail('備份檔有問題，無法還原：照片資料不正確。');
    for (const bento of data.bentos) {
      if (!bento.photo) continue;
      const one = given[bento.photo.id];
      if (!isPhotoData(one) || one.length !== bento.photo.size) fail('備份檔有問題，無法還原：照片不完整。');
      photos[bento.photo.id] = one;
    }
    const { materials, batches, expenses, cooks, bentos, outs } = file.data;
    const counts = [file.data.rev, file.data.nextId, ...[materials, batches, expenses, cooks, bentos, outs].flat().map((one) => one.rev)];
    if (counts.some((one) => one > MAX_COUNT)) fail('備份檔有問題，無法還原：編號或修改次數太大。');
    // 只有便當可以預排。換時區時可能差一天，所以多允許一天。
    const future = today && [batches, expenses, cooks, outs].flat().find((one) => one.date > dayAfter(today));
    if (future) fail(`備份檔裡有未來的紀錄（${future.date}），無法還原。請先確認手機的日期正確。`);
    const total = summarize(file.data);
    return {
      state: file.data,
      photos,
      exportedAt: file.exportedAt,
      counts: {
        bentos: file.data.bentos.length,
        materials: file.data.materials.length,
        purchases: file.data.batches.length + file.data.expenses.length,
        cooks: file.data.cooks.length,
        photos: Object.keys(photos).length,
      },
      actual: total.actual,
      bento: total.bento,
    };
  }

  // 還原後換一個新的資料代號，其他畫面就不能再把舊資料存進來。
  function restored(backup, epoch) {
    const next = clone(backup.state);
    next.epoch = String(epoch);
    next.meta.exportedAt = backup.exportedAt;
    next.meta.exportedRev = next.rev;
    return next;
  }

  function markExported(state, { epoch, rev, now }) {
    if (state.epoch !== epoch) return state;
    const next = clone(state);
    next.meta.exportedAt = now;
    next.meta.exportedRev = rev;
    return next;
  }

  function needsBackup(state, now) {
    const { firstDataAt, exportedAt, exportedRev } = state.meta;
    if (firstDataAt === null || state.rev === exportedRev) return false;
    return now - (exportedAt ?? firstDataAt) > BACKUP_DAYS * 86400000;
  }

  return {
    APP, SCHEMA, YUAN, COLS, ROWS, MEALS, ICONS, MAT_ICONS, materialIcon, NUTRIENTS, OUT_TYPES, RuleError,
    parseTenths, parsePrice, formatTenths, formatMoney, isDate,
    isSize, canPlace, findSpot, addSpot, dropDish, stretchDish, emptyState, apply, checkState, migrate,
    freeByBatch, freeByCook, stockOf, batchUses, cookUses, byPurchase,
    computeCosts, summarize, nutritionBasis, ownNutrition, dishNutrition, bentoNutrition, aiRequest, readAiResult, energyGap,
    makeBackup, readBackup, restored, markExported, needsBackup,
    isPhotoId, isPhotoData, photoIds, photoTotal,
  };
}));
