import { describe, expect, it } from 'vitest';
import { resolveAssetPath } from './server.js';

describe('resolveAssetPath', () => {
  it('keeps asset requests inside the viewer build', () => {
    expect(resolveAssetPath('/viewer', '/assets/app.js')).toBe('/viewer/assets/app.js');
    expect(resolveAssetPath('/viewer', '/')).toBe('/viewer/index.html');
    expect(resolveAssetPath('/viewer', '/../secret')).toBe('/viewer/secret');
    expect(resolveAssetPath('/viewer', '/%2e%2e/%2e%2e/secret')).toBe('/viewer/secret');
    expect(resolveAssetPath('/viewer', '/%2e%2e%2f%2e%2e%2fsecret')).toBeUndefined();
    expect(resolveAssetPath('/viewer', '/%00secret')).toBeUndefined();
  });
});
