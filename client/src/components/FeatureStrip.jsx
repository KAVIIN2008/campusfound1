import { BadgeCheck, UsersRound, Zap } from 'lucide-react'

const features = [
  { label: 'Campus Verified', Icon: BadgeCheck },
  { label: 'Quick Recovery', Icon: Zap },
  { label: 'For Students & Faculty', Icon: UsersRound },
]

function FeatureStrip() {
  return (
    <section className="trust-strip" aria-label="CampusFind at a glance">
      {features.map(({ label, Icon }) => (
        <div className="trust-item" key={label}>
          <Icon aria-hidden="true" />
          <span>{label}</span>
        </div>
      ))}
    </section>
  )
}

export default FeatureStrip
