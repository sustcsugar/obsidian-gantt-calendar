import { availableViews, resolveView, toggleView } from '../src/settings/views';
test('view preferences keep one entry and resolve old annual links through Home', () => {
 const settings = {defaultView:'home' as const, disabledViews:[] as string[]};
 expect(availableViews(settings)).toHaveLength(7);
 expect(resolveView(settings,'year')).toBe('year');
 toggleView(settings,'home',false);
 expect(resolveView(settings,'year')).toBe('day');
 expect(settings.defaultView).toBe('day');
 for(const view of availableViews(settings))toggleView(settings,view,false);
 expect(availableViews(settings)).toEqual(['memo']);
 toggleView(settings,'task',true);
 expect(resolveView(settings,'task')).toBe('task');
 expect(availableViews({disabledViews:['unknown','year']})).toHaveLength(7);
});
