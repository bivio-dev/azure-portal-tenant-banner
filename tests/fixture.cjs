const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const js = fs.readFileSync(path.join(__dirname, '../extension/tenant.js'), 'utf8');
module.exports = vm.runInThisContext(js + '\nAzureTenantBanner;');
