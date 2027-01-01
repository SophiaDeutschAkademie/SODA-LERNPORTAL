/* Lehrwerk의 JS 자료를 JSON으로 꺼냅니다 → roh.json, sprechen.json (daten.sh가 만든 임시 폴더) */
import fs from 'node:fs';import {lese,schreib,dialog,wordsW,hoerRaw} from './lade.mjs';import {EXAMS} from './sprechen.mjs';
const V=wordsW.VOKA_DATA,d=JSON.parse(/<script[^>]*id="routine-data"[^>]*>([\s\S]*?)<\/script>/.exec(hoerRaw)[1]);
const media=Object.fromEntries([...hoerRaw.matchAll(/data-media="([^"]+)">([^<]+)</g)].map(m=>[m[1],m[2].trim()]));
fs.writeFileSync('roh.json',JSON.stringify({lese,schreib,dialog,words:Object.fromEntries(V.levels.slice(0,4).map(l=>[l.id,l.words])),exam:Object.fromEntries(Object.entries(V.exam).map(([k,x])=>[k,x.seq])),hoer:d.items,media}));
fs.writeFileSync('sprechen.json',JSON.stringify(EXAMS.filter(e=>!/^ueb/.test(e.id)),(k,v)=>v instanceof RegExp||Object.prototype.toString.call(v)=='[object RegExp]'?undefined:v));
