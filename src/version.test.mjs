import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION, APP_VERSION_DATE, CHANGELOG, compareVersions, currentChangelog, shouldShowUpdateNotice } from './version.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
assert.equal(pkg.version, APP_VERSION, 'package.json e src/version.js divergem');
assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
assert.match(APP_VERSION_DATE, /^\d{4}-\d{2}-\d{2}$/);
const atual = currentChangelog();
assert.ok(atual, 'falta entrada da versão atual no histórico');
assert.equal(atual.date, APP_VERSION_DATE);
assert.ok(atual.items.length >= 1);
for (const e of CHANGELOG) {
  assert.ok(e.version && e.date && e.type && e.title && e.items.length, `entrada incompleta: ${JSON.stringify(e)}`);
}
assert.equal(compareVersions('2.1.0', '2.0.0'), 1);
assert.equal(compareVersions('2.1.0', '2.1.0'), 0);
assert.equal(compareVersions('2.0.9', '2.1.0'), -1);
assert.equal(shouldShowUpdateNotice(null), false, 'primeira visita não mostra aviso');
assert.equal(shouldShowUpdateNotice(''), false);
assert.equal(shouldShowUpdateNotice('2.0.0', '2.1.0'), true);
assert.equal(shouldShowUpdateNotice('2.1.0', '2.1.0'), false, 'depois de confirmado não repete');
assert.equal(shouldShowUpdateNotice('2.2.0', '2.1.0'), false);

const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
assert.ok(app.includes('/sobre-atualizacoes'), 'rota Sobre e atualizações');
assert.ok(app.includes('VersionNotice'), 'aviso de atualização montado');
assert.ok(app.includes("path !== '/checkout'"), 'aviso fora do pagamento');
const checkout = readFileSync(new URL('../api/asaas/_lib.js', import.meta.url), 'utf8');
assert.ok(checkout.includes('loja v${APP_VERSION}'), 'pedido registra a versão da loja');
console.log('version.test.mjs OK', APP_VERSION);
