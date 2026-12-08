import { crc32, deflateRawSync } from 'node:zlib';

/** One entry of a zip written by hand — what no well-behaved tool would write. */
export interface RawEntry {
  readonly name: string;
  readonly data: Buffer;
  /** `0` stored, `8` deflated (the default). */
  readonly method?: 0 | 8;
  /** The external attributes, `mode << 16` on Unix — a symbolic link is `0o120777 << 16`. */
  readonly externalAttributes?: number;
  /** The CRC-32 the headers claim — the real one by default. */
  readonly crc?: number;
  /** The uncompressed size the headers claim — the real one by default. */
  readonly declaredSize?: number;
}

/**
 * A zip of [entries] as bytes, every field of every header ours to choose: names with `..`, `\`, `/`
 * at the start, a symbolic link, a wrong CRC, a size that lies (plan 33, B-12). Version 2.0, no
 * descriptor, no zip64 — the simplest archive every reader accepts.
 */
export function rawZip(entries: readonly RawEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const method = entry.method ?? 8;
    const body = method === 8 ? deflateRawSync(entry.data) : entry.data;
    const crc = entry.crc ?? crc32(entry.data);
    const size = entry.declaredSize ?? entry.data.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc >>> 0, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc >>> 0, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE((entry.externalAttributes ?? 0o100644 << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
