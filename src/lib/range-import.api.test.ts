import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, clearAccessToken, setToken, setWorkspaceId } from '../api';

afterEach(() => {
  clearAccessToken();
  vi.unstubAllGlobals();
});

function respond(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('range import API client', () => {
  it('uses the range-import routes for upload, paste, mapping, preview, decisions, and commit', async () => {
    setToken('token');
    setWorkspaceId('workspace-1');
    const calls: { url: string; method: string; body: RequestInit['body']; type: string | null }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const headers = new Headers(init.headers);
        calls.push({ url, method: init.method ?? 'GET', body: init.body, type: headers.get('Content-Type') });
        return respond({ id: '11111111-1111-4111-8111-111111111111' });
      }),
    );

    const file = new File(['sheet'], 'range.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    await api.createRangeImportFromFile(file);
    await api.createRangeImportFromPaste('Style #\nHS-1');
    await api.getRangeImport('11111111-1111-4111-8111-111111111111');
    await api.updateRangeImport('11111111-1111-4111-8111-111111111111', {
      columns: [{ index: 0, field: 'styleNumber' }],
      dateOrder: 'day-first',
    });
    await api.previewRangeImport('11111111-1111-4111-8111-111111111111');
    await api.decideRangeImportDuplicate('11111111-1111-4111-8111-111111111111', {
      groupId: 'HS1',
      action: { type: 'skip-all' },
    });
    await api.decideRangeImportConflict('11111111-1111-4111-8111-111111111111', {
      styleId: 'style-1',
      field: 'quantity',
      rowNumber: 2,
      choice: 'keep-existing',
    });
    await api.commitRangeImport('11111111-1111-4111-8111-111111111111', 'a'.repeat(64));

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'POST /api/v1/range-imports',
      'POST /api/v1/range-imports',
      'GET /api/v1/range-imports/11111111-1111-4111-8111-111111111111',
      'PATCH /api/v1/range-imports/11111111-1111-4111-8111-111111111111',
      'POST /api/v1/range-imports/11111111-1111-4111-8111-111111111111/preview',
      'PATCH /api/v1/range-imports/11111111-1111-4111-8111-111111111111/decisions/duplicates',
      'PATCH /api/v1/range-imports/11111111-1111-4111-8111-111111111111/decisions/conflicts',
      'POST /api/v1/range-imports/11111111-1111-4111-8111-111111111111/commit',
    ]);
    expect(calls[0]?.body).toBeInstanceOf(FormData);
    expect((calls[0]?.body as FormData).get('file')).toBeInstanceOf(File);
    expect(calls[0]?.type).toBeNull();
    expect(calls[1]?.body).toBe(JSON.stringify({ text: 'Style #\nHS-1' }));
    expect(JSON.parse(String(calls[3]?.body))).toEqual({
      columns: [{ index: 0, field: 'styleNumber' }],
      dateOrder: 'day-first',
    });
    expect(calls[4]?.body).toBe('{}');
    expect(calls[7]?.body).toBe(JSON.stringify({ previewToken: 'a'.repeat(64) }));
  });
});
