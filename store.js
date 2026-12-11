'use strict';
// 手機裡的資料庫（IndexedDB）。所有資料放在同一筆，所以一次儲存只會全部成功，或全部不變。
// 照片另外放在 photos，但和資料在同一個交易裡寫入，一樣是全部成功或全部不變（K1、K13）。
// eslint-disable-next-line no-unused-vars
const BentoStore = (() => {
  const C = BentoCore;
  // 名稱是這個 app 專用的。改掉名稱，就會讀不到原本的資料。
  const DB_NAME = 'boxed-lunch';
  const STORE = 'data';
  const KEY = 'state';
  const PHOTOS = 'photos'; // 照片代號 → 照片文字（第 3 版起）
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

  // 資料庫的版本跟著資料格式走。版本變大後，舊版 app 就打不開資料庫，不能修改或清除新資料（K10）。
  // 第一次用新版打開時，在同一個交易裡轉換舊資料；轉換或檢查失敗就取消，舊資料完全不變（K8）。
  // replacing：轉換失敗後，使用者選擇還原或清除時，要直接寫入的新資料（見 replaceAll）。
  let replacing = null;

  function upgrade(request, event, fail) {
    const db = request.result;
    if (!db.objectStoreNames.contains(PHOTOS)) db.createObjectStore(PHOTOS);
    if (event.oldVersion < 1) {
      db.createObjectStore(STORE);
      return;
    }
    const tx = request.transaction;
    if (replacing) {
      writeAll(tx, replacing);
      return;
    }
    const read = tx.objectStore(STORE).get(KEY);
    read.onsuccess = () => {
      const raw = read.result;
      if (raw === undefined) return;
      try {
        tx.objectStore(STORE).put(C.migrate(raw), KEY);
      } catch (error) {
        fail(new DataProblem(error instanceof C.RuleError ? error.message.replace(/。$/, '') : '無法轉換資料', raw));
        tx.abort();
      }
    };
  }

  function open() {
    opening ??= new Promise((resolve, reject) => {
      let problem = null;
      const request = indexedDB.open(DB_NAME, C.SCHEMA);
      request.onupgradeneeded = (event) => upgrade(request, event, (error) => { problem = error; });
      request.onblocked = () => reject(new Error('其他畫面正在使用舊版 app，請關閉其他畫面再試一次。'));
      request.onerror = () => reject(problem ?? (request.error?.name === 'VersionError'
        ? new Error('資料是更新的版本做的，請更新 app。') : request.error));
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

  // 取代全部資料和照片（還原、清除）。
  function writeAll(tx, { state, photos }) {
    tx.objectStore(STORE).put(state, KEY);
    const store = tx.objectStore(PHOTOS);
    store.clear();
    for (const [id, text] of Object.entries(photos)) store.put(text, id);
  }

  // 寫入新照片，並刪掉沒有便當用到的照片（換掉、刪除、覆蓋的便當，B16）。
  function syncPhotos(tx, next, added) {
    const store = tx.objectStore(PHOTOS);
    const keep = C.photoIds(next);
    for (const [id, text] of Object.entries(added)) if (keep.has(id)) store.put(text, id);
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      for (const id of keys.result) if (!keep.has(id)) store.delete(id);
    };
  }

  const aborted = (tx, problem) => {
    if (problem) return problem;
    // 手機空間不夠（K13）。
    if (tx.error?.name === 'QuotaExceededError') return new Error('手機空間不夠，沒有儲存。請刪掉一些照片或其他檔案再試一次。');
    return tx.error ?? new Error('資料庫取消了這次儲存。');
  };

  // 在同一個交易裡讀取、檢查和寫入。change 傳回 undefined 就不寫入。
  // added：這次要一起存的新照片（照片代號 → 照片文字）。
  async function update(change, added = {}) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE, PHOTOS], 'readwrite', { durability: 'strict' });
      const store = tx.objectStore(STORE);
      let result;
      let problem = null;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(aborted(tx, problem));
      const request = store.get(KEY);
      request.onsuccess = () => {
        try {
          const next = change(request.result);
          result = next ?? request.result;
          if (next !== undefined) {
            store.put(next, KEY);
            syncPhotos(tx, next, added);
          }
        } catch (error) {
          problem = error;
          tx.abort();
        }
      };
    });
  }

  // 讀照片。ids 沒給時讀全部。找不到的照片不會出現在結果裡。
  async function readPhotos(ids) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTOS, 'readonly');
      const store = tx.objectStore(PHOTOS);
      const found = {};
      tx.oncomplete = () => resolve(found);
      tx.onabort = () => reject(tx.error ?? new Error('讀不到照片。'));
      for (const id of ids ?? []) {
        const one = store.get(id);
        one.onsuccess = () => { if (typeof one.result === 'string') found[id] = one.result; };
      }
    });
  }

  function checked(raw) {
    const problem = C.checkState(raw);
    if (problem) throw new DataProblem(problem, raw);
    return raw;
  }

  // 取代全部資料（還原或清除）。舊資料轉換失敗時，資料庫還停在舊版本，一般的寫入每次都會再轉換一次而失敗。
  // 這時改在升級的同一個交易裡直接寫入新資料；寫入失敗就整個取消，舊資料不變（第二輪審查）。
  async function replaceAll(next, photos = {}) {
    try {
      await open();
    } catch (error) {
      if (!(error instanceof DataProblem)) throw error;
      replacing = { state: next, photos };
      try {
        await open();
      } finally {
        replacing = null;
      }
      return next;
    }
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE, PHOTOS], 'readwrite', { durability: 'strict' });
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(aborted(tx, null));
      writeAll(tx, { state: next, photos });
    });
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
    commit: (op, time, photos) => update((raw) => C.apply(checked(raw), op, time), photos).then(announce),
    readPhotos,
    // 還原和清除會取代全部資料，畫面必須先取得使用者確認。
    restore: async (backup) => {
      // 寫入前再檢查一次，避免換成打不開的資料。
      const next = C.restored(backup, newEpoch());
      const problem = C.checkState(next);
      if (problem) throw new C.RuleError(`備份檔有問題，無法還原：${problem}。`);
      return announce(await replaceAll(next, backup.photos ?? {}));
    },
    clear: async () => announce(await replaceAll(C.emptyState(newEpoch()), {})),
    markExported: (info) => update((raw) => C.markExported(checked(raw), info)).then(announce),
    onChange: (action) => channel.addEventListener('message', action),
  };
})();
