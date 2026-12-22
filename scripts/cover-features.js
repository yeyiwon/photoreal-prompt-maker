// node scripts/cover-features.js <capture-directory> > features.json
const fs = require('node:fs');
const path = require('node:path');
const {features} = require('../smart/covers.js');
const dir = process.argv[2];
const result = {};
for (const file of fs.readdirSync(dir).sort()) {
  if (!/^(train|val|test)\d+\.json$/.test(file)) continue;
  const id = path.basename(file, '.json');
  const {mask, w, h} = JSON.parse(fs.readFileSync(path.join(dir,file)));
  const data = fs.readFileSync(path.join(dir,id+'.rgba'));
  const x = features({width:w,height:h,data});
  if (x.length!==mask.length || x.length!==360) throw Error(id);
  result[id] = {x, mask};
}
process.stdout.write(JSON.stringify(result));
