import { crc32, deflateSync } from 'node:zlib';

/** Small deterministic PRNG so the seed produces the same bytes on every run. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rgb = [number, number, number];

export type Palette = { top: Rgb; bottom: Rgb; sun: Rgb; hills: Rgb };

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * A landscape-like picture: a vertical gradient sky, a soft sun and rolling hills, with a bit of
 * grain so it behaves like a photo (and weighs like one).
 */
export function landscapePng(width: number, height: number, colors: Palette, seed: number): Buffer {
  const rand = random(seed);
  const sunX = width * (0.25 + rand() * 0.5);
  const sunY = height * (0.25 + rand() * 0.15);
  const sunR = Math.min(width, height) * 0.09;
  const phase = rand() * Math.PI * 2;

  const raw = Buffer.alloc((width * 3 + 1) * height);
  let offset = 0;
  for (let y = 0; y < height; y++) {
    raw[offset++] = 0;
    const t = y / height;
    for (let x = 0; x < width; x++) {
      const horizon =
        height * (0.62 + 0.06 * Math.sin(x / (width / 5) + phase) + 0.03 * Math.sin(x / 70));
      let pixel: Rgb;
      if (y > horizon) {
        const depth = (y - horizon) / (height - horizon);
        pixel = colors.hills.map((c) => c * (1 - depth * 0.45)) as Rgb;
      } else {
        pixel = colors.top.map((c, i) => c + ((colors.bottom[i] ?? c) - c) * t) as Rgb;
        const distance = Math.hypot(x - sunX, y - sunY);
        if (distance < sunR * 3) {
          const glow = Math.max(0, 1 - distance / (sunR * 3)) ** 2;
          const core = distance < sunR ? 1 : glow;
          pixel = pixel.map((c, i) => c + ((colors.sun[i] ?? c) - c) * core) as Rgb;
        }
      }
      const grain = (rand() - 0.5) * 14;
      for (const c of pixel) raw[offset++] = Math.max(0, Math.min(255, Math.round(c + grain)));
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolor
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function pdfEscape(text: string): string {
  return text.replace(/[\\()]/g, (char) => `\\${char}`);
}

/** A plain text PDF: a title on the first page, then the given paragraphs, 40 lines per page. */
export function textPdf(title: string, lines: string[]): Buffer {
  const perPage = 40;
  const pages: string[][] = [];
  for (let i = 0; i < Math.max(lines.length, 1); i += perPage) {
    pages.push(lines.slice(i, i + perPage));
  }

  const objects: string[] = [];
  const add = (body: string) => objects.push(body);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); // pages tree, filled in below
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds: number[] = [];
  pages.forEach((pageLines, index) => {
    const ops = ['BT', '/F1 11 Tf', '14 TL', '56 760 Td'];
    if (index === 0) ops.push('/F2 20 Tf', `(${pdfEscape(title)}) Tj`, 'T*', 'T*', '/F1 11 Tf');
    for (const line of pageLines) ops.push(`(${pdfEscape(line)}) Tj`, 'T*');
    ops.push('ET', 'BT', '/F1 9 Tf', `540 30 Td (${index + 1} / ${pages.length}) Tj`, 'ET');
    const stream = ops.join('\n');
    add(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
    const contentId = objects.length;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R ` +
        '/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>',
    );
    pageIds.push(objects.length);
  });
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** CSV with a header and `rows` generated lines. */
export function csv(
  header: string[],
  rows: number,
  row: (i: number, rand: () => number) => string[],
) {
  const rand = random(rows);
  const lines = [header.join(',')];
  for (let i = 0; i < rows; i++) lines.push(row(i, rand).join(','));
  return Buffer.from(`${lines.join('\n')}\n`, 'utf8');
}

export function text(content: string): Buffer {
  return Buffer.from(content, 'utf8');
}
