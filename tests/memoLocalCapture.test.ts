/** @jest-environment jsdom */
import type GanttCalendarPlugin from '../main';
import type { CliHandler } from 'obsidian';
import { registerLocalCapture, renderLocalCapture } from '../src/memo/localCapture';

const mockCapture = jest.fn();
const mockButtons: (() => void)[] = [];
jest.mock('../src/memo/service', () => ({
	settings: () => ({ destination: 'daily', checkbox: false }),
	storeFor: () => ({ capture: mockCapture }),
	destination: () => 'Today.md', now: () => '13:20:45', today: () => '2026-01-01',
}));
jest.mock('../src/memo/model', () => ({ tr: (zh: string, en: string) => en }));
jest.mock('obsidian', () => ({
	Platform: { isDesktopApp: true },
	Setting: class {
		setName(){ return this; }
		setDesc(){ return this; }
		addButton(callback: (button:this)=>void){ callback(this); return this; }
		setDisabled(){return this;}
		setButtonText(){return this;}
		onClick(callback:()=>void){mockButtons.push(callback);return this;}
	}
}));
const registerCliHandler = jest.fn<void, [string,string,unknown,CliHandler]>();
const register = jest.fn<void,[()=>void]>();
const plugin = { settings:{}, registerCliHandler, register } as unknown as GanttCalendarPlugin;

test('CLI captures once per request, validates input, obeys the view switch', async () => {
	registerLocalCapture(plugin);
	expect(registerCliHandler.mock.calls[0][0]).toBe('gantt-calendar:memo');
	const cli = registerCliHandler.mock.calls[0][3];
	await Promise.all([cli({text:'note',id:'x'}),cli({text:'note',id:'x'})]);
	expect(mockCapture).toHaveBeenCalledWith('note','2026-01-01','13:20','daily',false,'Today.md');
	await cli({text:'other',id:'x'});
	await cli({text:'  '});
	plugin.settings.disabledViews=['memo'];
	await cli({text:'blocked'});
	expect(mockCapture).toHaveBeenCalledTimes(1);
	plugin.settings.disabledViews=[];
});

test('HTTP is opt-in, loopback-only, rejects unauthenticated requests and closes on unload', async () => {
	registerLocalCapture(plugin);
	type Handler = (req:unknown,res:unknown)=>void;
	const listen = jest.fn(), close = jest.fn(), createServer = jest.fn<unknown,[Handler]>(()=>({
		listen, close, on: jest.fn(), once:jest.fn(),address:()=>({port:9123}),
	}));
	Object.defineProperty(window,'require',{configurable:true,value:()=>({createServer})});
	Object.defineProperty(window.crypto,'randomUUID',{configurable:true,value:()=>'session'});
	renderLocalCapture(document.createElement('div'),plugin);
	expect(listen).not.toHaveBeenCalled();
	mockButtons[0]();
	expect(listen).toHaveBeenCalledWith(0,'127.0.0.1',expect.any(Function));
	const handler=createServer.mock.calls[0][0];
	const res={writeHead:jest.fn(),end:jest.fn()};
	const request={method:'POST',url:'/memo',headers:{host:'127.0.0.1:9123','content-type':'application/json',authorization:''},
		async *[Symbol.asyncIterator](){yield Buffer.from('{"text":"local","id":"req1"}');}};
	mockCapture.mockClear();
	handler(request,res);
	expect(mockCapture).not.toHaveBeenCalled();
	request.headers.authorization='Bearer session';
	for (const extra of [{origin:'https://example.com'}, {host:'example.com'}, {'content-length':'32769'}]) {
		handler({...request,headers:{...request.headers,...extra}},res);
	}
	expect(mockCapture).not.toHaveBeenCalled();
	expect(res.writeHead).toHaveBeenLastCalledWith(413,expect.anything());
	handler(request,res);
	handler(request,res);
	await new Promise(resolve=>setTimeout(resolve,0));
	expect(mockCapture).toHaveBeenCalledTimes(1);
	register.mock.calls[0][0]();
	expect(close).toHaveBeenCalled();
});
