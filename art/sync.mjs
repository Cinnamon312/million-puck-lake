// Copy every exported asset GLB (art/<category>/<id>/export/<id>.glb) into public/models/ for the game,
// and collect viewmodel eye points (<id>.eye.json) into public/models/eyes.json.
import { readdirSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('.', import.meta.url), out = new URL('../public/models/', import.meta.url), eyes = {};
mkdirSync(out, { recursive: true });
for (const cat of readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()))
  for (const id of readdirSync(new URL(cat.name + '/', root))) {
    const rig = new URL(`${cat.name}/${id}/export/${id}.rig.glb`, root); // characters ship as a jointed rig
    const glb = existsSync(rig) ? rig : new URL(`${cat.name}/${id}/export/${id}.glb`, root), eye = new URL(`${cat.name}/${id}/export/${id}.eye.json`, root);
    if (existsSync(glb)) { copyFileSync(glb, new URL(id + '.glb', out)); console.log('synced', id); }
    if (existsSync(eye)) eyes[id] = JSON.parse(readFileSync(eye, 'utf8'));
  }
writeFileSync(new URL('eyes.json', out), JSON.stringify(eyes));
