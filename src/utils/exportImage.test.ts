import { describe, it, expect, vi, beforeEach } from 'vitest';

const { toPng, addImage, save, jsPDFCtor, downloadDataUrl } = vi.hoisted(() => {
  const toPng = vi.fn(async () => 'data:image/png;base64,AAAA');
  const addImage = vi.fn();
  const save = vi.fn();
  const jsPDFCtor = vi.fn(() => ({ addImage, save }));
  const downloadDataUrl = vi.fn();
  return { toPng, addImage, save, jsPDFCtor, downloadDataUrl };
});

vi.mock('html-to-image', () => ({ toPng }));
vi.mock('jspdf', () => ({ jsPDF: jsPDFCtor }));
vi.mock('@/utils/download', () => ({ downloadDataUrl }));

import { exportPng, exportPdf } from './exportImage';

function fakeNode(): HTMLElement {
  const el = document.createElement('div');
  Object.defineProperty(el, 'offsetWidth', { value: 800, configurable: true });
  Object.defineProperty(el, 'offsetHeight', { value: 400, configurable: true });
  return el;
}

beforeEach(() => vi.clearAllMocks());

describe('exportPng', () => {
  it('renders the node to PNG and downloads it', async () => {
    const node = fakeNode();
    await exportPng(node, 'dash.png');
    expect(toPng).toHaveBeenCalledWith(node);
    expect(downloadDataUrl).toHaveBeenCalledWith('dash.png', 'data:image/png;base64,AAAA');
  });
});

describe('exportPdf', () => {
  it('renders the node to PNG, embeds it in a PDF, and saves it', async () => {
    const node = fakeNode();
    await exportPdf(node, 'dash.pdf');
    expect(toPng).toHaveBeenCalledWith(node);
    expect(jsPDFCtor).toHaveBeenCalledWith({ orientation: 'landscape', unit: 'px', format: [800, 400] });
    expect(addImage).toHaveBeenCalledWith('data:image/png;base64,AAAA', 'PNG', 0, 0, 800, 400);
    expect(save).toHaveBeenCalledWith('dash.pdf');
  });

  it('rejects when the node has no on-screen size', async () => {
    const el = document.createElement('div'); // offsetWidth/offsetHeight default to 0 in jsdom
    await expect(exportPdf(el, 'dash.pdf')).rejects.toThrow();
    expect(toPng).not.toHaveBeenCalled();
  });
});
