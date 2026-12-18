# usage: python scripts/tune.py shovel snow zam truck capGrow capCost payStep payCost  -> patches state.js, runs the sim
import re, sys, subprocess
a = sys.argv[1:]
p = 'src/state.js'; s = open(p, encoding='utf8').read()
for name, cost in zip(['Shovel', 'Snowblower', 'Zamboni', 'Puck-Vacuum Truck'], a[:4]):
    s = re.sub(r"(name: '%s', cost: )\d+" % name, r"\g<1>" + cost, s)
s = re.sub(r"capacity = lvl => Math.round\(25 \* [\d.]+", "capacity = lvl => Math.round(25 * " + a[4], s)
s = re.sub(r"capCost = lvl => Math.round\(40 \* [\d.]+", "capCost = lvl => Math.round(40 * " + a[5], s)
s = re.sub(r"payOf = lvl => 1 \+ [\d.]+", "payOf = lvl => 1 + " + a[6], s)
s = re.sub(r"payCost = lvl => Math.round\(120 \* [\d.]+", "payCost = lvl => Math.round(120 * " + a[7], s)
open(p, 'w', encoding='utf8').write(s)
print(subprocess.run(['node', 'scripts/econ-sim.mjs'], capture_output=True, text=True).stdout)
