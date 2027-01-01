import { useEffect, useRef, useState } from 'react';
import { versionLabel } from './version.js';

// Shell interno único da LOJA DE LIVROS DIGITAIS: menu lateral fixo no
// desktop e gaveta (drawer) no celular. Usado na Minha Biblioteca do
// cliente e no ambiente do autor/admin, com a mesma identidade da loja.
export function InternalShell({
  area, title, subtitle, email, groups, active, onNavigate, onSignOut, topExtra, children,
}) {
  const [open, setOpen] = useState(false);
  const menuBtn = useRef(null); const sidebar = useRef(null);
  useEffect(()=>{ if(open) sidebar.current?.querySelector('button,a')?.focus(); },[open]);
  const close=()=>{ setOpen(false); menuBtn.current?.focus(); };
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const choose = (item) => {
    setOpen(false);
    if (item.href) { window.location.href = item.href; return; }
    onNavigate?.(item.id);
  };
  return (
    <div className={`internal-shell ${open ? 'drawer-open' : ''}`}>
      <button type="button" className="internal-scrim" aria-label="Fechar menu"
              onClick={() => setOpen(false)} tabIndex={open ? 0 : -1} />
      <aside ref={sidebar} id="internal-sidebar" className="internal-sidebar" aria-label={`Menu lateral — ${area}`}>
        <a className="internal-brand" href="/" aria-label="LOJA DE LIVROS DIGITAIS — voltar à loja">
          <img draggable={false} width="1000" height="320" loading="eager" decoding="async"
               src="/logo-appfacil-livros.png" alt="LOJA DE LIVROS DIGITAIS" />
        </a>
        <p className="internal-area">{area}</p>
        <nav className="internal-nav">
          {groups.map((group) => (
            <div className="internal-nav-group" key={group.label}>
              <p className="internal-nav-label">{group.label}</p>
              {group.items.map((item) => (
                <button key={item.id} type="button"
                        className={`internal-nav-item ${active === item.id ? 'active' : ''}`}
                        aria-current={active === item.id ? 'page' : undefined}
                        onClick={() => choose(item)}>
                  <span className="internal-nav-icon" aria-hidden="true">{item.icon}</span>
                  <span className="internal-nav-text">{item.label}</span>
                  {item.badge > 0 && <span className="internal-nav-badge" aria-label={`${item.badge} pendente(s)`}>{item.badge}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="internal-sidebar-foot">
          {email && <p className="internal-user" title={email}>👤 <span>{email}</span></p>}
          <a className="internal-foot-link" href="/sobre-atualizacoes">ℹ️ Sobre e atualizações · {versionLabel()}</a>
          <a className="internal-foot-link" href="/">← Voltar para a loja</a>
          {onSignOut && <button type="button" className="internal-foot-link internal-signout" onClick={onSignOut}>Sair</button>}
        </div>
      </aside>
      <div className="internal-main">
        <header className="internal-topbar">
          <button ref={menuBtn} type="button" className="internal-menu-btn" aria-label="Abrir menu lateral" aria-controls="internal-sidebar"
                  aria-expanded={open} onClick={() => setOpen(true)}>
            <span aria-hidden="true">☰</span><span>Menu</span>
          </button>
          <div className="internal-heading">
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <div className="internal-top-actions">
            {topExtra}
            {email && <span className="internal-email-chip" title={email}>{email}</span>}
            <a className="internal-top-link" href="/">Ver loja</a>
            {onSignOut && <button type="button" className="internal-top-link" onClick={onSignOut}>Sair</button>}
          </div>
        </header>
        <main className="internal-content">{children}</main>
      </div>
    </div>
  );
}
