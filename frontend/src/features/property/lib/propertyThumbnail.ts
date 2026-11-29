import type { PropertySummary } from '../model/Property';

/** 목록 카드 사진 자리에 둘 대표 사진. 대표 사진, 첫 사진, 예전 사진 주소 순으로 찾고, 주소가 없으면 사진 없는 매물이다. */
export const propertyThumbnail = (property: PropertySummary) => {
  const photo = property.representativePhoto ?? property.photos?.[0] ?? null;
  return { photo, contentUrl: photo?.thumbnailUrl ?? property.photoUrls?.[0] };
};

/** 사진 자리에 보일 사진이 있는지. 없으면 카드는 집 그림(고른 카드는 로드뷰)을 둔다. */
export const hasPropertyThumbnail = (property: PropertySummary) => propertyThumbnail(property).contentUrl !== undefined;
