import { describe, expect, it } from 'vitest';
import { importer } from '@coderline/alphatab';
import {
  TAB_FILE_ACCEPT,
  readTabFile,
  unreadableFileMessage,
} from '../../src/player/tabFiles';
import { fixtureBytes } from './fixtures';

describe('opening a tab file from the visitor\'s device (task goal 1)', () => {
  it('offers Guitar Pro and MusicXML files in the file picker', () => {
    const accepted = TAB_FILE_ACCEPT.split(',');
    for (const extension of ['.gp3', '.gp4', '.gp5', '.gpx', '.gp', '.musicxml']) {
      expect(accepted).toContain(extension);
    }
  });

  it('reads the picked file as the same bytes alphaTab then loads', async () => {
    const onDisk = fixtureBytes('demo-groove.gp');
    const file = new File([onDisk as BlobPart], 'demo-groove.gp');

    const bytes = await readTabFile(file);

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes).toEqual(onDisk);
    // Guitar Pro 7+ files are zip archives, which start with "PK".
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
    expect(importer.ScoreLoader.loadScoreFromBytes(bytes).title).toBe('Kitlight demo groove');
  });
});

describe('an unreadable file shows a plain message (task goal 6)', () => {
  it('names the file and the formats that can be opened', () => {
    expect(unreadableFileMessage('lyrics.pdf')).toBe(
      'Kitlight couldn\'t read “lyrics.pdf”. Open a Guitar Pro file (.gp3, .gp4, .gp5, .gpx, .gp) or a MusicXML file.',
    );
  });
});
