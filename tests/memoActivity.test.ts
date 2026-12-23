/** @jest-environment jsdom */
import { act,createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { initializeI18n } from '../src/i18n/i18n';
import { entries } from '../src/memo/model';
import { MemoActivity, memoYear } from '../src/memo/Activity';

const item = entries('- 11:30 Reading','Demo.md','2028-02-29','')[0];
const items = [
  {...item,day:'2027-12-31'},
  {...item,day:'2028-02-28'},
  item,
  {...item,line:2},
  {...item,day:'2028-03-01'},
  {...item,day:'2028-03-02',deleted:true},
  {...item,day:'2028-02-30'}
];

test('yearly memo stats honor leap years, skip trash, and count daily targets separately',()=>{
 const result=memoYear(items,2028,2);
 expect(result).toMatchObject({total:4,active:3,longest:3,achieved:1});
 expect(result.months[1].days).toHaveLength(29);
 expect(result.months[1].days[28].count).toBe(2);
 expect(memoYear(items,2027,2).total).toBe(1);
});

test('choose a memo day from the yearly activity grid',async()=>{
 await initializeI18n('zh');
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
 const host=document.createElement('div');
 const root=createRoot(host);
 const onSelect=jest.fn();
 try{
  await act(async()=>root.render(createElement(MemoActivity,{items,day:'2028-02-28',goal:2,onSelect})));
  expect(host.querySelectorAll('[data-memo-month]')).toHaveLength(12);
  act(()=>host.querySelector<HTMLButtonElement>('[data-memo-month="2"]')!.click());
  act(()=>host.querySelector<HTMLButtonElement>('[data-memo-date="2028-02-29"]')!.click());
  expect(onSelect).toHaveBeenCalledWith('2028-02-29');
 }finally{act(()=>root.unmount());}
});
