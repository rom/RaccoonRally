import { drawRaccoon } from '../js/art/raccoon.js';
const c = document.getElementById('c'), ctx = c.getContext('2d');
const anims = ['idle','walk','run','sneak','jump','fall','climb','attack','special','hurt','stuck','scared','eat','cheer','drive','ko','dizzy','wave','taunt','sit','hang','push'];
const looks = [{}, {hat:'fedora',hatColor:'#4a3b2e',neck:'chain',toothpick:true}, {hat:'bandana',hatColor:'#ff4fa3',fur:'#9b8f86'}, {hat:'cap',hatColor:'#2e86de',girth:1.35,size:1.1,fur:'#7d7a74'}, {monocle:true,neck:'bowtie',fur:'#a2a4a8'}, {hat:'goggles',hairColor:'#33d17a'},{glasses:true,neck:'shawl',bun:true,fur:'#b3b0ab'},{hat:'beanie',propeller:true,hoodie:'#f39c12',size:0.78,headSize:1.15},{hat:'headband',hatColor:'#111',neck:'belt',fur:'#6f6a66'}];
const params = new URLSearchParams(location.search);
const mode = params.get('m') || 'anims';
const t = Number(params.get('t') || 0.4);
if (mode === 'anims') {
  anims.forEach((a, i) => { const x = 90 + (i % 8) * 190, y = 200 + Math.floor(i / 8) * 280; drawRaccoon(ctx, {x, y, s: 1.4, anim: a, t, actT: 0.15, look: looks[i % looks.length], facing: 1}); ctx.fillStyle='#000'; ctx.font='16px sans-serif'; ctx.fillText(a, x-20, y+30); });
} else {
  looks.forEach((l, i) => { const x = 100 + (i % 5) * 320, y = 380 + Math.floor(i / 5) * 420; drawRaccoon(ctx, {x, y, s: 2.6, anim: 'idle', t, look: l}); });
}
