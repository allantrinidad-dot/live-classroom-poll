export default function Skeleton({ label, count = 1, compact = false }) {
  return (
    <div className={'skeleton-group' + (compact ? ' compact' : '')} role={label ? 'status' : undefined} aria-hidden={label ? undefined : true}>
      {label && <span className="visually-hidden">{label}</span>}
      {Array.from({ length: count }, (_, index) => (
        <div className="skeleton-card" key={index} aria-hidden="true">
          <span /><span /><span />
        </div>
      ))}
    </div>
  )
}
