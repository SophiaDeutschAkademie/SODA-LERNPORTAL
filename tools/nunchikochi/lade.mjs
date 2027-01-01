/* SODA-Lehrwerk의 자료를 읽어 옵니다. 폴더는 daten.sh가 환경 변수 LW로 줍니다 */
import fs from 'node:fs';import vm from 'node:vm';
export const LW=process.env.LW;
const run=f=>{const c={window:{},console};c.globalThis=c;vm.createContext(c);vm.runInContext(fs.readFileSync(LW+f,'utf8'),c);return c.window};
export const LVS=['A1','A2','B1','B2','C1'];
export const lese=Object.fromEntries(LVS.map(l=>[l,run(`lesetraining/data/${l.toLowerCase()}.js`).LESE_DATA[l]]));
export const schreib=run('schreibtraining/data/chapters.js').SCHREIB_DATA;
export const dialog=Object.fromEntries(LVS.map(l=>[l,run(`sprechtraining/data/${l.toLowerCase()}.js`).DIALOG_DATA[l]]));
export const wordsW=run('vokalab/data/words.js');
const H=fs.readFileSync(LW+'hoertraining/index.html','utf8');
export const hoerRaw=H;
