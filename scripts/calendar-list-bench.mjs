import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import os from 'node:os';
const root = resolve(process.argv[2] || '.');
const bundle = await build({
 stdin: { contents: readFileSync('tests/browser/calendarList.js','utf8'), resolveDir:root,loader:'jsx' },
 alias:{obsidian:resolve('tests/browser/host.js')}, jsx:'automatic',
 bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}
});
const browser = await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
try {
 console.log(JSON.stringify({browser:browser.version(),cpu:os.cpus()[0].model,root}));
 for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:900}});
 page.on('pageerror',err=>console.error(err.message));
 await page.setContent('<div id="root" style="height:850px;display:flex;flex-direction:column"></div>');
 await page.addStyleTag({path:resolve(root,'styles.css')});
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const n of [100,1000,5000,10000]){
 let peak=0,peakDOM=0;
 const session=await page.context().newCDPSession(page);
 await session.send('Performance.enable');
 const sample=async()=>{
  const {metrics}=await session.send('Performance.getMetrics');
  const m=Object.fromEntries(metrics.map(x=>[x.name,x.value]));
  peak=Math.max(peak,m.JSHeapUsedSize);
  peakDOM=Math.max(peakDOM,m.Nodes);
 };
 await session.send('HeapProfiler.collectGarbage');
 const timer=setInterval(()=>sample().catch(()=>{}),50);
 const result=await page.evaluate(n=>window.measureCalendar(n),n);
 clearInterval(timer);await sample();await session.detach();
 if(!result.cards) throw Error('Task view failed to render');
 console.log(JSON.stringify({width,n,...result,peak,peakDOM}));
 }
 await page.close();
 }
} finally {await browser.close();}
