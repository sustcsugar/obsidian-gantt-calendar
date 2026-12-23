import {review} from '../src/memo/review';
import {wrapLines} from '../src/memo/share';
test('FSRS state survives serialization, a delayed review and same-day retries',()=>{
 const start=review({},'good','2026-12-30');
 expect(start.due).toBe('2027-01-02');
 expect(review(start,'good','2026-12-30')).toEqual(start);
 const next=review(JSON.parse(JSON.stringify(start)) as typeof start,'easy','2027-01-03');
 expect(next.card?.reps).toBe(2);
 expect(next.history).toHaveLength(2);
 expect(next.interval).toBeGreaterThan(start.interval!);
 expect(review({},'easy','2026-12-30',{fsrsMaximumInterval:2}).interval).toBe(2);
});
test('memo export wraps multi-byte characters and respects explicit lines',()=>{
 expect(wrapLines('12🍎3\n\n中文',2,s=>Array.from(s).length)).toEqual(['12','🍎3','','中文']);
});
