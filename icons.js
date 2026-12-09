'use strict';
// 新圖案（示意圖 K）：材料、菜色、做好的菜的保鮮盒。全部是原創的 SVG，有色鉛筆筆觸。
// 之後改 app 時，直接搬進 site/icons.js；筆觸用的 3 個 pattern（pencil、warm、pale）整頁只放一次。
// eslint-disable-next-line no-unused-vars
const KArt = (() => {
  // 一個色塊：底色＋斜線筆觸＋稍微錯開再描一次的外框。
  const P = (d, fill, hatch = 'pencil') => `<path d="${d}" fill="${fill}"/>`
    + (hatch ? `<path class="hatch" d="${d}" fill="url(#${hatch})" stroke="none"/>` : '')
    + `<path class="again" d="${d}" fill="none" transform="translate(.8 -.6)"/>`;
  const O = (d) => `<path d="${d}" fill="none"/>`; // 只有線
  const C = (cx, cy, r, fill, hatch = 'pencil') => P(`M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, fill, hatch);
  const E = (cx, cy, rx, ry, fill, hatch = 'pencil') => P(`M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`, fill, hatch);
  const G = (stroke, ...parts) => `<g stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`;
  const W = (d, color = '#fff', width = 2.4) => `<g stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"><path d="${d}"/></g>`;

  const defs = () => {
    const lines = 'M2 1.5q12-.8 23 .2M31 1.2q6 .5 11 0M9 5.2q14 .9 30-.1M1 9q8-.7 15 .1M22 8.8q10 .8 21-.1M6 12.6q15-.9 27 .2M38 12.5h5M2 16.3q9 .6 18-.1M26 16.2q8-.6 15 .1';
    const few = 'M12 3.3q9 .6 19 0M3 7.1q7-.5 13 .1M27 10.8q8 .6 15-.1M8 14.5q10-.6 18 .1';
    const pat = (id, a, oa, b, ob) => `<pattern id="${id}" width="46" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-58)"><g fill="none" stroke-linecap="round">`
      + `<path stroke="${a}" stroke-opacity="${oa}" stroke-width="1" d="${lines}"/><path stroke="${b}" stroke-opacity="${ob}" stroke-width=".9" d="${few}"/></g></pattern>`;
    return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${pat('pencil', '#fff', 0.62, '#5a4632', 0.16)}${pat('pale', '#527b9a', 0.2, '#527b9a', 0.12)}${pat('warm', '#a8946a', 0.24, '#a8946a', 0.16)}</defs></svg>`;
  };

  // ── 容器（材料，畫布 120×84，底部對齊 y=80）──
  const box = {
    // 夾鏈袋：淡藍透明，上面一條封口
    bag: (food) => G('#8ba8ba', P('M21 10c26 3 52-2 78 1 3 23 4 46 3 69-28 2-56 2-84 0-1-24 0-47 3-70z', '#e6eff4', 'pale')) + food
      + G('#5c87a5', O('M22 18c26 2 51-1 77 0')) + W('M28 28c-2 11-2 20-2 30'),
    // 保麗龍托盤加保鮮膜
    tray: (food) => G('#93adbd', P('M10 64c33-3 67-3 100 0l-6 14c-29 2-59 2-88 0z', '#f4f7f8', 'pale')) + food
      + G('#b9cfdb', O('M11 64c1-20 19-34 49-35 30 1 48 15 49 35')) + W('M24 44c6-6 14-9 22-10', '#ffffff', 2),
    // 藍色籃子，有網格
    basket: (food) => G('#4f7898', P('M12 52c6-6 90-6 96 0z', '#6f93b0', null)) + food + G('#4f7898', P('M12 52h96l-8 27H20z', '#9fbfd6', 'pale'),
      O('M24 58l4 19M40 58l2 20M56 58v20M72 58l-1 20M88 58l-3 19M17 64h86M19 71h82')),
    // 透明盒，盒蓋在上面
    pack: (food) => G('#8ba8ba', P('M16 40h88l-4 39H20z', '#eef4f7', 'pale')) + food
      + G('#8ba8ba', P('M12 33h96v8H12z', '#dce8ef', null)) + W('M24 47v24', '#ffffff', 2.2),
    // 紙袋（米）
    sack: (food) => G('#a88a5c', P('M28 16l64-1 5 64H23z', '#e9d8b4', 'warm'), O('M28 16l4 8h56l4-9M34 24l-3 55M86 24l3 55')) + food,
    // 蛋盒：淺灰色紙漿，露出蛋
    carton: (food) => G('#8a8270', P('M8 50c1-8 3-14 6-17h92c3 3 5 9 6 17l-4 29H12z', '#cfc8b8', 'warm')) + food
      + G('#8a8270', O('M12 60h96M26 60l2 18M44 60v19M62 60v19M80 60v19M96 60l-2 18')),
  };

  // 堅果（照常見插畫）：帶殼核桃（中間一條縫、皺紋）、帶殼花生（8 字形、網紋）、杏仁（直紋）、腰果（彎月）、開口的開心果
  const at = (x, y, r, body) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')">' + body + '</g>';
  const nut = {
    walnut: (x, y) => at(x, y, 0, G('#7a5230', P('M-9 1c-1-6 4-10 9-10s10 4 9 10c-1 6-5 9-9 9s-8-3-9-9z', '#c9965e', 'warm'))
      + G('#8a5a30', O('M0 -9c-2 6 2 12 0 19M-6 -4c2 1 2 3 1 5M5 -5c-2 2-1 4 1 6M-5 5c2 0 3 1 3 3M5 4c-1 1-1 3 0 4'))),
    peanut: (x, y, r) => at(x, y, r, G('#a8804a', P('M-11 0c0-4 3-6 6-6 2 0 3 1 5 1s3-1 5-1c3 0 6 2 6 6s-3 6-6 6c-2 0-3-1-5-1s-3 1-5 1c-3 0-6-2-6-6z', '#ecd09a', 'warm'))
      + '<g stroke="#c4a06a" stroke-width="1" fill="none" stroke-linecap="round"><path d="M-8 -3.5v7M-4 -4.5v9M4 -4.5v9M8 -3.5v7M-10 0h20"/></g>'),
    almond: (x, y, r) => at(x, y, r, G('#7a4422', P('M0 -9c5 3 7 8 5 12-1 3-3 4-5 4s-4-1-5-4c-2-4 0-9 5-12z', '#b8743e', null))
      + '<g stroke="#8a5028" stroke-width="1" fill="none" stroke-linecap="round"><path d="M-2 -4c-1 3-1 6 0 9M2 -4c1 3 1 6 0 9M0 -6v12"/></g>'),
    cashew: (x, y, r) => at(x, y, r, G('#b89a62', P('M-8 -6c-4 7-1 14 7 14s12-4 11-10c-4 3-8 3-11 0-1-3-1-5-7-4z', '#f2dfb4', 'warm'))),
    pistachio: (x, y, r) => at(x, y, r, G('#a8946a', P('M-7 1c0-5 3-9 7-9s7 4 7 9-3 7-7 7-7-2-7-7z', '#ecdfc2', 'warm'))
      + G('#5f7a34', E(0, 0, 3.6, 5.4, '#9cc060', null)) + '<path d="M-2 -3c1-1 2-1 3 0" stroke="#8a4a6a" stroke-width="1.2" fill="none" stroke-linecap="round"/>'),
  };

  // ── 材料：每種材料一個容器加食物 ──
  const material = {
    v_leafy: ['', box.bag(G('#5f8248', P('M22 74c0-26 17-44 39-44s39 18 39 44z', '#9cc27e'))
      + G('#a8b98e', P('M29 74c0-21 14-37 32-37s32 16 32 37z', '#f0f5dc', 'warm'), O('M36 74c0-6 2-10 4-14 2 2 2 4 4 5 1-6 4-12 8-15 1 3 3 5 5 5 2-3 5-5 8-5 1 3 3 5 5 5 4 3 7 9 8 15 2-1 2-3 4-5 2 4 4 8 4 14M46 74c0-5 2-9 5-12 1 2 2 3 4 3 1-4 4-7 7-7 2 2 3 4 4 4 3 3 5 7 5 12'))
      + G('#8aa36a', P('M57 74c0-5 2-8 4-8s4 3 4 8z', '#d6e6b0', null))
      + '<g transform="rotate(-10 74 70)">' + G('#6e8c4c', P('M54 70c4-4 10-5 14-3-4 2-9 5-14 3z', '#9cbf72', null))
      + G('#c9a23a', P('M60 70c0-3 2-5 5-5h20c5 0 8 3 10 5-2 2-5 5-10 5H65c-3 0-5-2-5-5z', '#f6df8e', 'warm'))
      + G('#c99a2a', [[68, 68], [74, 68], [80, 68], [86, 68], [71, 72], [77, 72], [83, 72]].map(([x, y]) => C(x, y, 1.3, '#e8c060', null)).join('')) + '</g>')],
    v_roots: ['', box.basket('<g transform="translate(0 -5)">' + G('#c06a34', P('M28 66c8-16 20-30 36-41 3-2 6 1 4 4-8 16-20 30-33 41z', '#ea8a4a'), O('M40 52l4 3M50 41l4 3'))
      + G('#6e8c4c', O('M67 25c2-6 6-9 10-10M67 25c5-3 9-3 13-1'))
      + G('#a2814f', E(88, 52, 16, 13, '#dcbc7e', 'warm'), O('M83 47l1 1M94 52l1 1'))
      + G('#7f3346', P('M30 56c6-10 16-15 28-15s21 5 25 12c-6 7-16 11-28 11-10 0-19-3-25-8z', '#a8445e'), O('M46 48c4-1 9-1 13 0')) + '</g>')],
    v_fruitveg: ['', box.pack(G('#b8433a', C(34, 64, 13, '#e2574a')) + W('M27 59c1-3 3-5 6-6', '#ffd7cc', 2.2) + G('#4f7a3a', O('M29 51l5 2 5-2M34 53v-4'))
      + G('#4f7a3a', P('M50 77c-6-8-4-20 4-24 4-2 8-1 11 1 4-3 9-3 12 1 7 7 5 17 0 22-9 3-19 3-27 0z', '#6ea150'), O('M65 55c-1 8-1 15 1 21M65 53c0-4 1-6 3-7'))
      + G('#5c3f6e', P('M84 78c-5-8-3-21 6-27 4-2 8 0 8 4-1 10-4 18-10 23z', '#7a5a96')) + G('#5f8a45', P('M90 52c1-3 4-5 8-4l-1 4c-2 0-4 0-5 1z', '#86b062', null)))],
    v_mushroom: ['', G('#a8a08c', P('M10 66c0-6 22-10 50-10s50 4 50 10-22 11-50 11-50-5-50-11z', '#f4efe2', 'warm'))
      + '<g fill="none" stroke-linecap="round"><path stroke="#b8ab8e" stroke-width="3.6" d="M74 68c8-1 16-3 24-6M74 65c8-2 16-5 23-9M75 71c8 0 16-1 24-3"/><path stroke="#fbf6ea" stroke-width="2" d="M74 68c8-1 16-3 24-6M74 65c8-2 16-5 23-9M75 71c8 0 16-1 24-3"/></g>'
      + G('#b8ab8e', C(98, 62, 2.6, '#f6f0e2', null), C(97, 56, 2.6, '#f6f0e2', null), C(99, 68, 2.6, '#f6f0e2', null))
      + G('#b3a47e', P('M50 68c-2-8-2-18 0-25h10c2 7 2 17 0 25z', '#f8f2e4', 'warm')) + G('#7a5a3c', P('M46 45c0-6 6-10 9-10s9 4 9 10c-6 2-12 2-18 0z', '#b8916c'))
      + G('#a8946a', P('M26 68c0-3 1-6 2-8h7c1 2 2 5 2 8z', '#f1e6d2', 'warm')) + G('#5e3f26', P('M12 61c0-10 9-17 20-17s20 7 20 17c-6 2-34 2-40 0z', '#8a5f3e'))
      + W('M24 51l3 2M36 49l-1 3M30 55l1 2', '#ead7bf', 1.8)],
    v_meat: ['', box.tray(G('#8f3a30', P('M18 62c-2-12 8-22 26-24 18-2 40 0 52 8 6 4 6 12 2 16z', '#cc5a50'))
      + '<path d="M22 54c6-10 26-15 48-12 10 2 18 5 22 9" fill="none" stroke="#fbeee6" stroke-width="4" stroke-linecap="round"/>'
      + W('M36 58c8-3 16-3 24-1M58 52c6-1 12 0 16 2', '#f0a89c', 1.8))],
    v_poultry: ['', box.tray([[36, 53, -30], [70, 52, 8]].map(([x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(1.12)">'
        + '<path d="M8 1l16 3" stroke="#b8ab8e" stroke-width="5.6" stroke-linecap="round"/><path d="M8 1l16 3" stroke="#fbf6ea" stroke-width="3.6" stroke-linecap="round"/>'
        + G('#b8ab8e', C(25, 2, 2.8, '#fbf6ea', null), C(24, 7, 2.8, '#fbf6ea', null))
        + G('#c08a76', P('M12 1c-3 6-10 10-18 9-8-1-12-6-11-11 1-6 8-10 16-9 6 1 11 5 13 11z', '#f3cdb8'))
        + W('M-10 -4c3-3 7-4 11-3', '#fbe8de', 1.8) + G('#d8a892', O('M-4 3l1 1M2 -2l1 1M-8 1l1 1')) + '</g>').join('')
      + G('#93adbd', P('M10 64c33-3 67-3 100 0l-6 14c-29 2-59 2-88 0z', '#f4f7f8', 'pale')))],
    v_seafood: ['', box.tray('<g transform="translate(2 12) scale(.74)">' + G('#5f7f96', P('M16 54c14-12 40-16 62-10l14-8c2 8 2 16 0 24l-14-6c-22 8-48 6-62 0z', '#a9bfcf'),
      O('M30 56c10 3 24 3 36 0M70 46c2 4 2 10 0 14')) + G('#2f4a5e', C(28, 51, 2, '#2f4a5e', null)) + W('M36 48c8-2 18-2 26 0', '#e4eef4', 2.2) + '</g>'
      + '<g transform="translate(70 40) scale(.8) translate(-76 -40)">' + G('#c0653f', P('M76 62c-6-14 6-24 18-20 10 4 10 14 4 20l-6-5c3-3 3-7-1-8-6-2-10 4-7 10z', '#ef9a6c'), O('M80 48l4 3M88 44l1 4M96 48l-3 3'), P('M76 62l-5 3 2-7z', '#e8624f', null)) + '</g>')],
    v_sausage: ['', box.pack(G('#7a2a22', P('M27 58c14-11 38-14 58-9 5 2 5 9 0 10-19-4-37-1-52 7-5 2-9-3-6-8z', '#a8392e'), O('M27 58l-3-1M86 50l3-2'))
      + W('M36 54c10-5 22-7 34-6', '#e88a7e', 1.6) + G('#f2c4b8', C(42, 55, 1.2, '#f6d4ca', null), C(55, 51, 1.2, '#f6d4ca', null), C(68, 50, 1.2, '#f6d4ca', null))
      + G('#a8763a', P('M70 70c0-4 3-6 7-6h14c4 0 6 2 6 6s-2 6-6 6H77c-4 0-7-2-7-6z', '#dfae64', 'warm'))
      + G('#a8a08c', C(34, 69, 7, '#f6f1e4', 'warm'), C(49, 70, 7, '#f6f1e4', 'warm'), C(62, 71, 6, '#f6f1e4', 'warm')) + W('M30 66c1-2 3-3 5-3M45 67c1-2 3-3 5-3', '#ffffff', 1.8))],
    egg: ['雞蛋', box.carton(G('#c9b48a', E(34, 42, 9, 11, '#fbf2e2'), E(60, 42, 9, 11, '#f6e8cc'), E(86, 42, 9, 11, '#fbf2e2'))
      + G('#8a8270', P('M22 46c0 8 4 12 12 12s12-4 12-12z', '#cfc8b8', 'warm'), P('M48 46c0 8 4 12 12 12s12-4 12-12z', '#cfc8b8', 'warm'), P('M74 46c0 8 4 12 12 12s12-4 12-12z', '#cfc8b8', 'warm')))],
    v_tofu: ['', box.pack(G('#b3a47e', P('M32 56h48v22H32z', '#fbf6e6', 'warm'), P('M32 56l8-8h48l-8 8z', '#fffdf4', null), P('M80 56l8-8v22l-8 8z', '#e8dfc4', null)))],
    beans: ['豆類', box.bag([4, 3, 2, 1, 0].flatMap((r) => { const hw = 30 - r * 6.5; const out = []; for (let x = 60 - hw + (r % 2) * 3.5; x <= 60 + hw; x += 7) out.push([x, 75 - r * 4, (Math.round(x) + r) % 3]); return out; })
      .map(([x, y, t]) => G(['#b8902e', '#1e1a18', '#6e1e1a'][t], E(x, y, 4, 3.2, ['#ecc870', '#3a3530', '#a8322e'][t], null))
        + '<circle cx="' + (x - 1.3) + '" cy="' + (y - 1.1) + '" r=".8" fill="#ffffff" opacity=".7"/>').join('')
      + [[48, 56, -18], [72, 56, 18]].map(([x, y, r]) => at(x, y, r,
        G('#4f7a34', P('M-16 0c2-5 9-7 16-6 7-1 13 1 16 6-3 4-10 6-16 5-7 1-13-1-16-5z', '#7ab056'))
        + G('#5f8a3e', C(-8, 0, 3.4, '#a4cc78', null), C(0, -.5, 3.6, '#a4cc78', null), C(8, 0, 3.4, '#a4cc78', null)))).join(''))],
    v_nuts: ['', box.bag(G('#a88a5c', P('M26 78c-2-20 6-34 34-36 28 2 36 16 34 36z', '#e9d8b4', 'warm'))
      + '<g transform="translate(60 60) scale(.78) translate(-60 -60)">'
      + nut.walnut(46, 52) + nut.peanut(72, 54, -12) + nut.almond(60, 62, 60) + nut.cashew(36, 68, 20) + nut.pistachio(56, 72, -10) + nut.almond(84, 68, -40) + nut.walnut(74, 72) + '</g>')],
    v_dairy: ['', G('#7f9aac', P('M60 34l10-6v44l-10 6z', '#dce8ef', 'pale'), P('M60 34l10-6-6-10-10 4z', '#cfdfe9', null))
      + G('#7f9aac', P('M30 78V34h30v44z', '#f8fbfd', 'pale'), P('M30 34l6-12h18l6 12z', '#eef4f7', null), P('M36 22v-5h18v5z', '#eef4f7', null))
      + G('#3f6b8a', P('M30 46h30v12H30z', '#6f98b8', null)) + W('M38 50c3-2 6-2 9 0s6 2 8 0', '#ffffff', 1.8) + W('M35 62v12', '#ffffff', 2)
      + G('#b88a2a', P('M66 78V62l38-6v22z', '#f6d466', 'warm'), P('M66 62l14-8 24 2-38 6z', '#fbe58e', null))
      + G('#d0a03a', E(76, 70, 3, 2.6, '#e2b13e', null), E(90, 66, 2.4, 2, '#e2b13e', null), E(96, 73, 2, 1.8, '#e2b13e', null), E(84, 59, 2.4, 1, '#e2b13e', null))],
    v_staple: ['', '<g transform="translate(2 21) scale(.74)">' + box.sack(G('#cfc3a8', P('M38 30c8-6 36-6 44 0', '#fbf8ef', null))
      + G('#a88a5c', P('M40 40h40v24H40z', '#fbf8ef', null)) + G('#c9bea6', O('M47 47l3 4M56 45l1 5M64 47l-3 4M72 46l2 4M51 56l3-3M60 55l2 4M69 56l-3 3'))) + '</g>'
      + [62, 67, 72].map((y) => '<path d="M62 ' + y + 'c5-5 9 3 14-2s9 3 14-2 9 3 14-2" fill="none" stroke="#a87a2c" stroke-width="4.6" stroke-linecap="round"/><path d="M62 ' + y + 'c5-5 9 3 14-2s9 3 14-2 9 3 14-2" fill="none" stroke="#f3d58d" stroke-width="2.4" stroke-linecap="round"/>').join('')],
    v_fruit: ['', box.basket('<g transform="translate(0 5)">' + G('#c79a2a', P('M22 52c2-16 12-28 30-30 4 0 6 2 4 4-12 4-18 14-20 26z', '#f2cb68', 'warm'), P('M34 52c2-12 10-22 24-24 3 0 5 2 3 4-9 3-14 11-15 20z', '#f6d77c', 'warm')) + '</g>'
      + '<g transform="translate(-36 -11) scale(1.3)">' + G('#3f6334', P('M80 55c-4-10 0-23 11-25 11 2 15 15 11 25z', '#4f7a3a', null))
      + G('#8aa35a', P('M83.5 54c-3-8 0-19 7.5-21 8 2 11 13 7.5 21z', '#d6e8a0', null)) + G('#6e4a2a', C(91, 45, 5, '#9a6a3a', null)) + '</g>')],
    v_other: ['', G('#a8a08c', O('M36 79h48'))
      + G('#3a2418', P('M48 78V46c0-4 3-7 6-9V27h12v10c3 2 6 5 6 9v32z', '#5a3a26')) + G('#a88a5c', P('M48 52h24v16H48z', '#f3e6c4', null))
      + G('#8f2f28', P('M53 18h14v9H53z', '#c4473a', null)) + W('M52 44v4', '#c9a88a', 2)],
  };

  // ── 菜色：用料理手法畫，畫布 96×64；盤子不畫，菜直接放在格子裡 ──
  const dish = {
    rice: ['白飯', G('#c9bea6', P('M14 52c-2-16 14-30 34-30s36 14 34 30c-18 6-50 6-68 0z', '#fffdf7', null))
      + '<g fill="#fffefa" stroke="#d8ccb0" stroke-width=".8">' + [[26, 44, 20], [32, 38, -30], [38, 46, 60], [42, 32, 10], [46, 40, -50], [50, 47, 30], [54, 34, 70], [58, 42, -20], [62, 48, 50], [64, 36, -60], [68, 44, 15], [34, 50, -10], [44, 52, 40], [56, 52, -40], [72, 50, 25], [24, 50, 70], [50, 27, -15], [38, 28, 45]]
        .map(([x, y, r]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="1.6" ry="3.2" transform="rotate(' + r + ' ' + x + ' ' + y + ')"/>').join('') + '</g>'
      + '<g fill="#2e2620"><ellipse cx="48" cy="36" rx=".9" ry="1.5" transform="rotate(30 48 36)"/><ellipse cx="60" cy="40" rx=".9" ry="1.5" transform="rotate(-40 60 40)"/><ellipse cx="40" cy="42" rx=".9" ry="1.5"/></g>'],
    noodle: ['炒麵', G('#8a5a1e', P('M10 54c0-6 4-10 8-12 0-6 6-10 12-10 4-5 12-6 18-4 6-4 14-3 18 2 8 0 14 6 12 12 4 3 5 8 4 12-24 4-52 4-72 0z', '#d9a24e', 'warm'))
      + '<g fill="none" stroke="#9a6420" stroke-width="1.6" stroke-linecap="round"><path d="M14 52c4-8 10-2 14-8s10 2 14-6 10 0 14-6 10 4 12-2M14 46c6-4 8 4 14-2s10 2 14-4 10 4 16-2 8 4 14 0M22 38c4-4 8 2 12-2s8 2 12-3 8 2 12-1 6 2 8 1M30 52c6-4 10 2 16-2s10 2 16-2 8 2 10 0"/></g>'
      + '<g fill="none" stroke="#f6d896" stroke-width="1" stroke-linecap="round"><path d="M18 48c5-3 8 2 12-2M40 42c5-3 8 2 12-2M58 48c4-3 8 1 12-2M30 36c4-2 7 1 10-1"/></g>'
      + G('#5f8248', P('M28 44c3-4 9-4 12 0-3 3-9 3-12 0z', '#9cc97a', null), P('M56 40c3-4 9-4 12 0-3 3-9 3-12 0z', '#9cc97a', null))
      + '<g stroke="#e0782e" stroke-width="2" stroke-linecap="round"><path d="M44 48l7-2M20 42l5 1M64 50l5-2"/></g>'],
    v_greens: ['', G('#5f8248', P('M8 54c0-8 8-14 18-14 4-6 12-8 18-4 6-4 16-4 22 2 8-1 16 4 18 12 1 3-1 5-4 6-24 3-50 3-70 0-2-1-2-1-2-2z', '#9cc97a'))
      + G('#6f8f4a', P('M12 52c2-8 10-12 18-10-2 6-10 10-18 10z', '#86b062'), P('M28 44c4-8 14-12 22-8-4 6-12 9-22 8z', '#cfe3a8'), P('M52 44c4-8 14-10 22-6-4 6-14 8-22 6z', '#b8d690'),
        P('M34 54c4-6 12-8 20-6-4 5-12 7-20 6z', '#d8eab8'), P('M60 54c4-5 10-6 16-4-3 4-10 5-16 4z', '#86b062'), P('M18 42c4-6 10-8 16-6-3 5-9 7-16 6z', '#a9cf86'), P('M44 36c4-4 10-5 14-3-3 4-8 5-14 3z', '#a9cf86'))
      + W('M16 50c4-3 8-5 12-6M32 42c5-3 10-5 16-5M56 42c5-2 10-3 15-2M38 52c4-2 9-3 14-3M22 40c4-2 8-3 12-3M47 35c3-1 6-2 9-1', '#f2f8e6', 1.4)
      + '<g stroke="#e0782e" stroke-width="1.8" stroke-linecap="round"><path d="M46 46l6-2M26 50l5 1M66 48l4-1"/></g>'],
    v_sprouts: ['', G('#b9b08a', P('M10 56c2-10 12-17 26-19 8-6 22-6 30 0 12 2 20 9 20 19-24 4-52 4-76 0z', '#f4efd6', 'warm'))
      + '<g fill="none" stroke-linecap="round">'
      + ['M14 52c6-5 12-8 20-9', 'M24 54c8-3 15-9 21-14', 'M40 52c6-6 14-9 22-10', 'M56 54c6-4 12-9 18-12', 'M30 46c8 0 15 2 22 6', 'M62 47c6 1 11 4 15 8',
        'M20 46c4-4 8-6 14-7', 'M46 47c-4-4-8-6-14-6', 'M48 55c6-2 14-2 22 0', 'M18 56c6-2 12-2 18-1']
        .map((d) => '<path d="' + d + '" stroke="#c4b88e" stroke-width="3.8"/><path d="' + d + '" stroke="#fffdf2" stroke-width="2"/>').join('') + '</g>'
      + '<g stroke-linecap="round" fill="none"><path d="M22 50c8-2 16-6 22-10M50 46c8-2 16-2 22 2" stroke="#4f8a34" stroke-width="2.2"/><path d="M28 54c6 0 12-2 16-4M58 50c6-2 10-4 14-8" stroke="#e8823a" stroke-width="2.2"/></g>'
      + G('#c9a23a', ...[[34, 43], [45, 40], [62, 42], [74, 42], [52, 52], [77, 55], [34, 39], [32, 41], [70, 55], [36, 55]].map(([x, y]) => E(x, y, 2.4, 1.8, '#f4d878', null)))],
    v_gourd: ['', G('#c2c89c', E(48, 53, 40, 6, '#eef0d4', null))
      + [[22, 42, -12], [40, 38, 8], [58, 42, -6], [76, 40, 14], [30, 50, 4], [50, 51, -10], [70, 51, 6]].map(([x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')">'
        + G('#7f9a5a', P('M-9 -6h18c2 4 2 9 0 12h-18c-2-3-2-8 0-12z', '#d8e8b0'))
        + G('#c9dca0', E(0, 1, 5, 2.6, '#eef6d8', null)) + '<path d="M-9 -6h18" stroke="#3f6b34" stroke-width="3.4" stroke-linecap="round"/>' + '</g>').join('')
      + G('#9a2a1e', C(30, 44, 2, '#d8452e', null), C(62, 47, 2, '#d8452e', null), C(44, 57, 2, '#d8452e', null), C(80, 49, 2, '#d8452e', null))],
    v_babycorn: ['', [[18, 50, -10], [48, 34, 12], [80, 50, -20]].map(([x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')">'
        + G('#3f6b2e', P('M-13 0c5-5 21-5 26 0-5 5-21 5-26 0z', '#7ab056')) + W('M-8 -1c5-2 11-2 16 0', '#c6e4a4', 1.4) + '</g>').join('')
      + G('#c0602a', C(22, 36, 5, '#f0883c'), C(64, 56, 5, '#f0883c')) + G('#f7b070', C(22, 36, 2, '#f7b070', null), C(64, 56, 2, '#f7b070', null))
      + [[30, 44, -14], [56, 47, 8], [72, 38, -6], [40, 55, 4]].map(([x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(.82 .7)">'
        + G('#c9962a', P('M-15 -4c8-1 19-2 25-1 4 1 6 3 6 5s-2 4-6 5c-6 1-17 0-25-1-2-2-2-6 0-8z', '#f6d872', 'warm'))
        + '<g fill="#dca83a">' + [[-10, -1.6], [-5, -1.9], [0, -1.9], [5, -1.7], [10, -1.3], [-8, 1.8], [-3, 2], [2, 2], [7, 1.8]].map(([a, b]) => '<circle cx="' + a + '" cy="' + b + '" r="1.2"/>').join('') + '</g></g>').join('')],
    v_broccoli: ['', [[48, 34, 1.1], [24, 40, 1], [72, 40, 1], [36, 48, .95], [60, 48, .95]].map(([x, y, k]) => '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">'
        + G('#8aa36a', P('M-4 2l-2 12h12l-2-12z', '#d6e8b0', 'warm'))
        + G('#3f6b2e', C(-6, -1, 6.5, '#5e9a44'), C(6, -1, 6.5, '#5e9a44'), C(0, -6, 7.5, '#6aa64e'))
        + '<g fill="#3f6b2e">' + [[-7, -2], [-3, -7], [3, -9], [6, -3], [0, -2], [-5, 2], [7, 2]].map(([a, b]) => '<circle cx="' + a + '" cy="' + b + '" r=".9"/>').join('') + '</g>'
        + W('M-6 -8c2-3 5-4 8-4', '#a8d88a', 1.4) + '</g>').join('')],
    v_veg: ['', G('#b8862a', P('M12 44c0-7 4-12 10-13l12-1c3 4 4 10 2 15-4 3-10 4-16 4-5 0-8-2-8-5z', '#f6b440', 'warm'))
      + '<path d="M13 43c0-6 3-11 9-12" stroke="#8a3a52" stroke-width="4" stroke-linecap="round" fill="none"/>'
      + G('#5e2236', P('M36 40c1-7 6-11 13-11h7c4 4 5 10 3 15-5 3-12 4-18 3-4-1-5-4-5-7z', '#8a3a52')) + G('#b8862a', E(56, 37, 4, 7, '#f6b440', null)) + W('M42 34c3-2 6-3 9-3', '#c27088', 1.6)
      + G('#b8862a', P('M58 48c-1-6 3-11 9-12h10c3 4 3 10 0 14-5 2-11 3-15 2-3-1-4-2-4-4z', '#f2ac38', 'warm')) + '<path d="M62 37c5-2 10-2 15-1" stroke="#8a3a52" stroke-width="4" stroke-linecap="round" fill="none"/>'
      + G('#b8862a', P('M22 56c-1-6 3-10 9-10h12c3 4 3 9 0 13-6 2-13 2-18 1-2-1-3-2-3-4z', '#f8ba48', 'warm')) + '<path d="M24 59c6 1 13 1 18-1" stroke="#8a3a52" stroke-width="4" stroke-linecap="round" fill="none"/>'
      + G('#b8862a', P('M48 56c0-5 3-9 8-9h10c3 3 3 8 0 11-5 2-11 2-15 1-2 0-3-1-3-3z', '#f6b440', 'warm')) + '<path d="M67 48c2 3 2 7 0 10" stroke="#8a3a52" stroke-width="4" stroke-linecap="round" fill="none"/>'
      + '<g fill="#c9741e">' + [[24, 38], [30, 42], [70, 42], [64, 45], [34, 52], [58, 51], [62, 54]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="1.1"/>').join('') + '</g>'],
    v_salad: ['', G('#5f8a45', P('M8 52c2-12 12-20 26-20 6 0 10 4 10 8-6 8-20 12-36 12z', '#9cc97a'), P('M54 52c4-12 16-18 30-16 4 2 6 6 4 10-8 6-20 8-34 6z', '#9cc97a'),
      P('M26 56c0-14 12-24 28-24 8 0 12 6 10 12-8 8-22 12-38 12z', '#b8dc94'))
      + W('M10 51c8-6 18-12 30-14M56 51c10-5 18-8 28-10M28 55c10-6 20-12 32-17', '#eaf4d8', 1.6)
      + G('#a8392e', C(22, 42, 6.5, '#e2574a')) + W('M19 39c1-2 2-3 4-3', '#ffd7cc', 1.8)
      + G('#a8392e', C(46, 42, 8, '#e2574a'), C(68, 44, 7.5, '#e2574a')) + G('#e2765e', C(46, 42, 5.6, '#f5a08a', null), C(68, 44, 5.2, '#f5a08a', null))
      + G('#e8c070', C(44, 40, .9, '#fff0c0', null), C(48, 43, .9, '#fff0c0', null), C(44, 45, .9, '#fff0c0', null), C(66, 42, .9, '#fff0c0', null), C(70, 46, .9, '#fff0c0', null))],
    mushroom2: ['', G('#b3a47e', E(36, 50, 8, 5, '#f4ead2', 'warm'), E(58, 51, 8, 5, '#f0e4c8', 'warm'), E(22, 50, 7, 4.5, '#f4ead2', 'warm'), E(72, 49, 7, 4.5, '#f0e4c8', 'warm'))
      + G('#c9a870', E(36, 50, 5, 2.6, '#e6d3a8', null), E(58, 51, 5, 2.6, '#e6d3a8', null))
      + G('#4e3420', P('M14 44c0-6 5-10 11-10s11 4 11 10h-7v6h-8v-6z', '#6e4a2e'), P('M40 40c0-6 5-10 11-10s11 4 11 10h-7v6h-8v-6z', '#7a5234'), P('M60 43c0-5 4-9 10-9s10 4 10 9h-6v5h-8v-5z', '#6e4a2e'))
      + W('M18 38c3-2 6-3 9-3M44 34c3-2 6-3 9-3M64 37c3-2 5-2 8-2', '#e6c9a0', 2) + '<g stroke="#4f8a3a" stroke-width="2" stroke-linecap="round"><path d="M30 46l3-1M56 46l3-1M46 54l2-1M16 54l2-1M76 54l2-1"/></g>'],
    v_meat: ['', G('#7a3416', E(50, 54, 38, 5, '#a85a2a', null))
      + G('#5a2410', P('M20 40c2-9 12-13 24-12 8-4 20-5 30 0 10 4 14 12 10 19-3 6-12 8-22 8H32c-8 0-14-3-14-8 0-3 1-5 2-7z', '#9a4622', 'warm'))
      + G('#c99a7a', P('M24 42c4-6 12-8 20-7 6-3 16-3 24 1 7 3 9 8 7 12-12 3-34 3-48 0-3-1-4-3-3-6z', '#b8592a', null))
      + G('#a89a86', P('M8 44c-3-2-3-7 1-8 2-1 4 0 5 1l8 2v6l-8 2c-1 1-3 2-5 1-3-1-3-3-1-4z', '#fbf6ea', null))
      + W('M30 36c6-3 14-4 20-3M56 34c6 0 11 2 14 5', '#e8a878', 2)
      + '<g fill="#5a2410">' + [[36, 44], [48, 40], [60, 46], [44, 50], [66, 40]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="1"/>').join('') + '</g>'],
    karaage: ['炸雞塊', [[0, 0, 1], [25, -3, 1.12], [52, 1, .95]].map(([dx, dy, k]) => '<g transform="translate(' + (12 + dx) + ' ' + (46 + dy) + ') scale(' + k + ')">'
      + G('#8a4f1e', P('M0 4c-3-3-3-8 0-10-1-5 3-9 8-8 2-4 8-5 11-2 4-1 9 2 8 6 4 2 4 7 1 9 1 4-3 7-7 6-3 3-8 3-11 1-4 2-9 0-10-2z', '#d08a3c'))
      + G('#a8642a', O('M3-4l1 1M9-8l1 1M15-5l1 1M7 1l1 1M18 2l1 1M12-1l1 1')) + W('M2-6c2-3 5-4 8-4', '#f6c98a', 1.6) + '</g>').join('')
      + G('#c9a043', P('M78 56c0-8 6-13 13-13v13z', '#f6e08a', null)) + G('#e8d79a', O('M91 56l-8-8M91 56l-11-2'))],
    grilledfish: ['烤魚', G('#3f5a6e', P('M8 44c2-8 12-13 28-13h30c6 0 10 3 12 6l10-6c1 6 1 14 0 20l-10-6c-2 3-6 6-12 6H36c-16 0-26-2-28-7z', '#9fb4c4'))
      + G('#c9b496', P('M10 47c6 4 14 6 26 6h30c5 0 9-2 11-5-1 3-4 7-11 8H36c-14 0-22-3-26-9z', '#f6eee0', null))
      + '<g fill="none" stroke="#2f4a5e" stroke-width="1.6" stroke-linecap="round"><path d="M18 37c2 2 1 4-1 5M26 34c3 2 2 5 0 7M34 33c3 2 2 5 0 7M42 33c3 2 2 5 0 7M50 33c3 2 2 5 0 7M58 33c3 2 2 5 0 7M66 34c2 2 2 4 0 6"/></g>'
      + '<g fill="#a8743f" opacity=".8"><ellipse cx="30" cy="42" rx="4" ry="1.8"/><ellipse cx="52" cy="42" rx="5" ry="1.8"/></g>' + W('M14 40c6-4 14-6 22-6', '#dde8ef', 1.6)],
    v_platter: ['', [[20, 40], [27, 51]].map(([x, y]) => '<g transform="translate(' + x + ' ' + y + ')">'
        + G('#c0706a', P('M-14 6c0-10 6-16 14-16s14 6 14 16z', '#f4b4ac')) + W('M-10 4c0-7 4-11 10-11', '#fbe0dc', 1.6) + '<path d="M-14 6h28" stroke="#c0706a" stroke-width="1.8" stroke-linecap="round"/></g>').join('')
      + [[50, 38], [57, 49], [44, 53]].map(([x, y]) => G('#6e1e1a', C(x, y, 8, '#b8403a'))
        + [[-3, -3], [2, -4], [4, 1], [-1, 2], [-4, 4], [2, 5]].map(([a, b]) => '<circle cx="' + (x + a) + '" cy="' + (y + b) + '" r="1.2" fill="#f6dcd4"/>').join('')).join('')
      + [[74, 36], [84, 47], [70, 51]].map(([x, y]) => '<g transform="translate(' + x + ' ' + y + ')">'
        + G('#b88a2a', P('M-6 -2h11v10h-11z', '#f6d466', 'warm'), P('M-6 -2l4-4h11l-4 4z', '#fbe58e', null), P('M5 -2l4-4v10l-4 4z', '#e6bc4a', null))
        + G('#d0a03a', E(-2.5, 2, 1.4, 1.2, '#e2b13e', null), E(2, 5, 1.2, 1, '#e2b13e', null), E(1, 0, .9, .8, '#e2b13e', null)) + '</g>').join('')],
    v_hotpot: ['', [[20, 38], [36, 35]].map(([x, y]) => G('#a8742a', C(x, y, 7.5, '#ecbc62', 'warm'))
        + '<path d="M' + x + ' ' + y + 'c2 0 3 1 3 3s-2 4-4 4-5-2-5-5 3-6 6-6 6 3 6 7" fill="none" stroke="#b8802e" stroke-width="1.4" stroke-linecap="round"/>').join('')
      + '<g transform="translate(68 34) rotate(-6)">' + G('#b8a890', P('M-17 -4h34c2 0 3 2 3 4s-1 4-3 4h-34c-2 0-3-2-3-4s1-4 3-4z', '#fbf6ec', null))
        + '<path d="M-17 -2.2h34" stroke="#e0503a" stroke-width="3.2" stroke-linecap="round"/>' + G('#b8a890', O('M-10 -4v8M0 -4v8M10 -4v8')) + '</g>'
      + [[24, 51], [42, 50]].map(([x, y]) => G('#b8ae98', C(x, y, 8, '#f8f4ea', 'warm')) + W('M' + (x - 5) + ' ' + (y - 3) + 'c1-2 3-3 5-3', '#ffffff', 1.8)).join('')
      + [[60, 51, -10], [73, 49, 12]].map(([x, y, r]) => '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')">' + G('#c9b48a', E(0, 0, 5.5, 7, '#fffdf6', 'warm')) + W('M-3 -3c1-2 2-3 3-3', '#ffffff', 1.4) + '</g>').join('')
      + '<g transform="translate(85 52) rotate(-8)">' + G('#c9b48a', E(0, 0, 5.5, 7, '#fffdf6', 'warm')) + G('#c9962a', C(0, 1, 3.2, '#f2c444', null)) + '</g>'],
    v_beans: ['', G('#93adbd', E(36, 58, 26, 3, '#e6eff4', null), E(76, 55, 17, 3.5, '#f4f7f8', 'pale'))
      + G('#7f9aac', E(36, 38, 24, 4.5, '#c9dce6', null))
      + [[22, 33, -24], [36, 28, 8], [50, 32, -14], [28, 37, 18], [44, 38, -6]].map(([x, y, r]) => at(x, y, r,
        G('#4f7a34', P('M-14 0c2-5 8-6 14-5 6-1 12 0 14 5-3 4-9 5-14 4-6 1-12 0-14-4z', '#7ab056'))
        + G('#5f8a3e', C(-7, 0, 3, '#a4cc78', null), C(0, -.4, 3.2, '#a4cc78', null), C(7, 0, 3, '#a4cc78', null)))).join('')
      + G('#7f9aac', P('M12 38c4 3 44 3 48 0-1 13-11 20-24 20s-23-7-24-20z', '#e6eff4', 'pale')) + W('M18 44c2 4 5 7 9 9', '#ffffff', 2)
      + [[69, 43, 1], [76, 42.5, 0], [83, 43, 2], [66, 47.5, 0], [73, 47.5, 2], [80, 47.5, 1], [87, 48, 0], [63, 52, 2], [70, 52.5, 1], [77, 52.5, 0], [84, 52.5, 2], [90, 52, 1]]
        .map(([x, y, t]) => G(['#b8902e', '#1e1a18', '#6e1e1a'][t], E(x, y, 3.8, 3, ['#ecc870', '#3a3530', '#a8322e'][t], null))
          + '<circle cx="' + (x - 1.3) + '" cy="' + (y - 1.1) + '" r=".8" fill="#ffffff" opacity=".7"/>').join('')],
    v_nuts: ['', G('#a8a08c', E(48, 55, 40, 6, '#f4efe2', 'warm'))
      + nut.walnut(32, 41) + nut.cashew(52, 39, 15) + nut.almond(70, 42, 60)
      + nut.peanut(22, 51, -6) + nut.almond(42, 51, -75) + nut.pistachio(60, 50, 10) + nut.walnut(78, 50)],
    v_dairy: ['', G('#7f9aac', P('M38 30l6-4v28l-6 4z', '#dce8ef', 'pale'), P('M38 30l6-4-4-8-6 4z', '#cfdfe9', null))
      + G('#7f9aac', P('M18 58V30h20v28z', '#f8fbfd', 'pale'), P('M18 30l4-8h12l4 8z', '#eef4f7', null))
      + G('#3f6b8a', P('M18 38h20v9H18z', '#6f98b8', null)) + W('M22 42c2-1 4-1 6 0s4 1 6 0', '#ffffff', 1.4) + W('M22 50v5', '#ffffff', 1.8)
      + G('#8ba8ba', P('M52 36h34l-4 20H56z', '#fbfdfd', 'pale'), P('M54 44h30l-1 5H55z', '#f4b4c4', null))
      + G('#c9d4da', E(69, 36, 17, 3.6, '#ffffff', null))
      + G('#7a1e2a', C(64, 33, 3, '#c4384a', null)) + G('#2f3a6e', C(71, 33.5, 2.4, '#4a5aa0', null), C(75, 35, 2.4, '#4a5aa0', null))
      + '<path d="M80 34l10-12" stroke="#93adbd" stroke-width="3" stroke-linecap="round"/><path d="M80 34l10-12" stroke="#e6eff4" stroke-width="1.4" stroke-linecap="round"/>'],
    v_dessert: ['', G('#93adbd', E(50, 55, 40, 6, '#f4f7f8', 'pale'))
      + '<g transform="translate(-6 -2)">'
      + G('#c9a86a', P('M50 54V38l38 6v10z', '#f6e2a8', 'warm'), P('M50 38l14-8 24 14z', '#fffaf0', null))
      + '<path d="M50 44l38 5M50 49l38 3" stroke="#fffaf0" stroke-width="2.6" stroke-linecap="round"/><path d="M50 44l38 5" stroke="#e8606a" stroke-width="1" stroke-linecap="round" stroke-dasharray="2 4"/>'
      + G('#c9a86a', O('M50 54V38l38 6v10z')) + G('#d8c8a8', E(62, 30, 6, 3, '#ffffff', null))
      + G('#a8222e', P('M58 28c0-5 3-7 5-7s5 2 5 7c-1 3-3 4-5 4s-4-1-5-4z', '#e2404a')) + G('#4f7a34', P('M59 21l4 2 4-2-3-2h-2z', '#7ab056', null))
      + '<g fill="#f8e070"><circle cx="61" cy="26" r=".7"/><circle cx="65" cy="27" r=".7"/><circle cx="63" cy="29" r=".7"/></g></g>'
      + '<g transform="translate(6 2)">' + G('#c99a2a', P('M18 57l5-22h18l5 22c-8 2-20 2-28 0z', '#f6d27a', 'warm'))
      + G('#6e3a18', P('M23 35c3-2 15-2 18 0l1 6c-1 3-2 1-3 5-1 2-2-2-3-1-2 1-4 1-6-1-1 3-3 3-4 0-1-2-2 2-3-1z', '#9a5420', null))
      + W('M26 45v8', '#fff3c8', 2) + '</g>'],
    v_oats: ['', G('#93adbd', E(48, 59, 26, 3, '#e6eff4', null)) + '<g transform="translate(48 58) scale(1.22) translate(-48 -58)">'
      + G('#c9a86a', P('M33 44h30v11c0 2-1 3-3 3H36c-2 0-3-1-3-3z', '#e8d29c', 'warm'))
      + '<g fill="#b8925a">' + [[37, 48], [44, 51], [51, 47], [58, 50], [40, 55], [48, 55], [56, 55], [61, 46]].map(([x, y]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="1.6" ry=".9"/>').join('') + '</g>'
      + '<path d="M33 34h30v10H33z" fill="#fbf8f0"/><path d="M33 44c5-2 8 2 13 0s9 2 17 0" fill="none" stroke="#e6d6b0" stroke-width="1.4"/>'
      + G('#c9a86a', E(41, 31, 4.4, 3.4, '#f8eab0', null)) + G('#d9be70', C(41, 31, 1, '#d9be70', null))
      + G('#a8222e', P('M48 32c0-4 2-6 4-6s4 2 4 6c-1 2-2 3-4 3s-3-1-4-3z', '#e2404a', null))
      + G('#2f3a6e', C(58, 31, 2.6, '#4a5aa0', null), C(46, 34, 2.2, '#4a5aa0', null), C(60, 35, 2.2, '#4a5aa0', null))
      + '<path d="M32 22h32v34c0 2-2 4-4 4H36c-2 0-4-2-4-4z" fill="#dcebf3" opacity=".22"/>'
      + G('#8ba8ba', O('M32 22h32v34c0 2-2 4-4 4H36c-2 0-4-2-4-4z')) + G('#8ba8ba', P('M30 19h36v4H30z', '#e6eff4', null)) + W('M36 26v26', '#ffffff', 2) + '</g>'],
    friedegg: ['荷包蛋', G('#c8954a', P('M12 44c-6-10 6-20 18-20 6-6 22-6 30 0 14 0 24 10 18 20-4 8-18 10-34 10s-28-2-32-10z', '#e8c486', null))
      + G('#e8d4a8', P('M16 43c-4-8 6-15 15-15 5-5 19-5 26 0 11 0 19 8 15 15-3 6-15 8-29 8s-24-2-27-8z', '#fffdf6', 'warm'))
      + G('#d79b28', C(46, 38, 10, '#f0b541')) + W('M41 35c1-3 3-4 6-4', '#fff2c2', 3)],
    v_tofu: ['', G('#b39a6a', P('M12 36h22v18H12z', '#fbf3df', 'warm'), P('M38 36h22v18H38z', '#f8efd8', 'warm'), P('M64 36h22v18H64z', '#fbf3df', 'warm'))
      + G('#b39a6a', P('M34 36l4-4v18l-4 4z', '#e8dcc0', null), P('M60 36l4-4v18l-4 4z', '#e8dcc0', null), P('M86 36l4-4v18l-4 4z', '#e8dcc0', null))
      + G('#b88a40', P('M12 36l4-4h22l-4 4z', '#e6b866', null), P('M38 36l4-4h22l-4 4z', '#e6b866', null), P('M64 36l4-4h22l-4 4z', '#e6b866', null))],
    fruit: ['水果', G('#c97a1a', C(30, 42, 13, '#f2a03a', 'warm')) + G('#d98a28', O('M24 38l1 1M34 36l1 1M30 46l1 1M37 44l1 1M22 46l1 1'))
      + G('#5f8a45', P('M30 29c3-5 9-6 13-4-3 4-8 5-13 4z', '#86b062')) + W('M23 36c2-3 4-4 7-5', '#ffd59a', 2)
      + G('#6a4f8a', C(62, 36, 6, '#8a6fb0'), C(74, 36, 6, '#8a6fb0'), C(68, 46, 6, '#7a5fa0'), C(80, 46, 6, '#8a6fb0')) + G('#5f8a45', O('M68 31l2-5'))],
    v_other: ['', G('#7f9aac', P('M20 40h56c0 11-12 18-28 18s-28-7-28-18z', '#e6eff4', 'pale'))
      + G('#527b9a', P('M18 40c2-12 14-18 30-18s28 6 30 18z', '#adc5d4', null), P('M44 22v-4h8v4', '#adc5d4', null)) + W('M26 36c3-5 8-8 14-9', '#ffffff', 2)],
  };
  // 舊資料裡的 16 種圖案，換成最接近的新圖案，舊便當和舊備份才看得到圖。
  // 菜色：鍵沿用 app 原本的名字，舊資料大多不用換；chicken、shrimp、pumpkin、beans、seaweed 對到最接近的一種。
  const DISH = { rice: 'rice', noodle: 'noodle', greens: 'v_greens', sprouts: 'v_sprouts', gourd: 'v_gourd', babycorn: 'v_babycorn', broccoli: 'v_broccoli',
    carrot: 'v_veg', tomato: 'v_salad', mushroom: 'mushroom2', meat: 'v_meat', fried: 'karaage', fish: 'grilledfish', processed: 'v_platter', hotpot: 'v_hotpot',
    beans: 'v_beans', nuts: 'v_nuts', dairy: 'v_dairy', dessert: 'v_dessert', oats: 'v_oats',
    egg: 'friedegg', tofu: 'v_tofu', fruit: 'fruit', other: 'v_other' };
  const OLD = { chicken: 'meat', shrimp: 'fish', pumpkin: 'carrot', seaweed: 'greens' };
  const MATERIAL = { greens: 'v_leafy', roots: 'v_roots', fruitveg: 'v_fruitveg', mushroom: 'v_mushroom', meat: 'v_meat', poultry: 'v_poultry', seafood: 'v_seafood', processed: 'v_sausage',
    egg: 'egg', tofu: 'v_tofu', beans: 'beans', nuts: 'v_nuts', dairy: 'v_dairy', rice: 'v_staple', fruit: 'v_fruit', other: 'v_other' };
  // 第 4 版的材料鍵：澱粉併進根莖、麵併進米
  const MAT_OLD = { starchy: 'roots', noodle: 'rice' };

  // 做好的菜：玻璃保鮮盒，菜整個收在盒子裡，薄薄的藍色蓋子蓋在最上面（畫布 120×84）。
  const keeper = (key) => G('#8ba8ba', P('M10 26h100l-4 53H14z', '#f2f7f9', 'pale'))
    + `<svg x="16" y="22" width="88" height="58.7" viewBox="0 0 96 64">${dish[key]?.[1] ?? ''}</svg>`
    + '<path d="M10 26h100l-4 53H14z" fill="#cfe0ea" opacity=".16"/>'
    + G('#8ba8ba', O('M10 26h100l-4 53H14z')) + G('#3f6b8a', P('M7 19h106v7H7z', '#6f98b8', null), P('M3 21h6v13H3z', '#6f98b8', null), P('M111 21h6v13h-6z', '#6f98b8', null)) + W('M17 33v38', '#ffffff', 2);

  const wrap = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${body}</svg>`;
  const pickDish = (k) => DISH[k] ?? DISH[OLD[k]] ?? 'v_other';
  return {
    defs,
    materials: Object.keys(MATERIAL), dishes: Object.keys(DISH), OLD,
    material: (k) => wrap(120, 84, material[MATERIAL[k] ?? MATERIAL[MAT_OLD[k]] ?? 'v_other'][1]),
    dish: (k) => wrap(96, 64, dish[pickDish(k)][1]),
    keeper: (k) => wrap(120, 84, keeper(pickDish(k))),
    dishKey: (k) => (DISH[k] ? k : OLD[k] ?? 'other'),
  };
})();

// app 用的介面。菜色的鍵存在便當和做好的菜裡；材料的鍵存在材料的 icon（沒有選的話依名稱猜）。
// eslint-disable-next-line no-unused-vars
const BentoIcons = (() => {
  const DISH_NAMES = { rice: '白飯', noodle: '麵', greens: '青菜', sprouts: '豆芽菜', gourd: '瓜類', babycorn: '玉米筍', broccoli: '花椰菜',
    carrot: '根莖類', tomato: '沙拉', mushroom: '菇類', meat: '肉', fried: '炸物', fish: '魚', processed: '香腸火腿', hotpot: '火鍋料', beans: '豆類', nuts: '堅果', dairy: '乳製品', dessert: '甜點', oats: '隔夜燕麥',
    egg: '蛋', tofu: '豆腐', fruit: '水果', other: '其他' };
  // 格子的底色和淡淡的花紋：米粒、肉的紋路、葉子、魚鱗、圓點。
  const TINT = { rice: ['#f4efe3', 'grain'], noodle: ['#f6e7c6', 'grain'], greens: ['#dfe8cf', 'leaf'], sprouts: ['#eef0d8', 'leaf'],
    gourd: ['#e2ecd2', 'leaf'], babycorn: ['#f4ecc4', 'leaf'], broccoli: ['#d8e6cc', 'leaf'], carrot: ['#f8dfc2', 'leaf'], tomato: ['#f3e2d6', 'leaf'],
    mushroom: ['#eadfce', 'dot'], meat: ['#f0d8cf', 'fiber'], fried: ['#f6e2c0', 'fiber'], fish: ['#d8e4e6', 'scale'], processed: ['#f4d9d3', 'fiber'],
    hotpot: ['#efe6d8', 'dot'], beans: ['#e4ead0', 'dot'], nuts: ['#efdfc8', 'dot'], dairy: ['#e4eef4', 'dot'], dessert: ['#f8e4dc', 'dot'], oats: ['#f2e8d2', 'grain'], egg: ['#fbeec4', 'dot'], tofu: ['#ece7da', 'dot'], fruit: ['#f9dcc8', 'dot'], other: ['#e6edf1', 'dot'] };
  const MATERIAL_NAMES = { greens: '蔬菜', roots: '根莖類', fruitveg: '瓜果', mushroom: '菇類', meat: '肉', poultry: '禽肉', beans: '豆類', nuts: '堅果', dairy: '乳製品', seafood: '海鮮',
    processed: '加工品', egg: '蛋', tofu: '豆製品', rice: '米和麵', fruit: '水果', other: '其他' };
  let parser = null; // 第一次畫圖時才建立，Node 測試也能讀名稱和底色
  let defsAdded = false;
  // 每次都建立新的圖，內容只來自上面的固定圖案。筆觸的 pattern 整頁只放一次。
  const make = (html) => {
    parser ??= new DOMParser();
    if (!defsAdded && document.body) {
      document.body.insertAdjacentHTML('afterbegin', KArt.defs());
      defsAdded = true;
    }
    return document.importNode(parser.parseFromString(html, 'text/html').body.firstElementChild, true);
  };
  return {
    label: (key) => DISH_NAMES[KArt.dishKey(key)],
    color: (key) => TINT[KArt.dishKey(key)][0],
    texture: (key) => TINT[KArt.dishKey(key)][1],
    draw: (key) => make(KArt.dish(key)),
    keeper: (key) => make(KArt.keeper(key)),
    keys: KArt.dishes,
    materialKeys: KArt.materials,
    materialLabel: (key) => MATERIAL_NAMES[key] ?? MATERIAL_NAMES.other,
    material: (key) => make(KArt.material(key)),
  };
})();
if (typeof module !== 'undefined') module.exports = { KArt, BentoIcons };
