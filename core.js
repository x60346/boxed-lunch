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
  const SCHEMA = 1;
  // 金額用很小的整數計算，1 元是 10 的 18 次方。除不盡時捨去的部分非常小，
  // 四捨五入時再加上 TINY（一兆分之一元），剛好在邊界的總額才不會因此少進位。
  const YUAN = 10n ** 18n;
  const TINY = YUAN / 10n ** 12n;
  const COLS = 6;
  const ROWS = 4;
  const MEALS = ['早餐', '午餐', '晚餐', '點心'];
  const SIZES = {
    full: { label: '整盒', w: 6, h: 4 },
    halfV: { label: '1/2 直放', w: 3, h: 4 },
    halfH: { label: '1/2 橫放', w: 6, h: 2 },
    third: { label: '1/3', w: 2, h: 4 },
    quarter: { label: '1/4', w: 3, h: 2 },
    sixth: { label: '1/6', w: 2, h: 2 },
    eighth: { label: '1/8', w: 3, h: 1 },
  };
  const ICONS = ['rice', 'noodle', 'greens', 'mushroom', 'meat', 'chicken', 'fish', 'shrimp', 'egg', 'tofu',
    'fruit', 'carrot', 'tomato', 'pumpkin', 'beans', 'seaweed'];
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

  const rect = (dish) => ({ x: dish.x, y: dish.y, w: SIZES[dish.size].w, h: SIZES[dish.size].h });

  function canPlace(others, dish) {
    const a = rect(dish);
    if (!Number.isInteger(a.x) || !Number.isInteger(a.y)) return false;
    if (a.x < 0 || a.y < 0 || a.x + a.w > COLS || a.y + a.h > ROWS) return false;
    return others.every((other) => {
      const b = rect(other);
      return a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    });
  }

  function findSpot(others, size) {
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (canPlace(others, { size, x, y })) return { x, y };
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

    for (const item of newItems) {
      for (const alloc of item.allocs) {
        const batch = batches.get(alloc.batchId);
        if (batch.date > date) {
          fail(`「${find(state.materials, item.materialId, '材料').name}」用到 ${batch.date} 才買的一批，日期不能早於購買日。`, 'DATE');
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
      }
    }
    if (shortages.size) {
      const list = [...shortages.values()];
      const lines = list.map(({ materialId, batchId, qty }) => {
        const material = find(state.materials, materialId, '材料');
        const later = sum(state.batches.filter((batch) => batch.materialId === materialId && batch.date > date
          && (batchId === null || batch.id === batchId)), (batch) => free.get(batch.id));
        return `「${material.name}」${batchId === null ? '庫存不夠' : '選的這一批不夠'}，還差 ${unitText(material, qty)}。${
          later > 0 ? `另外有 ${unitText(material, later)} 是 ${date} 之後才買的，不能用。` : ''}`;
      });
      fail(lines.join('\n'), 'SHORT', { shortages: list });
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
    if (dish.source !== 'cooked' || dish.nutrition) return ownNutrition(state, dish);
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

  function readMaterial(value) {
    const unit = cleanText(value.unit, '單位', 4, true);
    const gramsPerUnit = unit === 'g' || value.gramsPerUnit == null ? null : needTenths(value.gramsPerUnit, '每單位的克數');
    if (!Number.isInteger(value.ediblePct) || value.ediblePct < 1 || value.ediblePct > 100) fail('可以吃的比例要填 1～100 的整數。');
    return { name: cleanText(value.name, '材料名稱', 20, true), unit, gramsPerUnit, ediblePct: value.ediblePct };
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
        const material = { id: takeId(), rev: 1, ...readMaterial(op.material) };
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
      for (const input of draft.dishes) {
        const before = oldDishes.get(input.id);
        oldDishes.delete(input.id);
        const name = cleanText(input.name, '菜名', 20, true);
        if (!ICONS.includes(input.icon)) fail(`請替「${name}」選擇圖案。`);
        if (!Object.hasOwn(SIZES, input.size)) fail(`請替「${name}」選擇大小。`);
        const dish = {
          id: before ? before.id : takeId(),
          name,
          icon: input.icon,
          size: input.size,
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
        };
        if (!canPlace(dishes, dish)) fail(`「${name}」和其他菜重疊，或超出便當盒。`);
        if (input.source === 'cooked') {
          const cook = find(state.cooks, input.cookId, '做好的菜');
          const portions = needTenths(input.portions, `「${cook.name}」的份數`);
          if (date < cook.date) fail(`「${cook.name}」是 ${cook.date} 煮的，吃的日期不能更早。`, 'DATE');
          const left = free.get(cook.id);
          if (portions > left) fail(`「${cook.name}」不夠，還差 ${formatTenths(portions - left)} 份。`, 'SHORT');
          free.set(cook.id, left - portions);
          const same = before && before.source === 'cooked' && before.cookId === cook.id;
          Object.assign(dish, { cookId: cook.id, portions, cookSeq: same ? before.cookSeq : takeId() });
        } else if (input.source === 'items') {
          dish.items = readItems(state, input.items, takeId, itemIds);
          dish.seasonings = readSeasonings(input.seasonings);
        } else fail('請選擇材料或做好的菜。');
        dishes.push(dish);
      }

      const next = { id: old ? old.id : takeId(), rev: (old?.rev ?? 0) + 1, date, meal: draft.meal, memo: cleanText(draft.memo, 'memo', 500), dishes };
      allocate(state, oldItems, itemsOf(next), date, takeId);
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
      };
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
        if (record.nutrition !== null) readNutrition(record.nutrition ?? { source: '' });
      };

      const cooks = new Map();
      for (const cook of state.cooks) {
        checkMix(cook, cook.date);
        need(isTenths(cook.portions) && cook.portions % 10 === 0 && cook.items.length > 0, '做好的菜資料不正確');
        cooks.set(cook.id, cook);
      }
      for (const bento of state.bentos) {
        need(MEALS.includes(bento.meal) && isText(bento.memo, 500), '便當資料不正確');
        need(Array.isArray(bento.dishes) && bento.dishes.length > 0, '便當沒有菜色');
        const placed = [];
        for (const dish of bento.dishes) {
          need(dish && typeof dish === 'object', '菜色資料不完整');
          unique(dish.id);
          checkMix(dish, bento.date);
          need(Object.hasOwn(SIZES, dish.size) && canPlace(placed, dish), '菜色的位置不正確');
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

  // ---------- 備份 ----------

  const makeBackup = (state, now) => JSON.stringify({ app: APP, type: 'backup', exportedAt: now, data: state });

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
    const problem = checkState(file.data);
    if (problem) fail(`備份檔有問題，無法還原：${problem}。`);
    const { materials, batches, expenses, cooks, bentos, outs } = file.data;
    const counts = [file.data.rev, file.data.nextId, ...[materials, batches, expenses, cooks, bentos, outs].flat().map((one) => one.rev)];
    if (counts.some((one) => one > MAX_COUNT)) fail('備份檔有問題，無法還原：編號或修改次數太大。');
    // 只有便當可以預排。換時區時可能差一天，所以多允許一天。
    const future = today && [batches, expenses, cooks, outs].flat().find((one) => one.date > dayAfter(today));
    if (future) fail(`備份檔裡有未來的紀錄（${future.date}），無法還原。請先確認手機的日期正確。`);
    const total = summarize(file.data);
    return {
      state: file.data,
      exportedAt: file.exportedAt,
      counts: {
        bentos: file.data.bentos.length,
        materials: file.data.materials.length,
        purchases: file.data.batches.length + file.data.expenses.length,
        cooks: file.data.cooks.length,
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
    APP, SCHEMA, YUAN, COLS, ROWS, MEALS, SIZES, ICONS, NUTRIENTS, OUT_TYPES, RuleError,
    parseTenths, parsePrice, formatTenths, formatMoney, isDate,
    canPlace, findSpot, emptyState, apply, checkState,
    freeByBatch, freeByCook, stockOf, batchUses, cookUses, byPurchase,
    computeCosts, summarize, nutritionBasis, ownNutrition, dishNutrition, bentoNutrition,
    makeBackup, readBackup, restored, markExported, needsBackup,
  };
}));
