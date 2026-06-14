import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { downloadDataUrl } from '@/utils/download';

/** Render a DOM node to a PNG and download it. */
export async function exportPng(node: HTMLElement, filename: string): Promise<void> {
  const dataUrl = await toPng(node);
  downloadDataUrl(filename, dataUrl);
}

/** Render a DOM node to a PNG, embed it in a one-page PDF sized to the node, and save it. */
export async function exportPdf(node: HTMLElement, filename: string): Promise<void> {
  const width = node.offsetWidth;
  const height = node.offsetHeight;
  if (width === 0 || height === 0) {
    throw new Error('Cannot export PDF: the dashboard has no on-screen size.');
  }
  const dataUrl = await toPng(node);
  const pdf = new jsPDF({
    orientation: width >= height ? 'landscape' : 'portrait',
    unit: 'px',
    format: [width, height],
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
  pdf.save(filename);
}
