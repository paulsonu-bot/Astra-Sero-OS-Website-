export const ASTRA_VAULT_ROOT_FOLDER_ID = '1-XwOjUh5J-KbdgsMunjzyEp0v0eOHiDd';

export type VaultCategory =
  | 'Transitions'
  | 'Light & Flare Overlays'
  | 'Stock Footage'
  | '3D & Motion'
  | 'Callouts & MOGRT'
  | 'Fonts'
  | 'SFX & Audio'
  | 'Luxury Bundles'
  | 'Other';

export interface VaultAsset {
  id: string;
  name: string;
  mimeType: string;
  ext: string;
  sizeBytes: number;
  folderId: string;
  folderName: string;
  path: string;
  category: VaultCategory;
  tags: string[];
  browserPlayable: boolean;
  browserMediaType: 'video' | 'image' | 'audio' | 'font' | 'project' | 'archive';
  webViewLink: string;
  thumbnailLink: string | null;
  downloadUrl: string;
}

export interface VaultFolderSummary {
  id: string;
  name: string;
  path: string;
  category: VaultCategory;
  count: number;
}

interface DriveFileItem {
  id?: string;
  name?: string;
  mimeType?: string;
  size?: string;
  parents?: string[];
  webContentLink?: string;
  webViewLink?: string;
  thumbnailLink?: string;
}

interface VaultCacheState {
  assets: VaultAsset[];
  folders: VaultFolderSummary[];
  syncedAt: number;
  exactError: string | null;
}

const VAULT_CACHE_TTL_MS = 15 * 60 * 1000;
const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

let vaultCache: VaultCacheState = {
  assets: [],
  folders: [],
  syncedAt: 0,
  exactError: null,
};

let inflightSync: Promise<VaultCacheState> | null = null;

export function resolveDriveApiKey(): string {
  return (
    process.env.DRIVE_API_KEY ||
    process.env.YT_ANALYTICS_API_KEY ||
    process.env.YOUTUBE_API_KEY ||
    ''
  ).trim();
}

function classifyVaultCategory(folderPath: string, fileName: string, mimeType: string): VaultCategory {
  const combined = `${folderPath} ${fileName}`.toLowerCase();
  if (/transition|whip|glitch|zoom|warp|slide|matte/.test(combined)) return 'Transitions';
  if (/light|flare|leak|bokeh|glow|overlay|film burn|dust|spark|particle/.test(combined)) {
    return 'Light & Flare Overlays';
  }
  if (/stock|footage|reel|clip|b-roll|broll|video|4k/.test(combined)) return 'Stock Footage';
  if (/3d|hand|render|object|blender/.test(combined)) return '3D & Motion';
  if (/callout|mogrt|title|lower third|caption|hud|aep|prproj|premiere|after effects/.test(combined)) {
    return 'Callouts & MOGRT';
  }
  if (/font|type|serif|sans|ttf|otf|woff/.test(combined) || /\.(ttf|otf|woff2?)$/i.test(fileName)) {
    return 'Fonts';
  }
  if (/sfx|sound|audio|whoosh|riser|hit|boom|music|ambient/.test(combined) || mimeType.startsWith('audio/')) {
    return 'SFX & Audio';
  }
  if (/luxury|deluxe|bundle|preset|lut|pack/.test(combined)) return 'Luxury Bundles';
  return 'Other';
}

function detectExtension(name: string): string {
  const match = name.match(/\.([a-zA-Z0-9]{1,8})$/);
  return match ? match[1].toLowerCase() : '';
}

function classifyMediaType(
  ext: string,
  mimeType: string,
): { mediaType: VaultAsset['browserMediaType']; playable: boolean } {
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    return {
      mediaType: 'video',
      playable: ['mp4', 'webm', 'm4v'].includes(ext) || mime === 'video/mp4' || mime === 'video/webm',
    };
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    return { mediaType: 'image', playable: true };
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'aac', 'm4a', 'flac'].includes(ext)) {
    return { mediaType: 'audio', playable: true };
  }
  if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) {
    return { mediaType: 'font', playable: false };
  }
  if (['zip', 'rar', '7z'].includes(ext)) {
    return { mediaType: 'archive', playable: false };
  }
  return { mediaType: 'project', playable: false };
}

function tokenizeTags(folderPath: string, fileName: string): string[] {
  return Array.from(
    new Set(
      `${folderPath} ${fileName}`
        .toLowerCase()
        .replace(/\.[a-z0-9]+$/i, '')
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2),
    ),
  ).slice(0, 24);
}

async function fetchDriveFolderChildren(
  folderId: string,
  apiKey: string,
  maxPages = 6,
): Promise<{ items: DriveFileItem[]; error: string | null }> {
  const items: DriveFileItem[] = [];
  let pageToken = '';
  let pageCount = 0;

  while (pageCount < maxPages) {
    pageCount += 1;
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`,
      fields:
        'nextPageToken,files(id,name,mimeType,size,parents,webContentLink,webViewLink,thumbnailLink)',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      key: apiKey,
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        let detail = bodyText.slice(0, 240);
        try {
          const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
          if (parsed?.error?.message) detail = parsed.error.message;
        } catch {
          // keep slice
        }
        return {
          items,
          error: `[HTTP ${res.status}] Google Drive API error: ${detail || res.statusText}`,
        };
      }
      const data = (await res.json()) as {
        nextPageToken?: string;
        files?: DriveFileItem[];
      };
      if (Array.isArray(data.files)) {
        items.push(...data.files);
      }
      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    } catch (err) {
      return {
        items,
        error: err instanceof Error ? err.message : 'Google Drive network timeout',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return { items, error: null };
}

export async function getAstraVaultIndex(forceRefresh = false): Promise<{
  ok: boolean;
  keyPresent: boolean;
  totalAssets: number;
  folderCount: number;
  folders: VaultFolderSummary[];
  assets: VaultAsset[];
  syncedAt: number;
  cached: boolean;
  exactError: string | null;
}> {
  const apiKey = resolveDriveApiKey();
  if (!apiKey) {
    return {
      ok: false,
      keyPresent: false,
      totalAssets: 0,
      folderCount: 0,
      folders: [],
      assets: [],
      syncedAt: vaultCache.syncedAt,
      cached: false,
      exactError:
        'DRIVE_API_KEY (or YT_ANALYTICS_API_KEY) is not configured in server Secrets.',
    };
  }

  const cacheFresh =
    !forceRefresh &&
    vaultCache.assets.length > 0 &&
    Date.now() - vaultCache.syncedAt < VAULT_CACHE_TTL_MS;

  if (cacheFresh) {
    return {
      ok: true,
      keyPresent: true,
      totalAssets: vaultCache.assets.length,
      folderCount: vaultCache.folders.length,
      folders: vaultCache.folders,
      assets: vaultCache.assets,
      syncedAt: vaultCache.syncedAt,
      cached: true,
      exactError: vaultCache.exactError,
    };
  }

  if (inflightSync) {
    const state = await inflightSync;
    return {
      ok: state.assets.length > 0 || !state.exactError,
      keyPresent: true,
      totalAssets: state.assets.length,
      folderCount: state.folders.length,
      folders: state.folders,
      assets: state.assets,
      syncedAt: state.syncedAt,
      cached: false,
      exactError: state.exactError,
    };
  }

  inflightSync = (async () => {
    const queue: Array<{ id: string; name: string; path: string; depth: number }> = [
      {
        id: ASTRA_VAULT_ROOT_FOLDER_ID,
        name: 'Astra Editing & Graphics Bundle',
        path: 'Astra Vault',
        depth: 0,
      },
    ];
    const visitedFolders = new Set<string>([ASTRA_VAULT_ROOT_FOLDER_ID]);
    const collectedAssets: VaultAsset[] = [];
    const folderMap = new Map<string, VaultFolderSummary>();
    let firstError: string | null = null;

    const MAX_FOLDERS = 120;
    const MAX_ASSETS = 7500;
    let processedFolders = 0;

    while (queue.length > 0 && processedFolders < MAX_FOLDERS && collectedAssets.length < MAX_ASSETS) {
      const batch = queue.splice(0, 4);
      const results = await Promise.all(
        batch.map(async (folder) => {
          processedFolders += 1;
          const res = await fetchDriveFolderChildren(folder.id, apiKey);
          return { folder, ...res };
        }),
      );

      for (const { folder, items, error } of results) {
        if (error && !firstError) {
          firstError = error;
        }
        for (const item of items) {
          if (!item.id || !item.name) continue;
          const mimeType = item.mimeType || 'application/octet-stream';
          if (mimeType === DRIVE_FOLDER_MIME) {
            if (folder.depth < 3 && !visitedFolders.has(item.id)) {
              visitedFolders.add(item.id);
              const nextPath = `${folder.path} / ${item.name}`;
              queue.push({
                id: item.id,
                name: item.name,
                path: nextPath,
                depth: folder.depth + 1,
              });
              folderMap.set(item.id, {
                id: item.id,
                name: item.name,
                path: nextPath,
                category: classifyVaultCategory(nextPath, item.name, mimeType),
                count: 0,
              });
            }
          } else {
            const ext = detectExtension(item.name);
            const { mediaType, playable } = classifyMediaType(ext, mimeType);
            const category = classifyVaultCategory(folder.path, item.name, mimeType);
            const sizeBytes = Number(item.size) || 0;
            collectedAssets.push({
              id: item.id,
              name: item.name,
              mimeType,
              ext,
              sizeBytes,
              folderId: folder.id,
              folderName: folder.name,
              path: `${folder.path} / ${item.name}`,
              category,
              tags: tokenizeTags(folder.path, item.name),
              browserPlayable: playable,
              browserMediaType: mediaType,
              webViewLink:
                item.webViewLink || `https://drive.google.com/file/d/${item.id}/view`,
              thumbnailLink: item.thumbnailLink || null,
              downloadUrl: `/api/vault/file/${encodeURIComponent(item.id)}`,
            });
            const existingFolder = folderMap.get(folder.id);
            if (existingFolder) {
              existingFolder.count += 1;
            }
          }
        }
      }
    }

    const nextState: VaultCacheState = {
      assets: collectedAssets,
      folders: Array.from(folderMap.values()).sort((a, b) => b.count - a.count),
      syncedAt: Date.now(),
      exactError: collectedAssets.length > 0 ? null : firstError,
    };
    vaultCache = nextState;
    return nextState;
  })();

  try {
    const state = await inflightSync;
    return {
      ok: state.assets.length > 0 || !state.exactError,
      keyPresent: true,
      totalAssets: state.assets.length,
      folderCount: state.folders.length,
      folders: state.folders,
      assets: state.assets,
      syncedAt: state.syncedAt,
      cached: false,
      exactError: state.exactError,
    };
  } finally {
    inflightSync = null;
  }
}

export function filterVaultAssets(
  assets: VaultAsset[],
  query = '',
  category = 'All',
  limit = 60,
): VaultAsset[] {
  const tokens = query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const filtered = assets.filter((asset) => {
    if (category && category !== 'All' && asset.category !== category) {
      return false;
    }
    if (tokens.length === 0) return true;
    const hay = `${asset.name} ${asset.folderName} ${asset.path} ${asset.category} ${asset.ext}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
  return filtered.slice(0, Math.max(1, Math.min(200, limit)));
}

export function matchVaultAssetsForTopic(
  assets: VaultAsset[],
  topic: string,
  style = 'velvet-cinema',
  limit = 10,
): {
  transitions: VaultAsset[];
  overlays: VaultAsset[];
  stock: VaultAsset[];
  fonts: VaultAsset[];
  sfx: VaultAsset[];
  callouts: VaultAsset[];
  recommended: VaultAsset[];
} {
  const topicWords = `${topic} ${style}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scoreAsset = (asset: VaultAsset): number => {
    let score = asset.browserPlayable ? 4 : 1;
    const hay = `${asset.name} ${asset.path}`.toLowerCase();
    for (const w of topicWords) {
      if (hay.includes(w)) score += 6;
    }
    if (/luxury|gold|dark|cinematic|glitch|flare|whoosh|smooth/.test(hay)) score += 3;
    return score;
  };

  const pick = (cat: VaultCategory, count: number) =>
    assets
      .filter((a) => a.category === cat)
      .sort((a, b) => scoreAsset(b) - scoreAsset(a))
      .slice(0, count);

  const transitions = pick('Transitions', Math.max(2, Math.floor(limit / 3)));
  const overlays = pick('Light & Flare Overlays', Math.max(2, Math.floor(limit / 3)));
  const stock = pick('Stock Footage', Math.max(2, Math.floor(limit / 3)));
  const fonts = pick('Fonts', 2);
  const sfx = pick('SFX & Audio', 2);
  const callouts = pick('Callouts & MOGRT', 2);

  const seen = new Set<string>();
  const recommended: VaultAsset[] = [];
  for (const group of [overlays, transitions, stock, sfx, fonts, callouts]) {
    for (const item of group) {
      if (!seen.has(item.id) && recommended.length < limit) {
        seen.add(item.id);
        recommended.push(item);
      }
    }
  }

  return { transitions, overlays, stock, fonts, sfx, callouts, recommended };
}
