// Guitar Pro 3-5, Guitar Pro 6 (.gpx), Guitar Pro 7+ (.gp) and MusicXML
// (plain .musicxml/.xml and compressed .mxl) are the formats alphaTab's importers read.
export const TAB_FILE_EXTENSIONS = [
  '.gp3',
  '.gp4',
  '.gp5',
  '.gpx',
  '.gp',
  '.musicxml',
  '.xml',
  '.mxl',
] as const;

export const TAB_FILE_ACCEPT = TAB_FILE_EXTENSIONS.join(',');

export const SUPPORTED_FORMATS_TEXT = 'a Guitar Pro file (.gp3, .gp4, .gp5, .gpx, .gp) or a MusicXML file';

/** Reads the file on this device into memory; nothing is uploaded. */
export async function readTabFile(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export function unreadableFileMessage(fileName: string): string {
  return `Kitlight couldn't read “${fileName}”. Open ${SUPPORTED_FORMATS_TEXT}.`;
}
