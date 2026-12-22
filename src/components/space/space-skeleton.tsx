import { CardSkeletons, CharacterSkeleton, Skeleton } from '../skeleton'
import './panels.css'

export type SpaceTab = 'profile' | 'wardrobe' | 'scenes' | 'settings'

const actions = <div className="space-collection-actions">
  <Skeleton width={99} height={56} radius={16} /><Skeleton className="space-skeleton-fill" height={56} radius={16} />
</div>

/** Same boxes as the loaded tab, so nothing moves when the account arrives. */
export function SpaceSkeleton({ tab }: { tab: SpaceTab }) {
  return <>
    <p className="visually-hidden" role="status">กำลังเปิดพื้นที่ของฉัน…</p>
    {tab === 'profile' && <section className="space-panel space-profile" aria-hidden="true">
      <h2>โปรไฟล์เรา</h2>
      <div className="space-portrait"><div className="buddy"><CharacterSkeleton /></div></div>
      <div className="space-profile-form">
        <label>ชื่อเล่น</label>
        <Skeleton width="100%" height={51} radius={14} />
        <fieldset className="space-profile-interests">
          <legend>เรื่องที่สนใจ</legend>
          <div>{[88, 98, 87, 93, 56, 120].map((width, index) => <Skeleton key={index} width={width} height={38} radius={19} />)}</div>
        </fieldset>
        <label className="space-bio-label">แนะนำตัวสั้น ๆ</label>
        <Skeleton width="100%" height={96} radius={14} />
        <div className="space-profile-actions"><Skeleton height={59} radius={16} /><Skeleton height={59} radius={16} /></div>
      </div>
    </section>}
    {(tab === 'wardrobe' || tab === 'scenes') && <>
      <div className={'space-visual space-visual-' + tab} aria-hidden="true">
        {tab === 'scenes' && <span className="space-scene-preview">พรีวิว : คาเฟ่อบอุ่น</span>}
        <div className={'space-avatar space-avatar-' + tab}>
          <div className="space-avatar-skeleton"><CharacterSkeleton /></div>
          <div className="lobby-character-label"><Skeleton width={96} height={45} /><Skeleton width={44} height={44} /></div>
          {tab === 'wardrobe' && <Skeleton className="space-name-skeleton" width={122} height={37} radius={19} />}
        </div>
      </div>
      <section className="space-detail space-collection" aria-hidden="true">
        {tab === 'wardrobe' ? <>
          <header className="space-collection-heading"><h2>ตู้เสื้อผ้า</h2><p>ของที่คุณมี กดเพื่อลองใส่</p></header>
          <fieldset className="space-base">
            <legend>ตัวละคร</legend>
            <div className="space-base-choices"><Skeleton width={92} height={42} radius={21} /><Skeleton width={75} height={42} radius={21} /></div>
          </fieldset>
          <Skeleton width="100%" height={46} radius={14} />
          <div className="space-item-grid"><CardSkeletons count={3} className="space-item" /></div>
        </> : <>
          <header className="space-collection-heading"><h2>ฉากเรา</h2><p>เลือกฉากใส่หน้าบ้านได้เลย</p></header>
          <div className="space-item-grid"><CardSkeletons count={2} scene className="space-item space-scene-card" /><span className="space-scene-store" /></div>
          <Skeleton width="100%" height={36} radius={12} />
        </>}
        {actions}
      </section>
    </>}
    {tab === 'settings' && <section className="space-panel space-account" aria-hidden="true">
      <h2>ตั้งค่า</h2>
      <p className="space-account-subtitle">บัญชี ความเป็นส่วนตัว และความช่วยเหลือ</p>
      <h3>บัญชี</h3>
      <Skeleton width="100%" height={104} radius={16} />
      <h3>การคุย</h3>
      <Skeleton width="100%" height={63} radius={16} />
      <h3>ช่วยเหลือ</h3>
      <Skeleton width="100%" height={104} radius={16} />
      <div className="space-account-actions"><Skeleton width="100%" height={59} radius={16} /><Skeleton width="100%" height={22} radius={8} /></div>
    </section>}
  </>
}
