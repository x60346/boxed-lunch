'use strict';
// 手機裡的資料庫（IndexedDB）。所有資料放在同一筆，所以一次儲存只會全部成功，或全部不變。
// eslint-disable-next-line no-unused-vars
const BentoStore = (() => {
  const C = BentoCore;
  // 名稱是這個 app 專用的。改掉名稱，就會讀不到原本的資料。
  const DB_NAME = 'boxed-lunch';
  const STORE = 'data';
  const KEY = 'state';
  const channel = new BroadcastChannel('boxed-lunch-changes');

  // 資料讀得到，但內容有問題。這時不能寫入，以免蓋掉原本的資料。
  class DataProblem extends Error {
    constructor(message, raw) {
      super(message);
      this.name = 'DataProblem';
      this.raw = raw;
    }
  }

  const newEpoch = () => crypto.randomUUID();
  let opening = null;

  function open() {
    opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onblocked = () => reject(new Error('其他畫面正在使用舊版資料，請關閉其他畫面再試一次。'));
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const reset = () => { opening = null; };
        db.onversionchange = () => { db.close(); reset(); };
        db.onclose = reset;
        resolve(db);
      };
    }).catch((error) => {
      opening = null;
      throw error;
    });
    return opening;
  }

  // 在同一個交易裡讀取、檢查和寫入。change 傳回 undefined 就不寫入。
  async function update(change) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite', { durability: 'strict' });
      const store = tx.objectStore(STORE);
      let result;
      let problem = null;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(problem ?? tx.error ?? new Error('資料庫取消了這次儲存。'));
      const request = store.get(KEY);
      request.onsuccess = () => {
        try {
          const next = change(request.result);
          result = next ?? request.result;
          if (next !== undefined) store.put(next, KEY);
        } catch (error) {
          problem = error;
          tx.abort();
        }
      };
    });
  }

  function checked(raw) {
    const problem = C.checkState(raw);
    if (problem) throw new DataProblem(problem, raw);
    return raw;
  }

  const announce = (state) => {
    channel.postMessage(state.rev);
    return state;
  };

  return {
    DataProblem,
    // 第一次使用時建立空白資料。原本有資料時，絕對不會改動。
    load: () => update((raw) => {
      if (raw === undefined) return C.emptyState(newEpoch());
      checked(raw);
      return undefined;
    }),
    commit: (op, time) => update((raw) => C.apply(checked(raw), op, time)).then(announce),
    // 還原和清除會取代全部資料，畫面必須先取得使用者確認。
    restore: (backup) => update(() => {
      // 寫入前再檢查一次，避免換成打不開的資料。
      const next = C.restored(backup, newEpoch());
      const problem = C.checkState(next);
      if (problem) throw new C.RuleError(`備份檔有問題，無法還原：${problem}。`);
      return next;
    }).then(announce),
    clear: () => update(() => C.emptyState(newEpoch())).then(announce),
    markExported: (info) => update((raw) => C.markExported(checked(raw), info)).then(announce),
    onChange: (action) => channel.addEventListener('message', action),
  };
})();
