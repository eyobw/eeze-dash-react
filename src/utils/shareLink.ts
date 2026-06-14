import type { DashboardState, DashboardRestorePayload } from '@/types';
import { serializeDashboard, parseDashboardFile } from '@/utils/dashboardFile';

/** Max length of the encoded fragment payload; above this, sharing is refused. */
export const MAX_SHARE_PAYLOAD = 64_000;

function bytesToBase64url(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function streamFromBytes(bytes: Uint8Array): ReadableStream<Uint8Array<ArrayBuffer>> {
  const chunk = new Uint8Array(bytes.length);
  chunk.set(bytes);
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(chunk);
      controller.close();
    },
  });
}

async function gzip(text: string): Promise<Uint8Array> {
  const input = new TextEncoder().encode(text);
  const stream = streamFromBytes(input).pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array): Promise<string> {
  const stream = streamFromBytes(bytes).pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Encode the dashboard to a fragment payload. Scheme prefix: '1' gzip, '0' raw. */
export async function encodeDashboard(state: DashboardState): Promise<string> {
  const json = serializeDashboard(state);
  if (typeof CompressionStream !== 'undefined') {
    return `1${bytesToBase64url(await gzip(json))}`;
  }
  return `0${bytesToBase64url(new TextEncoder().encode(json))}`;
}

/** Decode a fragment payload back to a validated restore payload, or null. */
export async function decodeDashboard(payload: string): Promise<DashboardRestorePayload | null> {
  try {
    const scheme = payload[0];
    const bytes = base64urlToBytes(payload.slice(1));
    let json: string;
    if (scheme === '1') json = await gunzip(bytes);
    else if (scheme === '0') json = new TextDecoder().decode(bytes);
    else return null;
    const result = parseDashboardFile(json);
    return result.ok ? result.payload : null;
  } catch {
    return null;
  }
}
