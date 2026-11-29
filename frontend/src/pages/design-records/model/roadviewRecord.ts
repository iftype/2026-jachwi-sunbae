import { hasPropertyThumbnail } from '@/features/property/lib/propertyThumbnail';

import type { RecordsState } from '../hooks/useRecords';

/**
 * 지도에서 고른 자리의 카드 중 사진 자리에 로드뷰를 덮을 카드 하나. 로드뷰는 화면에 하나만 두므로 한 장만 고른다.
 * 그 안에서 고른 매물이 있으면 그 카드이고, 없으면 사진 없는 첫 카드다. 겹쳐 묶인 매물은 거의 같은 자리라 한 장면이면 된다.
 */
export const roadviewRecordId = (records: RecordsState['records'], selectedId?: string): string | undefined =>
  records.find((record) => record.id === selectedId)?.id ??
  records.find((record) => !hasPropertyThumbnail(record.summary))?.id;
