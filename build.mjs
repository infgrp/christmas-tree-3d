// 여러 언어로 쓴 소스를 각각 컴파일해서 HTML 파일 하나로 묶는다.
//   node build.mjs          바뀐 것만 다시 빌드
//   node build.mjs --force  전부 다시 빌드
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, statSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import * as esbuild from 'esbuild';

const run = promisify(execFile), force = process.argv.includes('--force');
const mtime = f => existsSync(f) ? statSync(f).mtimeMs : 0;
async function step(name, src, out, job) {
  if (!force && out.every(o => mtime(o) > Math.max(...src.map(mtime)))) return;
  const t = performance.now(); await job();
  console.log(`${name} ${((performance.now() - t) / 1000).toFixed(1)}s`);
}
mkdirSync('gen', { recursive: true });

await Promise.all([
  step('Rust', ['rust/src/lib.rs', 'rust/src/sculpt.rs', 'rust/src/relief.rs', 'rust/Cargo.toml'], ['gen/winter.wasm'], async () => {
    await run('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '--manifest-path', 'rust/Cargo.toml', '--target-dir', 'target']);
    copyFileSync('target/wasm32-unknown-unknown/release/winter.wasm', 'gen/winter.wasm');
  }),
  step('AssemblyScript', ['assembly/lights.ts'], ['gen/lights.wasm'], () =>
    run(process.execPath, ['node_modules/assemblyscript/bin/asc.js', 'assembly/lights.ts', '-o', 'gen/lights.wasm', '-O3', '--runtime', 'stub'])),
  step('WAT', ['wat/stars.wat'], ['gen/stars.wasm'], async () => {
    const wabt = await (await import('wabt')).default();
    const m = wabt.parseWat('stars.wat', readFileSync('wat/stars.wat', 'utf8')); m.validate();
    writeFileSync('gen/stars.wasm', m.toBinary({}).buffer);
  }),
  step('Python', ['python/bake.py'], ['gen/branch.webp', 'gen/papers.webp', 'gen/music.mp3'], () => run('python', ['python/bake.py', 'gen'])),
]);

const js = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, write: false, format: 'esm', target: 'es2022', minify: true, charset: 'utf8',
  legalComments: 'eof', loader: { '.wasm': 'binary', '.glsl': 'text', '.webp': 'dataurl', '.mp3': 'dataurl' },
});
const html = readFileSync('src/index.html', 'utf8')
  .replace('/*CSS*/', () => readFileSync('src/style.css', 'utf8'))
  .replace('/*JS*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--'));
writeFileSync('index.html', html);
console.log('index.html', (html.length / 1e6).toFixed(2), 'MB');
