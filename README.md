# nabilech.com

Source of my personal website: [nabilech.com](https://nabilech.com).

Plain static site (HTML, CSS, JavaScript, Three.js), served by GitHub Pages. No build step.

- `index.html`: the whole site (home page + homelab page)
- `shared/lab.js`: the homelab topology data (devices, zones, links, scenarios)
- `shared/topo.js`: the interactive topology (hover, click, packet simulation, cable cuts)
- `cv/`: my CV in English and French

Run it locally: `python3 -m http.server 8000 --bind 127.0.0.1` then open http://127.0.0.1:8000
