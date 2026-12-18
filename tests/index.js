'use strict';

// Node 24 resolves `node --test tests/` as a directory module, so this file
// loads the actual test files when the directory path is used explicitly.
require('./check.test.js');
require('./highlight.test.js');
require('./scheduler.test.js');
require('./screens.test.js');
require('./app.test.js');
require('./types.test.js');
require('./a11y.test.js');
