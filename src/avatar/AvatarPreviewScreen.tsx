import { Navigate, useSearchParams } from 'react-router-dom';
import { AvatarAssetGallery } from './AvatarAssetGallery';
import { AvatarRuntimeFixture } from './AvatarRuntimeFixture';
import { BearCompanionStudio } from './BearCompanionStudio';
import { resolveAvatarPreviewMode } from './bearPreviewCatalog';

export function AvatarPreviewScreen() {
  const [params] = useSearchParams();
  const mode = resolveAvatarPreviewMode(params, import.meta.env.DEV);

  if (mode === 'agent') return <AvatarRuntimeFixture />;
  if (mode === 'redirect-home') return <Navigate to="/" replace />;
  if (mode === 'redirect-model') {
    const next = new URLSearchParams(params);
    if (!next.has('asset')) next.set('asset', next.get('model') ?? '');
    next.delete('model');
    return <Navigate to={`/avatar-preview?${next.toString()}`} replace />;
  }
  if (mode === 'catalog') return <AvatarAssetGallery />;
  return <BearCompanionStudio />;
}
