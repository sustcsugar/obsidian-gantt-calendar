import { pickDate, type Selection, parseClock } from '../src/ui/components/taskDateRange';

const day = (d: number, h = 0) => new Date(2026, 11, d, h);
const initial: Selection = { dates: { dueDate: day(18) }, precision: {}, field: 'dueDate', phase: 'first', implicit: true, locked: false };

test('first day replaces the default, second sorts either way, third moves nearest', () => {
	const first = pickDate(initial, day(25));
	expect(first.dates.startDate).toBeUndefined();
	const pair = pickDate(first, day(20));
	expect(pair.dates).toEqual({ startDate: day(20), dueDate: day(25) });
	expect(pickDate(pair, day(21)).dates.startDate).toEqual(day(21));
	expect(pickDate(pair, day(27)).dates.dueDate).toEqual(day(27));
	expect(first.dates).toEqual({ dueDate: day(25) });
	expect(initial.dates.dueDate).toEqual(day(18));
});

test('explicit midnight follows original date and does not leak into new endpoint', () => {
	const first = pickDate({ ...initial, precision: { dueDate: 'time' }, implicit: false }, day(20));
	const pair = pickDate(first, day(25));
	expect(pair.precision).toEqual({ startDate: 'time', dueDate: 'day' });
	expect(pair.dates.startDate).toEqual(day(20));
});

test('same day, explicit tab and independent plan', () => {
	const start = pickDate({ ...initial, field: 'startDate' }, day(20));
	expect(start.dates.dueDate).toBeFalsy();
	const both = pickDate(start, day(20));
	expect(both.dates.dueDate).toEqual(day(20));
	const plan = pickDate({ ...both, field: 'scheduledDate' }, day(24));
	expect(pickDate(plan, day(25)).dates).toEqual({ ...both.dates, scheduledDate: day(25) });
});

test('existing dates keep times and locked duration across months', () => {
	const before = { ...initial, implicit: false, locked: true, field: 'startDate', dates: { startDate: day(20, 9), dueDate: day(20, 11) } };
	expect(pickDate(before, day(33)).dates.dueDate).toEqual(day(33, 11));
	expect(pickDate({ ...before, locked: false }, day(19)).dates.dueDate).toEqual(day(20, 11));
});

test('clock rejects overflow and accepts shorthand', () => {
	expect(['9','930','14:37','0000','24:00','1260',''].map(parseClock)).toEqual([540,570,877,0,null,null,null]);
});
