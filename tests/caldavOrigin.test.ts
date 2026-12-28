import { requestUrl } from 'obsidian';
import { CalDAVClient } from '../src/data-layer/sources/caldav/CalDAVClient';

jest.mock('obsidian', () => ({ requestUrl: jest.fn() }));

const url = 'https://calendar.example/dav/';
const transport = jest.mocked(requestUrl);

beforeEach(() => {
	transport.mockReset().mockResolvedValue({ status: 204, text: '' } as Awaited<ReturnType<typeof requestUrl>>);
});

it.each(['https://other.example/event', 'http://calendar.example/event', 'https://calendar.example:8443/event'])(
	'keeps authenticated event operations on the configured origin for %s', async event => {
		const client = new CalDAVClient({ url, accessToken: 'fake' });
		expect((await client.updateEvent(event, 'synthetic')).success).toBe(false);
		expect((await client.deleteEvent(event)).success).toBe(false);
		expect((await client.getEvent(event)).success).toBe(false);
		expect(transport).not.toHaveBeenCalled();
	}
);

it('preserves same-origin calendar writes', async () => {
	const client = new CalDAVClient({ url, accessToken: 'fake' });
	expect((await client.updateEvent(url + 'event.ics', 'synthetic')).success).toBe(true);
	expect(transport).toHaveBeenCalledWith(expect.objectContaining({
		url: url + 'event.ics', method: 'PUT', body: 'synthetic',
		headers: { Authorization: 'Bearer fake', 'Content-Type': 'text/calendar; charset=utf-8' },
	}));
});
