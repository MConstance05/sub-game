// The rules sail the new submarine. Has to be the first thing that is loaded: sizes and places are worked out from the boat as the modules with the rules are read (src/boats/index.js)
import { sails } from '../../boats/index.js';
import next from '../boats/next.js';
sails(next);
