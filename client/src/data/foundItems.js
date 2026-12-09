import backpackImage from '../assets/lost-backpack.svg'
import bottleImage from '../assets/lost-bottle.svg'
import headphonesImage from '../assets/lost-headphones.svg'
import idCardImage from '../assets/lost-id-card.svg'
import notebookImage from '../assets/lost-notebook.svg'
import wristwatchImage from '../assets/lost-wristwatch.svg'

export const foundItems = [
  {
    id: 'wireless-headphones-library',
    name: 'Wireless Headphones',
    category: 'Electronics',
    location: 'College Library',
    reportedAt: '2026-11-30',
    reportedDate: 'Nov 30, 2026',
    description: 'Wireless over-ear headphones were handed in after being found near the library study area.',
    image: headphonesImage,
    imageAlt: 'Illustration of sage over-ear headphones',
  },
  {
    id: 'black-backpack-canteen',
    name: 'Black Backpack',
    category: 'Bags',
    location: 'Campus Canteen',
    reportedAt: '2026-11-28',
    reportedDate: 'Nov 28, 2026',
    description: 'A black backpack was found in the canteen seating area and turned in for safekeeping.',
    image: backpackImage,
    imageAlt: 'Illustration of a canvas backpack',
  },
  {
    id: 'student-id-block-a',
    name: 'Student ID Card',
    category: 'ID Cards',
    location: 'Block A',
    reportedAt: '2026-11-26',
    reportedDate: 'Nov 26, 2026',
    description: 'A campus ID card was found near the Block A entrance. Personal details are not shown.',
    image: idCardImage,
    imageAlt: 'Illustration of a generic campus identification card',
  },
  {
    id: 'water-bottle-classroom',
    name: 'Water Bottle',
    category: 'Accessories',
    location: 'Classroom',
    reportedAt: '2026-11-24',
    reportedDate: 'Nov 24, 2026',
    description: 'A reusable water bottle was found in a classroom after a lecture.',
    image: bottleImage,
    imageAlt: 'Illustration of a pale green reusable water bottle',
  },
  {
    id: 'notebook-seminar-hall',
    name: 'Notebook',
    category: 'Books',
    location: 'Seminar Hall',
    reportedAt: '2026-11-22',
    reportedDate: 'Nov 22, 2026',
    description: 'A notebook was found in the seminar hall and handed in after a campus event.',
    image: notebookImage,
    imageAlt: 'Illustration of an open lined notebook',
  },
  {
    id: 'wristwatch-sports-ground',
    name: 'Wristwatch',
    category: 'Accessories',
    location: 'Sports Ground',
    reportedAt: '2026-11-20',
    reportedDate: 'Nov 20, 2026',
    description: 'A wristwatch was found near the sports ground seating area.',
    image: wristwatchImage,
    imageAlt: 'Illustration of a wristwatch with a dark green strap',
  },
]
