// Entry point so the contract command `node --test tests/` works on Node 22+/25.
// On these versions a directory argument to `node --test` is matched as a literal
// glob and loaded as a module instead of being expanded (nodejs/node#64555).
// Importing the suites with side effects runs all tests under `tests/`.
import './catalog.test.mjs';
import './encoding.test.mjs';
import './engine.test.mjs';
import './carrier.test.mjs';
import './ragkit.test.mjs';
import './guides.test.mjs';
import './canary.test.mjs';
import './export.test.mjs';
import './cli.test.mjs';
import './target.test.mjs';
