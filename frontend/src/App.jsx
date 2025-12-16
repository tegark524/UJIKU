import { Routes, Route } from 'react-router-dom';
import Beranda from './pages/Beranda';
import HalamanUjian from './pages/HalamanUjian';
import './App.css';

function App() {
  return (
    <Routes>
      <Route path="/" element={<Beranda />} />
      <Route path="/ujian" element={<HalamanUjian />} />
    </Routes>
  );
}

export default App;