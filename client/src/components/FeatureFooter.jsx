import { HeartHandshake, MousePointer2, ShieldCheck } from 'lucide-react'

const benefits = [
  {
    title: 'Campus Verified',
    description: 'A trusted space just for your campus community.',
    Icon: ShieldCheck,
  },
  {
    title: 'Easy to Use',
    description: 'Share a few details and let the community help.',
    Icon: MousePointer2,
  },
  {
    title: 'Quick Recovery',
    description: 'Get your belongings back and get on with your day.',
    Icon: HeartHandshake,
  },
]

function FeatureFooter() {
  return (
    <section className="feature-footer" aria-labelledby="about-heading">
      <h2 id="about-heading">A better way to find your way back to what matters.</h2>
      <div className="feature-list">
        {benefits.map(({ title, description, Icon }) => (
          <article className="feature-item" key={title}>
            <span className="feature-icon" aria-hidden="true">
              <Icon />
            </span>
            <div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

export default FeatureFooter
