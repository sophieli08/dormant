import createIconSet from '@expo/vector-icons/createIconSet';
import glyphMap from '@/constants/ioniconsGlyphs.json';

// Ionicons, but only the icons dormant uses: a 25 KB font instead of the full 380 KB one, so icons
// show right away on a first visit. Made by scripts/make_icon_font.py, which looks for icon names
// in src/. Using an icon that isn't in it yet is a type error: run the script again.
const Ionicons = createIconSet(glyphMap, 'ionicons-dormant', require('../../assets/fonts/ionicons-dormant.ttf'));
export default Ionicons;
