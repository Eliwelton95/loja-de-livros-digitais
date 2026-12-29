import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const shell = readFileSync(new URL('./InternalShell.jsx', import.meta.url), 'utf8');
const library = readFileSync(new URL('./Library.jsx', import.meta.url), 'utf8');
const admin = readFileSync(new URL('./Admin.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

// Shell único: menu lateral, gaveta no celular, topo com seção/e-mail/sair.
for (const trecho of ['internal-sidebar', 'internal-menu-btn', 'internal-scrim', 'internal-email-chip', 'Voltar para a loja']) {
  assert.ok(shell.includes(trecho), `shell sem ${trecho}`);
}
assert.ok(css.includes('@media(max-width:900px)') && css.includes('.internal-shell.drawer-open .internal-sidebar'),
  'gaveta mobile do menu lateral ausente no CSS');

// Biblioteca reorganizada sem perder função.
for (const secao of ['inicio', 'meus-livros', 'catalogo', 'ajuda']) {
  assert.ok(library.includes(`'${secao}'`) || library.includes(`${secao}:`), `biblioteca sem seção ${secao}`);
}
for (const funcao of ['sendMagicLink', 'fetchMyEntitlements', 'ReminderCard', 'recommendBooks', '/ler/']) {
  assert.ok(library.includes(funcao), `biblioteca perdeu ${funcao}`);
}

// Admin: todas as seções antigas + liberações de primeira classe.
for (const secao of ['dashboard', 'pedidos', 'liberacoes', 'clientes', 'livros', 'pdfs', 'ofertas',
  'leads', 'avaliacoes', 'lembretes', 'bi', 'relatorios', 'auditoria', 'config']) {
  assert.ok(admin.includes(`id: '${secao}'`), `admin sem seção ${secao} no menu lateral`);
}
for (const funcao of ['function Liberacoes', 'Pagos sem acesso', 'Liberar agora', 'function Clientes',
  'function Pedidos', 'function Livros(', 'function LivrosPdf', 'function Ofertas', 'function LeadsQuiz',
  'function Lembretes', 'function Relatorios', 'function Auditoria', 'function AvaliacoesAdmin',
  'function Configuracoes', 'function BiExecutivo', 'function Dashboard']) {
  assert.ok(admin.includes(funcao), `admin perdeu ${funcao}`);
}
assert.ok(!admin.includes('admin-bottom-nav'), 'barra inferior antiga ainda presente no admin');

console.log('internal-shell.test.mjs: OK (menu lateral, biblioteca e admin reorganizados)');
