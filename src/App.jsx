import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import Login from './pages/Login.jsx';
import ProjectList from './pages/ProjectList.jsx';
import Workspace from './pages/Workspace.jsx';
import Users from './pages/Users.jsx';
import Account from './pages/Account.jsx';
import Manual from './pages/Manual.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState({ name: 'projects' });

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    api('/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  if (checking) return <div className="center muted">กำลังโหลด...</div>;
  if (!user) return <Login onLogin={setUser} />;

  const go = (name, extra = {}) => setPage({ name, ...extra });
  const logout = async () => {
    try {
      await api('/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    setToken(null);
    setUser(null);
    setPage({ name: 'projects' });
  };

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Project Management</h1>
          <div className="sub">
            {user.name} (@{user.username}) · {user.role === 'superuser' ? 'Superuser' : user.role === 'admin' ? 'Admin' : 'ผู้ใช้งาน'}
          </div>
        </div>
        <nav className="top-nav">
          <button className={page.name === 'projects' || page.name === 'project' ? 'active' : ''} onClick={() => go('projects')}>
            โครงการ
          </button>
          {user.role === 'superuser' && (
            <button className={page.name === 'users' ? 'active' : ''} onClick={() => go('users')}>
              ผู้ใช้
            </button>
          )}
          <button className={page.name === 'manual' ? 'active' : ''} onClick={() => go('manual')}>
            คู่มือการใช้งาน
          </button>
          <button className={page.name === 'account' ? 'active' : ''} onClick={() => go('account')}>
            บัญชีของฉัน
          </button>
          <button onClick={logout}>ออกจากระบบ</button>
        </nav>
      </header>

      <main>
        {page.name === 'projects' && <ProjectList user={user} onOpen={(id) => go('project', { id })} />}
        {page.name === 'project' && (
          <Workspace key={page.id} projectId={page.id} user={user} onBack={() => go('projects')} />
        )}
        {page.name === 'users' && user.role === 'superuser' && <Users />}
        {page.name === 'account' && <Account />}
        {page.name === 'manual' && <Manual />}
      </main>
    </div>
  );
}
