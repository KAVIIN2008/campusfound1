import { ArrowRight, PackageCheck, Search } from 'lucide-react'
import { Link } from 'react-router-dom'

const actions = [
  {
    name: 'Lost',
    to: '/lost',
    className: 'action-card--lost',
    category: 'LOOKING FOR SOMETHING?',
    description: "Report an item you've lost or browse recently lost items.",
    button: 'Go to Lost',
    Icon: Search,
  },
  {
    name: 'Found',
    to: '/found',
    className: 'action-card--found',
    category: 'FOUND SOMETHING?',
    description: "Report an item you've found or explore recently found items.",
    button: 'Go to Found',
    Icon: PackageCheck,
  },
]

function LostFoundCards() {
  return (
    <section className="action-section" aria-labelledby="action-heading">
      <h2 className="section-kicker" id="action-heading">
        Start with what you need
      </h2>
      <div className="action-grid">
        {actions.map(({ name, to, className, category, description, button, Icon }) => (
          <Link className={`action-card ${className}`} key={name} to={to}>
            <span className="action-card-art" aria-hidden="true">
              <Icon aria-hidden="true" />
            </span>
            <p className="card-label">{category}</p>
            <h2>{name}</h2>
            <p>{description}</p>
            <span className="card-link">
              {button}
              <ArrowRight aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

export default LostFoundCards
