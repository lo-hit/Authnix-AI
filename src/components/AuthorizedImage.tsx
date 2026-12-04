import { useEffect, useState } from 'react';
import { FileWarning, Loader2 } from 'lucide-react';
import { fetchAuthorizedImageBlobUrl } from '../services/apiClient';

interface AuthorizedImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export function AuthorizedImage({ src, alt, className = '' }: AuthorizedImageProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(src));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!src) {
      setResolvedUrl(null);
      setLoading(false);
      return;
    }

    if (src.startsWith('/api/v1/sample-demo') || src.startsWith('/src/assets/')) {
      setResolvedUrl(src);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    fetchAuthorizedImageBlobUrl(src)
      .then((url) => {
        if (!active) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setResolvedUrl(url);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Preview unavailable');
        setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl && objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 min-h-[260px] rounded-lg border border-slate-200 ${className}`}>
        <Loader2 className="w-5 h-5 animate-spin mb-2 text-blue-600" />
        <span className="text-xs font-medium">Loading secure forensic artifact...</span>
      </div>
    );
  }

  if (error || !resolvedUrl) {
    return (
      <div className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 min-h-[260px] rounded-lg border border-slate-200 p-6 text-center ${className}`}>
        <FileWarning className="w-6 h-6 text-slate-400 mb-2" />
        <p className="text-xs font-medium text-slate-700">{error || 'Preview artifact not stored in current server session.'}</p>
        <p className="text-xs text-slate-500 mt-1">Re-upload the document to regenerate rasterized overlays.</p>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}
