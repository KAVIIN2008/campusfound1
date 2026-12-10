import FeatureFooter from '../components/FeatureFooter.jsx'
import CampusWorldInvite from '../components/CampusWorldInvite.jsx'
import FeatureStrip from '../components/FeatureStrip.jsx'
import HeroSection from '../components/HeroSection.jsx'
import LostFoundCards from '../components/LostFoundCards.jsx'
import Navbar from '../components/Navbar.jsx'
import campusBg from '../assets/campus-background.webp'

function LandingPage() {
  return (
    <div
      className="site-shell"
      id="home"
      style={{ '--campus-background': `url("${campusBg}")` }}
    >
      <Navbar />
      <main className="page-width">
        <CampusWorldInvite />
        <HeroSection />
        <FeatureStrip />
        <LostFoundCards />
        <FeatureFooter />
      </main>
    </div>
  )
}

export default LandingPage
