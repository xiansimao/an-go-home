import { assetManager, JsonAsset } from 'cc';
import { EXTRA_ASSET, EXTRA_BUNDLE, parseLevelPack } from '../core/level-pack';
import type { Level } from '../core/board';

export function loadOrdinaryBundle(): Promise<readonly Level[]> {
  return new Promise((resolve, reject) => {
    assetManager.loadBundle(EXTRA_BUNDLE, (bundleError, bundle) => {
      if (bundleError || !bundle) { reject(bundleError ?? new Error('Bundle missing')); return; }
      bundle.load(EXTRA_ASSET, JsonAsset, (assetError, asset) => {
        if (assetError || !asset) { reject(assetError ?? new Error('Level asset missing')); return; }
        try { resolve(parseLevelPack(asset.json)); } catch (error) { reject(error); }
      });
    });
  });
}
