#!/usr/bin/env node
/**
 * Script de transcodage réel multi-débits (FFmpeg libopus 192 / 128 / 64 kbps)
 * pour toutes les pistes du catalogue Supabase `public.tracks`.
 *
 * Usage :
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/transcode-catalog-variants.mjs
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const execFileAsync = promisify(execFile);

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Variables requises : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (clé serveur privilégiée).'
  );
  process.exit(1);
}

const sb = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const TIERS = [
  { key: 'opus192', bitrate: '192k', fileName: 'opus-192.ogg' },
  { key: 'opus128', bitrate: '128k', fileName: 'opus-128.ogg' },
  { key: 'opus64', bitrate: '64k', fileName: 'opus-64.ogg' },
];

async function run() {
  await execFileAsync('ffmpeg', ['-version'], { timeout: 5000 });

  const { data: tracks, error } = await sb
    .from('tracks')
    .select('id, app_track_id, title, stream_url, master_audio_url, audio_variants')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Lecture public.tracks impossible : ${error.message}`);
  }

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'drop-transcode-'));
  console.log(`Catalogue chargé : ${tracks.length} pistes. Dossier temporaire : ${tmpRoot}`);

  for (const row of tracks) {
    const existing = row.audio_variants || {};
    if (existing.opus192 && existing.opus128 && existing.opus64) {
      console.log(`[SKIP] ${row.title} déjà transcodé (192/128/64).`);
      continue;
    }

    const sourceUrl = row.master_audio_url || row.stream_url;
    if (!sourceUrl || !sourceUrl.startsWith('http')) {
      console.warn(`[WARN] ${row.title} ignoré (URL audio absente).`);
      continue;
    }

    const safeId = String(row.app_track_id || row.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const srcPath = path.join(tmpRoot, `${safeId}.source`);
    const resp = await fetch(sourceUrl);
    if (!resp.ok) {
      console.warn(`[WARN] Téléchargement source HTTP ${resp.status} pour ${row.title}`);
      continue;
    }
    const srcBuf = Buffer.from(await resp.arrayBuffer());
    await fs.writeFile(srcPath, srcBuf);

    const nextVariants = {
      lossless: sourceUrl,
      ...existing,
    };

    for (const tier of TIERS) {
      const outPath = path.join(tmpRoot, `${safeId}_${tier.fileName}`);
      await execFileAsync(
        'ffmpeg',
        [
          '-hide_banner',
          '-y',
          '-i',
          srcPath,
          '-vn',
          '-map_metadata',
          '-1',
          '-c:a',
          'libopus',
          '-b:a',
          tier.bitrate,
          '-vbr',
          'on',
          '-compression_level',
          '10',
          '-ar',
          '48000',
          '-ac',
          '2',
          outPath,
        ],
        { timeout: 120_000 }
      );

      const encodedBuf = await fs.readFile(outPath);
      const storagePath = `variants/${safeId}/${tier.fileName}`;
      const { error: upErr } = await sb.storage
        .from('audio_files')
        .upload(storagePath, encodedBuf, {
          cacheControl: '31536000',
          upsert: true,
          contentType: 'audio/ogg',
        });

      if (upErr) {
        console.error(`[ERR] Upload ${storagePath} : ${upErr.message}`);
        continue;
      }

      const { data: pub } = sb.storage.from('audio_files').getPublicUrl(storagePath);
      nextVariants[tier.key] = pub.publicUrl;
      console.log(
        `  -> ${row.title} [${tier.key}] ${(encodedBuf.length / 1024).toFixed(0)} Ko (source ${(srcBuf.length / 1024).toFixed(0)} Ko)`
      );
    }

    const { error: updErr } = await sb
      .from('tracks')
      .update({
        master_audio_url: sourceUrl,
        audio_variants: nextVariants,
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);

    if (updErr) {
      console.error(`[ERR] Update tracks ${row.id} : ${updErr.message}`);
    }
  }

  await fs.rm(tmpRoot, { recursive: true, force: true });
  console.log('Transcodage multi-débits terminé avec succès.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
