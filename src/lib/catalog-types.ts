export type MediaCategory = 'posters' | 'logos' | 'thumbnails' | 'cards' | 'motion' | 'brand';
export type Rendition = { width: number; url: string };
export type MediaItem = {
  id: string; slug: string; title: string; alt: string; category: MediaCategory;
  kind: 'image' | 'video'; role: string | null; subcategory: string | null;
  width: number; height: number; aspect: number; orientation: string | null;
  duration: number | null; luminance: number; dominantColor: string; blurDataURL: string;
  srcset: {avif: Rendition[]; webp: Rendition[]}; poster?: string; preview?: string;
  mp4?: string; webm?: string; sting?: string; roundel?: Record<string,string>; accent?: string;
  social?: string; pairWith?: string; caption?: string; client?: string; year?: string | number;
  tools?: string[]; tags?: string[]; brief?: string; beforeAfter?: { before:string; after:string };
  featured?: boolean; order?: number; modifiedAt?: string;
  arena?: {themeCover?: string | string[]};
  society?: {courseMedia?: string | string[]};
};
