import { css } from '@emotion/css';
import { Link } from 'react-router-dom';

import useRoadviewSight from '@/features/map/hooks/useRoadviewSight';
import { propertyBackLabel } from '@/features/property/lib/propertyNavigation';
import type { PropertyPhotoPreview } from '@/features/property/model/Property';
import AuthenticatedPhoto from '@/features/property/ui/authenticated-photo/AuthenticatedPhoto';
import PropertyPlaceholderPhoto from '@/features/property/ui/property-placeholder-photo/PropertyPlaceholderPhoto';
import Icon from '@/shared/ui/icon/Icon';

import PropertyRoadview from '../property-roadview/PropertyRoadview';

type PropertyHeroPhotoProps = {
  propertyId: number;
  propertyName: string;
  photos: PropertyPhotoPreview[];
  /** 매물 자리. 사진이 있든 없든 이 자리의 로드뷰를 대표 사진(없으면 기본 이미지) 위에 띄운다. 로드뷰가 없거나 실패하면 아래 사진이나 기본 이미지가 그대로 보인다. */
  location?: { latitude: number; longitude: number } | null;
  backTo: string;
  backState?: unknown;
  showBackButton?: boolean;
  onOpen: () => void;
};

const PropertyHeroPhoto = ({
  propertyId,
  propertyName,
  photos,
  location = null,
  backTo,
  backState,
  showBackButton = true,
  onOpen,
}: PropertyHeroPhotoProps) => {
  // 로드뷰가 뜨면 대표 영역을 키워 둘러볼 만큼 보이게 한다. 로드뷰가 없으면 사진과 기본 이미지는 지금 높이 그대로다.
  const hasRoadview = useRoadviewSight() !== null;
  return (
    <section className={styles.section} aria-label="대표 사진" data-roadview={hasRoadview ? 'true' : undefined}>
      {/* 대표 영역은 사진이 있어도 매물 자리의 로드뷰를 먼저 보인다. 로드뷰를 찾는 동안, 없는 자리, 불러오지 못했을 때는 아래 대표 사진이나
          기본 이미지가 그대로 보인다. 사진은 아래 사진 영역에서 그대로 볼 수 있다. 사진 추가 버튼은 일단 두지 않는다. */}
      <div className={`${styles.button} ${styles.frame}`}>
        {photos.length > 0 ? (
          <button
            type="button"
            className={styles.photoButton}
            aria-label={`${propertyName} 대표 사진 크게 보기`}
            onClick={onOpen}
          >
            <AuthenticatedPhoto
              propertyId={propertyId}
              photoId={photos[0].photoId}
              contentUrl={photos[0].contentUrl}
              alt={`${propertyName} 대표 사진`}
              className={styles.photo}
            />
          </button>
        ) : (
          <PropertyPlaceholderPhoto className={styles.photo} alt="기본 매물 이미지" />
        )}
        {location !== null && (
          // 다른 매물로 넘기면(같은 자리라도) 새로 붙여 처음 촬영 지점과 매물 쪽 시야에서 다시 시작한다.
          <PropertyRoadview
            key={`${propertyId}:${location.latitude},${location.longitude}`}
            latitude={location.latitude}
            longitude={location.longitude}
          />
        )}
      </div>
      {showBackButton && (
        <Link className={styles.backButton} to={backTo} state={backState} aria-label={propertyBackLabel(backTo)}>
          <Icon name="chevron-left" size={24} />
        </Link>
      )}
    </section>
  );
};

const styles = {
  section: css`
    label: PropertyHeroPhoto-section;
    position: relative;
    width: calc(100% + 2rem);
    margin-left: -1rem;

    /* 로드뷰가 뜨면 둘러볼 수 있게 원래 높이보다 15%만 키운다. 사진과 기본 이미지는 원래 높이 그대로다. */
    &[data-roadview='true'] > div {
      height: calc((11rem + var(--app-bar-height)) * 1.15);
      max-height: none;
    }
  `,

  button: css`
    label: PropertyHeroPhoto-button;
    display: block;
    width: 100%;
    height: calc(11rem + var(--app-bar-height));
    min-height: 0;
    max-height: calc(11rem + var(--app-bar-height));
    overflow: hidden;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--color-surface-muted);
    color: inherit;
    cursor: pointer;
    text-decoration: none;
    transition: height 250ms ease;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  `,

  frame: css`
    label: PropertyHeroPhoto-frame;
    position: relative;
    cursor: default;
  `,

  photoButton: css`
    label: PropertyHeroPhoto-photoButton;
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  `,

  addLabel: css`
    label: PropertyHeroPhoto-addLabel;
    position: absolute;
    right: 1rem;
    bottom: 2.75rem;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.6rem 0.8rem;
    border-radius: 999px;
    background: rgb(33 33 36 / 82%);
    color: white;
    font-size: 0.72rem;
    font-weight: 750;
  `,

  photo: css`
    label: PropertyHeroPhoto-photo;
    display: block;
    width: 100%;
    height: 100%;
    aspect-ratio: auto;
    border-radius: 0;
    object-fit: cover;
  `,

  backButton: css`
    label: PropertyHeroPhoto-backButton;
    position: absolute;
    z-index: 2;
    top: 0.75rem;
    left: 0.75rem;
    display: grid;
    width: 2.5rem;
    height: 2.5rem;
    align-items: center;
    justify-content: center;
    border: 0;
    background: transparent;
    color: var(--color-ink);
    text-decoration: none;

    &:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
  `,
};

export default PropertyHeroPhoto;
