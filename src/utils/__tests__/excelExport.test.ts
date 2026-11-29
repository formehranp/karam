import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  sanitizeSpreadsheetCell,
  exportTasksToCSV,
  exportTasksToXLS,
} from '../excelExport';
import { Task } from '../../types';

describe('excelExport formula injection protection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('prefixes dangerous formula triggers (=, +, -, @, \\t, \\r) with a single quote', () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeSpreadsheetCell('+1+1')).toBe('\'+1+1');
    expect(sanitizeSpreadsheetCell('-2+3')).toBe('\'-2+3');
    expect(sanitizeSpreadsheetCell('@SUM(1,1)')).toBe('\'@SUM(1,1)');
    expect(sanitizeSpreadsheetCell('\t=1+1')).toBe('\'\t=1+1');
    expect(sanitizeSpreadsheetCell('\r=1+1')).toBe('\'\r=1+1');
  });

  it('leaves safe strings and numbers untouched', () => {
    expect(sanitizeSpreadsheetCell('گزارش ماهانه کارام')).toBe('گزارش ماهانه کارام');
    expect(sanitizeSpreadsheetCell(42)).toBe('42');
    expect(sanitizeSpreadsheetCell('')).toBe('');
    expect(sanitizeSpreadsheetCell(null)).toBe('');
  });

  it('neutralizes formula payloads inside exported CSV and XLS blobs', async () => {
    const capturedBlobs: Blob[] = [];
    const mockAnchor = {
      href: '',
      download: '',
      click: vi.fn(),
      remove: vi.fn(),
    };

    vi.stubGlobal('URL', {
      createObjectURL: vi.fn((blob: Blob) => {
        capturedBlobs.push(blob);
        return 'blob:mock';
      }),
      revokeObjectURL: vi.fn(),
    });

    vi.stubGlobal('document', {
      createElement: vi.fn(() => mockAnchor),
      body: {
        appendChild: vi.fn(),
      },
    });

    const sampleTasks: Task[] = [
      {
        id: 't1',
        title: '=HYPERLINK("http://evil.example","کلیک")',
        description: '-cmd|"/C calc"!A0',
        dueDate: '1405-09-03',
        priority: 'high',
        category: 'work',
        completed: false,
        createdAt: 1763960000000,
      },
    ];

    exportTasksToCSV(sampleTasks, 'test-csv');
    exportTasksToXLS(sampleTasks, 'test-xls');

    expect(capturedBlobs).toHaveLength(2);

    const csvText = await capturedBlobs[0].text();
    expect(csvText).toContain(`"'=HYPERLINK(""http://evil.example"",""کلیک"")"`);
    expect(csvText).toContain(`"'-cmd|""/C calc""!A0"`);

    const xlsText = await capturedBlobs[1].text();
    expect(xlsText).toContain('<x:DisplayRightToLeft/>');
    expect(xlsText).toContain("'=HYPERLINK(&quot;http://evil.example&quot;,&quot;کلیک&quot;)");
    expect(xlsText).toContain("'-cmd|&quot;/C calc&quot;!A0");
  });
});
