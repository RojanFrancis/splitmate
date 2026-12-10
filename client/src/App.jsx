import { Link, Route, Routes } from 'react-router-dom';
import GroupList from './pages/GroupList.jsx';
import GroupDetail from './pages/GroupDetail.jsx';

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          Split<span>Mate</span>
        </Link>
        <span className="tagline">Shared expenses, settled fairly</span>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<GroupList />} />
          <Route path="/groups/:groupId" element={<GroupDetail />} />
          <Route path="*" element={<p className="empty">Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
    </div>
  );
}
