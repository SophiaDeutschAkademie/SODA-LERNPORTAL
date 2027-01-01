/* 말하기 연습(SODA Sprechen)의 시험 자료 EXAMS를 읽습니다 */
import fs from 'node:fs';import vm from 'node:vm';import {LW} from './lade.mjs';
const h=fs.readFileSync(LW+'sprechen/index.html','utf8');
const i=h.indexOf('<script>\n/* 시험 데이터: telc B2');const a=h.indexOf('>',i)+1,z=h.indexOf('</script>',a);
let src=h.slice(a,z);
const c={console,window:{},document:{},setTimeout,clearTimeout};c.globalThis=c;c.window=c;
vm.createContext(c);
vm.runInContext(src+'\n;globalThis.__EX=EXAMS;',c,{timeout:20000});
export const EXAMS=c.__EX;
