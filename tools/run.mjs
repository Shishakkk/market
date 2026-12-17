import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const NODE = process.execPath;
const command = process.argv[2];

function run(script, args = [], cwd = ROOT) {
  return new Promise((resolve, reject) => {
    const child = spawn(NODE, [script, ...args], {
      cwd,
      stdio: 'inherit',
      env: process.env
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(script)} завершился с кодом ${code ?? signal}`));
    });
  });
}

async function build() {
  const web = path.join(ROOT, 'web');
  const admin = path.join(ROOT, 'admin');
  console.log('\n▸ Типизация витрины…');
  await run(path.join(web, 'node_modules', 'typescript', 'bin', 'tsc'), ['--noEmit'], web);
  console.log('\n▸ Сборка React-витрины…');
  await run(path.join(web, 'node_modules', 'vite', 'bin', 'vite.js'), ['build'], web);
  console.log('\n▸ Сборка Angular-админки…');
  await run(
    path.join(admin, 'node_modules', '@angular', 'cli', 'bin', 'ng.js'),
    ['build', '--base-href', '/admin/'],
    admin
  );
  console.log('\n✓ Готово: web/dist и admin/dist/admin/browser\n');
}

function dev() {
  const children = [
    spawn(NODE, ['--watch', path.join(ROOT, 'server', 'src', 'index.js')], {
      cwd: ROOT,
      stdio: 'inherit',
      env: process.env
    }),
    spawn(NODE, [path.join(ROOT, 'web', 'node_modules', 'vite', 'bin', 'vite.js')], {
      cwd: path.join(ROOT, 'web'),
      stdio: 'inherit',
      env: process.env
    }),
    spawn(
      NODE,
      [
        path.join(ROOT, 'admin', 'node_modules', '@angular', 'cli', 'bin', 'ng.js'),
        'serve',
        '--port',
        '4200',
        '--proxy-config',
        'proxy.conf.json'
      ],
      {
        cwd: path.join(ROOT, 'admin'),
        stdio: 'inherit',
        env: { ...process.env, NG_CLI_ANALYTICS: 'false' }
      }
    )
  ];

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    for (const child of children) {
      if (!child.killed) child.kill();
    }
    setTimeout(() => process.exit(0), 400);
  };

  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  for (const child of children) {
    child.on('exit', (code) => {
      if (stopping) return;
      console.error(`\nПроцесс остановился (код ${code}). Завершаем остальные…`);
      stop();
    });
  }
}

async function main() {
  if (command === 'build') return build();

  if (command === 'dev') {
    dev();
    return;
  }

  if (command === 'start') {
    return run(path.join(ROOT, 'server', 'src', 'index.js'));
  }

  if (command === 'test') {
    return run('--test', [path.join(ROOT, 'server', 'test', 'api.test.js')]);
  }

  if (command === 'seed') {
    return run(path.join(ROOT, 'server', 'src', 'seed.js'), ['--reset']);
  }

  console.error('Использование: node tools/run.mjs <dev|build|start|test|seed>');
  process.exitCode = 1;
}

main().catch((error) => {
  console.error('\nОшибка:', error.message);
  process.exitCode = 1;
});
