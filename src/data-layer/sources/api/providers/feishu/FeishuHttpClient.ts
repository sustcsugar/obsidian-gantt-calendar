import type { FetchFunction, HttpResponse } from './FeishuTypes';

export class FeishuHttpClient {
    static async fetch(url: string, options: Parameters<FetchFunction>[1], fetchFn?: FetchFunction): Promise<HttpResponse> {
        if (!fetchFn) throw new Error('Missing sync transport');
        return fetchFn(url, options);
    }

    static async parseResponse<T>(response: HttpResponse): Promise<T> {
        if (response.status >= 400) throw new Error(`HTTP ${response.status}`);
        try { return JSON.parse(response.text) as T; }
        catch { throw new Error('Invalid Feishu response'); }
    }
}
