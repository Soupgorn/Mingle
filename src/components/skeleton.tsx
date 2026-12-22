/** Placeholder block shown while real content loads. Size it with a class or style to match that content. */
export function Skeleton({ className = '', width, height, radius }: {
  className?: string
  width?: number | string
  height?: number | string
  radius?: number
}) {
  return <span aria-hidden="true" className={('skeleton ' + className).trim()} style={{ width, height, borderRadius: radius }} />
}

/** Neutral silhouette, so a default avatar never appears before the player's own one. Fills its parent box. */
export function CharacterSkeleton() {
  return <span aria-hidden="true" className="skeleton-character" />
}

/** Item card placeholders for the shop and wardrobe grids. */
export function CardSkeletons({ count, className, scene = false, statusHeight = 24 }: { count: number; className: string; scene?: boolean; statusHeight?: number }) {
  return <>{Array.from({ length: count }, (_, index) => <span key={index} aria-hidden="true" className={className}>
    <Skeleton width="100%" height={scene ? 84 : 100} radius={12} />
    <Skeleton width={90} height={scene ? 20 : 22} radius={8} />
    <Skeleton width={56} height={statusHeight} radius={12} />
  </span>)}</>
}
