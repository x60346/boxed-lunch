'use strict';
// 這個 app 專用的原創圖案。每個圖案都有名稱、格子底色和 SVG。
// eslint-disable-next-line no-unused-vars
const BentoIcons = (() => {
  const ink = 'stroke="#55463b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const svg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;
  const art = {
    rice: ['飯', '#f4efe3', `
      <path d="M12 46c-5-9 5-31 20-34 15 3 25 25 20 34-3 5-37 5-40 0z" fill="#fffdf7" ${ink}/>
      <path d="M24 37h16v13H24z" fill="#48574a" ${ink}/>
      <path d="M26 24l3-2M35 21l3 2M31 29l3-1" fill="none" stroke="#cfc4ae" stroke-width="2" stroke-linecap="round"/>`],
    noodle: ['麵', '#f6e7c6', `
      <path d="M10 33h44c0 12-9 20-22 20S10 45 10 33z" fill="#b8674f" ${ink}/>
      <path d="M14 33c0-8 6-8 6 0 0-12 8-12 8 0 0-14 8-14 8 0 0-12 8-12 8 0 0-8 6-8 6 0" fill="#f3d58d" ${ink}/>
      <path d="M36 8l-4 21M45 9l-9 20" fill="none" ${ink}/>
      <path d="M17 42c5 5 25 5 30 0" fill="none" stroke="#f1d9c3" stroke-width="2" stroke-linecap="round"/>`],
    greens: ['青菜', '#dfe8cf', `
      <path d="M32 54c-14-2-23-12-20-25 4 0 6 1 8 3 0-9 5-17 12-21 7 4 12 12 12 21 2-2 4-3 8-3 3 13-6 23-20 25z" fill="#9dba72" ${ink}/>
      <path d="M32 52V24M32 42l-10-8M32 42l10-8M32 33l-6-6M32 33l6-6" fill="none" stroke="#f3f6e4" stroke-width="2.5" stroke-linecap="round"/>`],
    mushroom: ['菇類', '#eadfce', `
      <path d="M25 35h14c-1 7 0 12 3 17-6 3-14 3-20 0 3-5 4-10 3-17z" fill="#fbf4e6" ${ink}/>
      <path d="M9 34c1-14 11-22 23-22s22 8 23 22c-12 5-34 5-46 0z" fill="#a5795a" ${ink}/>
      <path d="M22 24l5-3M36 20l5 4M30 29h5" fill="none" stroke="#ead2b5" stroke-width="3" stroke-linecap="round"/>`],
    meat: ['肉', '#f0d8cf', `
      <path d="M11 37c-3-13 8-24 22-23 13 0 22 9 20 19-2 11-12 9-18 13-8 6-21 3-24-9z" fill="#c9705f" ${ink}/>
      <path d="M17 36c-1-9 6-16 16-16 8 0 14 5 13 11-1 7-9 5-15 9-6 3-13 2-14-4z" fill="#e6a493"/>
      <ellipse cx="29" cy="30" rx="5" ry="4" fill="#fff7ec" ${ink}/>`],
    chicken: ['雞肉', '#f3e0c0', `
      <path d="M40 12c10 2 15 13 10 22-4 8-13 8-19 11l-6-6c3-6 1-14 5-21 2-4 6-7 10-6z" fill="#d79a57" ${ink}/>
      <path d="M25 39l6 6-9 8c1 4-5 5-6 1-4-1-3-7 1-6z" fill="#fff9ee" ${ink}/>
      <path d="M39 19c5 1 8 5 7 10" fill="none" stroke="#f5d29d" stroke-width="3" stroke-linecap="round"/>`],
    fish: ['魚', '#d8e4e6', `
      <path d="M8 33c9-15 27-18 40-5l9-8c-1 8-1 17 0 25l-9-8C35 49 17 47 8 33z" fill="#86a9b5" ${ink}/>
      <path d="M14 36c9 7 20 7 30-1" fill="none" stroke="#e7f0ef" stroke-width="3" stroke-linecap="round"/>
      <circle cx="19" cy="30" r="2.5" fill="#3f3833"/>
      <path d="M28 24c3 5 3 11 0 17" fill="none" ${ink}/>`],
    shrimp: ['蝦', '#f6ddd0', `
      <path d="M45 17C30 8 12 17 12 33c0 13 11 20 23 18l8 5 1-8 8-3-9-4c-10 2-18-1-18-8 0-8 11-11 21-6 4-3 4-7-1-10z" fill="#e58e6d" ${ink}/>
      <path d="M33 14l-1 12M20 20l7 9M13 35l12-1M22 48l6-9" fill="none" stroke="#fbe1cf" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="42" cy="21" r="2" fill="#3f3833"/>
      <path d="M46 17c4-5 7-6 11-6M47 20c4-2 7-2 10 0" fill="none" ${ink}/>`],
    egg: ['蛋', '#fbeec4', `
      <path d="M12 38c-5-9 4-15 10-18 5-9 18-9 23-1 9 2 12 12 7 19-1 10-12 15-20 12-9 4-18-3-20-12z" fill="#fffdf6" ${ink}/>
      <circle cx="33" cy="33" r="10" fill="#f0b541" ${ink}/>
      <path d="M28 31c1-3 3-4 6-4" fill="none" stroke="#fff2c2" stroke-width="3" stroke-linecap="round"/>`],
    tofu: ['豆腐', '#ece7da', `
      <path d="M10 25l22-10 22 10-22 10z" fill="#fffef8" ${ink}/>
      <path d="M10 25v18l22 11V35z" fill="#f3ecdb" ${ink}/>
      <path d="M54 25v18L32 54V35z" fill="#e5dcc7" ${ink}/>
      <path d="M28 24l3-2M35 26l3-2M31 28h3" fill="none" stroke="#7f9f5b" stroke-width="3" stroke-linecap="round"/>`],
    fruit: ['水果', '#f4d9d3', `
      <path d="M32 21c8-6 21-1 20 13-1 12-10 21-20 17-10 4-19-5-20-17-1-14 12-19 20-13z" fill="#cd5f52" ${ink}/>
      <path d="M32 21c0-5 1-8 4-11" fill="none" ${ink}/>
      <path d="M35 15c4-6 10-6 14-3-3 6-9 7-14 3z" fill="#94af68" ${ink}/>
      <path d="M19 30c1-4 3-5 6-6" fill="none" stroke="#f4b6a8" stroke-width="3" stroke-linecap="round"/>`],
    carrot: ['紅蘿蔔', '#f8dfc2', `
      <path d="M38 20c7 1 9 8 5 13C36 42 25 50 12 54c3-13 10-25 19-32 2-2 5-3 7-2z" fill="#e48b45" ${ink}/>
      <path d="M40 22c-2-7 0-11 4-14 1 4 1 7 0 10 4-3 8-3 12-1-3 5-8 8-14 8z" fill="#8fae64" ${ink}/>
      <path d="M31 29l5 4M24 37l4 3M20 44l3 2" fill="none" stroke="#f8c38d" stroke-width="2.5" stroke-linecap="round"/>`],
    tomato: ['番茄', '#f7dad2', `
      <path d="M32 18c13-6 23 3 22 15-1 13-10 20-22 20s-21-7-22-20c-1-12 9-21 22-15z" fill="#d9604c" ${ink}/>
      <path d="M32 19l-11-3 8-1 1-6 5 6 9-1-7 5 2 7z" fill="#7f9f5b" ${ink}/>
      <path d="M17 33c0-4 1-6 4-8" fill="none" stroke="#f6b09d" stroke-width="3" stroke-linecap="round"/>`],
    pumpkin: ['南瓜', '#f7e2b5', `
      <path d="M32 20c17-6 25 4 24 16-1 11-11 17-24 16C19 53 9 47 8 36 7 24 15 14 32 20z" fill="#e2a03f" ${ink}/>
      <path d="M32 20c-9 5-9 27 0 32 9-5 9-27 0-32zM20 20c-6 8-6 22 1 30M44 20c6 8 6 22-1 30" fill="none" ${ink}/>
      <path d="M30 19c-1-4 0-7 4-10l4 3c-3 2-3 4-3 7z" fill="#7f9058" ${ink}/>`],
    beans: ['豆類', '#e2e8c8', `
      <path d="M8 43c3-18 22-32 45-31 4 0 4 4 1 6-3 20-21 34-41 31-4 0-5-3-5-6z" fill="#a9c176" ${ink}/>
      <circle cx="21" cy="40" r="5.5" fill="#d4e2a3" ${ink}/>
      <circle cx="32" cy="32" r="5.5" fill="#d4e2a3" ${ink}/>
      <circle cx="42" cy="23" r="5" fill="#d4e2a3" ${ink}/>`],
    seaweed: ['海帶', '#d5dfd6', `
      <path d="M20 54c-9-9 5-14-1-23-5-8 1-15 5-19 1 8 8 12 5 21-2 8 4 13-1 21z" fill="#5f7d68" ${ink}/>
      <path d="M36 54c-7-11 5-16 1-26-3-7 3-13 8-17 0 9 7 13 4 22-3 8 2 13-4 21z" fill="#7d9a7c" ${ink}/>
      <path d="M24 24c-1 10 2 18 0 26M42 23c0 10-1 18-1 27" fill="none" stroke="#c7d7bd" stroke-width="2" stroke-linecap="round"/>`],
  };
  const parser = new DOMParser();
  return {
    label: (key) => art[key]?.[0] ?? '',
    color: (key) => art[key]?.[1] ?? '#eee',
    // 每次都建立新的圖，內容只來自上面的固定圖案。
    draw(key) {
      const root = parser.parseFromString(svg(art[key]?.[2] ?? ''), 'text/html').body.firstElementChild;
      return document.importNode(root, true);
    },
    keys: Object.keys(art),
  };
})();
