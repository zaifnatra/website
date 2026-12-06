# Huzaifa’s website

My portfolio in a walkable Adirondack-inspired clearing.

[Live site](https://zaifnatra.github.io/) · [Published files](https://github.com/zaifnatra/zaifnatra.github.io)

## Tech stack

- **Rust + WebAssembly** — movement and collision.
- **Three.js + WebGL** — the 3D scene, lighting and particles.
- **JavaScript, HTML and CSS** — portfolio pages and controls.
- **Vite** — development and builds.
- **GitHub Pages** — hosting.

## Run

```sh
npm ci
npm run dev
```

Open http://localhost:5173/. Use Node 22.12+; the compiled Rust engine is included.

## Files

```text
src/scene/       3D clearing, campsite, car and snow
src/ui/          Portfolio dialogs and minimap
src/styles/      App styles
src/assets/      Bundled company logos
pages/           Readable portfolio page templates
public/assets/   Images, fonts, textures, icons and WebAssembly
rust/trail-core/ Rust movement engine
scripts/         Build, test and deploy commands
docs/            Design notes and image sources
archive/         Original media and the old website export
```

`.generated/` and `dist/` are build output. Edit `pages/` and `public/` instead.

## Check and deploy

```sh
npm run lint
npm run test:wasm
npm run build
npm run test:build
npm run deploy
```

Deployment publishes `dist/` to `zaifnatra.github.io` and preserves redirects from `/website/`.

After changing Rust, rebuild and commit the WebAssembly file:

```sh
rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust/trail-core/Cargo.toml
npm run build:wasm
npm run test:wasm
```
