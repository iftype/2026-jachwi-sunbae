import { css } from '@emotion/css';
import { Link } from 'react-router-dom';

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
  /** 매물 자리. 사진이 없으면 이 자리의 로드뷰를 기본 이미지 위에 띄운다. 로드뷰가 없으면 기본 이미지가 그대로 보인다. */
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
}: PropertyHeroPhotoProps) => (
  <section className={styles.section} aria-label="대표 사진">
    {photos.length > 0 ? (
      <button
        type="button"
        className={styles.button}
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
      // 사진이 없으면 매물 자리의 로드뷰를 보인다. 로드뷰가 없거나 불러오는 동안은 기본 이미지가 보인다. 사진 추가 버튼은 일단 두지 않는다.
      <div className={`${styles.button} ${styles.emptyButton}`}>
        <PropertyPlaceholderPhoto className={styles.photo} alt="기본 매물 이미지" />
        {location !== null && (
          <PropertyRoadview
            key={`${location.latitude},${location.longitude}`}
            latitude={location.latitude}
            longitude={location.longitude}
          />
        )}
      </div>
    )}
    {showBackButton && (
      <Link className={styles.backButton} to={backTo} state={backState} aria-label={propertyBackLabel(backTo)}>
        <Icon name="chevron-left" size={24} />
      </Link>
    )}
  </section>
);

const styles = {
  section: css`
    label: PropertyHeroPhoto-section;
    position: relative;
    width: calc(100% + 2rem);
    margin-left: -1rem;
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
  `,

  emptyButton: css`
    label: PropertyHeroPhoto-emptyButton;
    position: relative;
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
