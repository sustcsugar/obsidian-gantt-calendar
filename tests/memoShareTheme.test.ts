import { noiseAt, contrastRatio, hashSeed, textureOf } from '../src/memo/share/texture';
import { themeOf, themes, paletteOf } from '../src/memo/share/themes';
import { themeIds } from '../src/memo/share/types';

describe('texture',()=>{
	test('same seed gives identical noise, different seed differs',()=>{
		const a=Array.from({length:64},(_,i)=>noiseAt(7,i));
		const b=Array.from({length:64},(_,i)=>noiseAt(7,i));
		const c=Array.from({length:64},(_,i)=>noiseAt(8,i));
		expect(a).toEqual(b);
		expect(a).not.toEqual(c);
		for(const v of a){
			expect(v).toBeGreaterThanOrEqual(0);
			expect(v).toBeLessThan(1);
		}
	});
	test('hashSeed is stable, nonzero and distinguishes strings',()=>{
		expect(hashSeed('abc')).toBe(hashSeed('abc'));
		expect(hashSeed('abc')).toBeGreaterThan(0);
		expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
		expect(hashSeed('')).toBeGreaterThan(0);
	});
	test('textureOf returns none at zero strength and a named material otherwise',()=>{
		for(const id of themeIds){
			expect(textureOf(id,0).kind).toBe('none');
			const t=textureOf(id,60);
			expect(t.kind).not.toBe('none');
			expect(t.strength).toBeCloseTo(0.6,5);
		}
		expect(textureOf('sticky',100).strength).toBeCloseTo(1,5);
		// 留白默认无纹理：强度大于零才出现
		expect(textureOf('minimal',0).kind).toBe('none');
		expect(textureOf('minimal',40).kind).not.toBe('none');
	});
	test('contrastRatio computes WCAG contrast',()=>{
		expect(contrastRatio('#000000','#ffffff')).toBeCloseTo(21,1);
		expect(contrastRatio('#000000','#000000')).toBeCloseTo(1,5);
		expect(contrastRatio('#ffffff','#000000')).toBeCloseTo(21,1);
		expect(contrastRatio('#767676','#ffffff')).toBeCloseTo(4.54,1);
	});
});

describe('themes',()=>{
	test('six themes exist, each with independent paper and ink',()=>{
		expect(themes.map(t=>t.id)).toEqual(themeIds);
		const papers=new Set(themes.map(t=>t.ink+t.paper));
		expect(papers.size).toBe(6);
	});
	test('every theme ink meets 4.5:1 against its paper and all palettes',()=>{
		for(const t of themes){
			expect(contrastRatio(t.ink,t.paper)).toBeGreaterThanOrEqual(4.5);
			for(const p of t.palettes)expect(contrastRatio(t.ink,p.paper)).toBeGreaterThanOrEqual(4.5);
		}
	});
	test('spec colours are honoured',()=>{
		expect(themeOf('sticky')).toMatchObject({paper:'#fff4d2',ink:'#473728'});
		expect(themeOf('study')).toMatchObject({paper:'#f5efde',ink:'#28251f',accent:'#a3382b'});
		expect(themeOf('graphite')).toMatchObject({paper:'#dfdfda',ink:'#303334'});
		expect(themeOf('midnight')).toMatchObject({paper:'#1c2029',ink:'#f1e9d9'});
		expect(themeOf('minimal')).toMatchObject({paper:'#fcfbf8',ink:'#242421'});
	});
	test('editorial exposes four palettes: cream, mint, peach, sky',()=>{
		const e=themeOf('editorial');
		expect(e.palettes.map(p=>p.id)).toEqual(['cream','mint','peach','sky']);
		expect(paletteOf('editorial','peach').paper).not.toBe(paletteOf('editorial','sky').paper);
		expect(paletteOf('editorial','unknown').id).toBe('cream');
	});
	test('each theme declares its own decoration and font chain',()=>{
		const kinds=new Set(themes.map(t=>t.decorations.join(',')));
		expect(kinds.size).toBe(6);
		for(const t of themes){
			expect(t.fonts.length).toBeGreaterThan(0);
			expect(t.textures.length).toBeGreaterThan(0);
		}
		expect(themeOf('sticky').decorations).toContain('tape');
		expect(themeOf('study').decorations).toContain('seal');
		expect(themeOf('graphite').decorations).toContain('grid');
		expect(themeOf('midnight').decorations).toContain('glow');
		expect(themeOf('minimal').decorations).toContain('none');
		expect(themeOf('study').verticalDefault).toBe(true);
	});
	test('short-note placement and display scale are art-directed instead of shared by every theme',()=>{
		const placements=themes.map(t=>(t as unknown as {shortPlacement:number}).shortPlacement);
		expect(new Set(placements).size).toBe(6);
		expect(themeOf('sticky').fonts).not.toEqual(themeOf('graphite').fonts);
		expect((themeOf('editorial') as unknown as {titleScale:number}).titleScale).toBeCloseTo(76/42,5);
	});
});
