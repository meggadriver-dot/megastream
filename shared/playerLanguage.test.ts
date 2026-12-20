import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consolidateAudioOptionsByLanguage,
  normalizeMediaLanguage,
} from './playerUrl.ts';
import { pickNextPlayableCandidate } from './playerFailover.ts';
import type { PlayerAudioOption } from './types.ts';

const option = (
  id: string,
  lang: string,
  streamUrl: string,
  streamKind: PlayerAudioOption['streamKind'],
  backupStreams?: PlayerAudioOption['backupStreams']
): PlayerAudioOption => ({
  id,
  lang,
  label: lang,
  languageLabel: lang,
  streamUrl,
  streamKind,
  ...(backupStreams ? { backupStreams } : {}),
});

test('normalizes common language aliases and regional tags', () => {
  assert.equal(normalizeMediaLanguage('pt-BR'), 'pt');
  assert.equal(normalizeMediaLanguage('pob'), 'pt');
  assert.equal(normalizeMediaLanguage('en_US'), 'en');
  assert.equal(normalizeMediaLanguage('eng'), 'en');
  assert.equal(normalizeMediaLanguage('es-ES'), 'es');
  assert.equal(normalizeMediaLanguage('zh-Hant'), 'zh');
  assert.equal(normalizeMediaLanguage('pt-sub'), 'auto');
  assert.equal(normalizeMediaLanguage('sub'), 'auto');
  assert.equal(normalizeMediaLanguage('legendado'), 'auto');
  assert.equal(normalizeMediaLanguage(''), '');
});

test('keeps iframe providers as same-language fallbacks behind direct streams', () => {
  const result = consolidateAudioOptionsByLanguage([
    option('iframe-pt', 'pt-br', 'https://embed.example/watch', 'iframe'),
    option('hls-pt', 'pob', 'https://cdn.example/master.m3u8', 'hls'),
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].streamUrl, 'https://cdn.example/master.m3u8');
  assert.deepEqual(result[0].backupStreams, [
    { streamUrl: 'https://embed.example/watch', streamKind: 'iframe' },
  ]);
});

test('does not infer English for streams with unknown language metadata', () => {
  const result = consolidateAudioOptionsByLanguage([
    option('unknown', 'auto', 'https://cdn.example/video.mp4', 'video'),
  ]);

  assert.equal(result[0].lang, 'auto');
  assert.equal(result[0].languageLabel, 'Idioma não informado');
  assert.equal(result[0].lang, 'auto');
});

test('failover tries same-language backup before switching audio language', () => {
  const audioOptions = [
    option('pt', 'pt', 'https://cdn.example/pt.m3u8', 'hls', [
      { streamUrl: 'https://embed.example/pt', streamKind: 'iframe' },
    ]),
    option('en', 'en', 'https://cdn.example/en.m3u8', 'hls'),
  ];

  const next = pickNextPlayableCandidate({
    activeOptionId: 'pt',
    activeStreamUrl: 'https://cdn.example/pt.m3u8',
    audioOptions,
    failedAudioIds: new Set(),
    failedStreamUrls: new Set(),
  });

  assert.equal(next?.kind, 'backup');
  assert.equal(next?.targetOptionId, 'pt');
  assert.equal(next?.streamKind, 'iframe');
  assert.equal(next?.switchedLanguage, false);
});


test('failover skips failed same-language backups before changing language', () => {
  const audioOptions = [
    option('pt', 'pt', 'https://cdn.example/pt.m3u8', 'hls', [
      { streamUrl: 'https://embed.example/pt-a', streamKind: 'iframe' },
      { streamUrl: 'https://cdn.example/pt-b.m3u8', streamKind: 'hls' },
    ]),
    option('en', 'en', 'https://cdn.example/en.m3u8', 'hls'),
  ];

  const next = pickNextPlayableCandidate({
    activeOptionId: 'pt',
    activeStreamUrl: 'https://cdn.example/pt.m3u8',
    audioOptions,
    failedAudioIds: new Set(),
    failedStreamUrls: new Set(['https://embed.example/pt-a']),
  });

  assert.equal(next?.kind, 'backup');
  assert.equal(next?.targetOptionId, 'pt');
  assert.equal(next?.streamUrl, 'https://cdn.example/pt-b.m3u8');
  assert.equal(next?.switchedLanguage, false);
});

test('failover switches language only after all same-language backups fail', () => {
  const audioOptions = [
    option('pt', 'pt', 'https://cdn.example/pt.m3u8', 'hls', [
      { streamUrl: 'https://embed.example/pt', streamKind: 'iframe' },
    ]),
    option('en', 'en', 'https://cdn.example/en.m3u8', 'hls'),
  ];

  const next = pickNextPlayableCandidate({
    activeOptionId: 'pt',
    activeStreamUrl: 'https://cdn.example/pt.m3u8',
    audioOptions,
    failedAudioIds: new Set(),
    failedStreamUrls: new Set(['https://embed.example/pt']),
  });

  assert.equal(next?.kind, 'audio');
  assert.equal(next?.targetOptionId, 'en');
  assert.equal(next?.switchedLanguage, true);
});

test('failover returns null when every source is exhausted', () => {
  const audioOptions = [
    option('pt', 'pt', 'https://cdn.example/pt.m3u8', 'hls'),
    option('en', 'en', 'https://cdn.example/en.m3u8', 'hls'),
  ];

  const next = pickNextPlayableCandidate({
    activeOptionId: 'pt',
    activeStreamUrl: 'https://cdn.example/pt.m3u8',
    audioOptions,
    failedAudioIds: new Set(['en']),
    failedStreamUrls: new Set(['https://cdn.example/en.m3u8']),
  });

  assert.equal(next, null);
});
