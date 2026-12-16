// The local server answers a screenshot with the path of its temporary copy:
// under /tmp on Linux and macOS, in the user's temporary folder on Windows.
import assert from 'node:assert/strict';
import {screenshotName} from '../src/screenshot.js';
import {programVersion} from '../src/version.js';

const name=`splatdrive-v${programVersion}-1f0c2d3e-aa`+'.png';
const archive='screenshots/'+name;
const cases=[
  ['/tmp/'+name,archive,name],
  ['C:\\Users\\berg\\AppData\\Local\\Temp\\'+name,archive,name],
  ['D:\\Temp\\'+name,archive,name],
  ['/tmp/'+name,'screenshots/other.png',null],
  ['/tmp/splatdrive-v'+(programVersion+1)+'-1f0c2d3e-aa.png','screenshots/splatdrive-v'+(programVersion+1)+'-1f0c2d3e-aa.png',null],
  ['/home/player/'+name,archive,null],
  ['C:\\Temp\\sub dir\\..\\'+name,archive,null],
  ['\\\\server\\share\\'+name,archive,null],
  [name,archive,null],
  ['/tmp/splatdrive-v'+programVersion+'-a b.png','screenshots/splatdrive-v'+programVersion+'-a b.png',null],
  [undefined,archive,null],
];
for(const [path,archived,want] of cases)assert.equal(screenshotName(path,archived),want,String(path));
console.log('Screenshot paths from Linux, macOS and Windows servers OK');
