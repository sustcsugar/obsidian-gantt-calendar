import { readFileSync } from 'fs';
import { join } from 'path';

const css = readFileSync(join(__dirname, '../src/styles/components/sidebar.css'), 'utf8');

describe('TSK-224 memo tab button uses the same inactive background as sibling tabs', () => {
	it('resets the button background and keeps hover/active washes', () => {
		expect(css).toMatch(/\.gc-sidebar__tab-bar button\.gc-sidebar__tab-btn\s*\{[^}]*background:\s*transparent/);
		expect(css).toMatch(/button\.gc-sidebar__tab-btn:hover\s*\{[^}]*--gc-hover-wash/);
		expect(css).toMatch(/button\.gc-sidebar__tab-btn\.gc-sidebar__tab-btn--active[^}]*\{[^}]*--gc-active-wash/);
	});
});
