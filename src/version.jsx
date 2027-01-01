import { useEffect, useState } from 'react';
import { APP_VERSION, APP_VERSION_DATE, CHANGELOG, VERSION_SEEN_KEY, currentChangelog, shouldShowUpdateNotice, versionLabel } from './version.js';

export function VersionNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const last = localStorage.getItem(VERSION_SEEN_KEY);
      if (!last) { localStorage.setItem(VERSION_SEEN_KEY, APP_VERSION); return; }
      if (shouldShowUpdateNotice(last)) setShow(true);
    } catch {}
  }, []);
  if (!show) return null;
  const entry = currentChangelog();
  const confirm = () => {
    try { localStorage.setItem(VERSION_SEEN_KEY, APP_VERSION); } catch {}
    setShow(false);
  };
  return (
    <div className="version-notice-backdrop" role="dialog" aria-modal="true" aria-label={`Atualizado para a versão ${APP_VERSION}`}>
      <div className="version-notice">
        <p className="badge">Loja atualizada</p>
        <h2>Atualizado para a versão {APP_VERSION}</h2>
        {entry && <><p><strong>{entry.title}</strong></p><ul>{entry.items.map((i) => <li key={i}>{i}</li>)}</ul></>}
        <button type="button" className="btn btn-gold btn-big" onClick={confirm} autoFocus>Entendi</button>
        <p className="fineprint"><a href="/sobre-atualizacoes">Ver todas as atualizações</a></p>
      </div>
    </div>
  );
}

export function AboutUpdates() {
  useEffect(() => { document.title = 'Sobre e atualizações — LOJA DE LIVROS DIGITAIS'; }, []);
  return (
    <div className="page about-page">
      <section className="section about-section">
        <p className="badge">Sobre a loja</p>
        <h2>Sobre e atualizações</h2>
        <p className="section-sub">Você está usando a <strong>{versionLabel()}</strong>, publicada em {APP_VERSION_DATE.split('-').reverse().join('/')}.</p>
        <p>A versão da loja é o número do sistema que você está usando agora. Ela é diferente da edição de cada livro: o conteúdo e as páginas de cada livro continuam os da edição enriquecida lida na Minha Biblioteca.</p>
        <div className="changelog-list">
          {CHANGELOG.map((entry, idx) => (
            <article key={`${entry.version}-${entry.date}-${idx}`} className="changelog-entry">
              <h3>{entry.version === 'Antes do controle' ? entry.title : `Versão ${entry.version} — ${entry.title}`}</h3>
              <p className="fineprint">{entry.date.split('-').reverse().join('/')} · {entry.type}{entry.version === 'Antes do controle' ? ' · entrega anterior ao controle de versão' : ''}</p>
              <ul>{entry.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </article>
          ))}
        </div>
        <p style={{ textAlign: 'center', marginTop: 28 }}><a className="btn btn-ghost" href="/">← Voltar à loja</a></p>
        <p className="fineprint" style={{ textAlign: 'center' }}>{versionLabel()} · <a href="/privacidade">Política de Privacidade</a> · <a href="/termos">Termos de Uso</a></p>
      </section>
    </div>
  );
}
