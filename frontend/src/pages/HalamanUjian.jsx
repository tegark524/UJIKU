// src/pages/HalamanUjian.jsx
import { useState, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'; // Tambah useSearchParams
import '../App.css';

const HalamanUjian = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    // Ambil ID dari URL (untuk teman) atau dari State (untuk creator)
    const urlUjianId = searchParams.get('id');
    const stateUjianId = location.state?.ujianId;
    const activeUjianId = stateUjianId || urlUjianId;

    // STATE
    const [questionsList, setQuestionsList] = useState(location.state?.soalData || []);
    const [status, setStatus] = useState('loading'); // 'loading', 'buffer', 'ujian', 'hasil'
    const [currentIndex, setCurrentIndex] = useState(0);
    const [jawabanUser, setJawabanUser] = useState({});
    const [hasil, setHasil] = useState(null);
    const [loadingAction, setLoadingAction] = useState(false);

    // --- 1. INISIALISASI DATA ---
    useEffect(() => {
        // Skenario A: Creator (Data sudah ada dari upload)
        if (location.state?.soalData) {
            setQuestionsList(location.state.soalData);
            setStatus('buffer'); // Masuk ke Buffer Zone dulu
        }
        // Skenario B: Teman (Buka link, perlu fetch data)
        else if (urlUjianId) {
            fetchUjianData(urlUjianId);
        }
        // Skenario C: Nyasar (Gak ada data)
        else {
            alert("Link tidak valid atau belum upload materi.");
            navigate('/');
        }
    }, [location.state, urlUjianId, navigate]);

    const fetchUjianData = async (id) => {
        try {
            const res = await fetch(`http://localhost:5000/api/get_ujian/${id}`);
            if (res.ok) {
                const data = await res.json();
                setQuestionsList(data.soal_ujian);
                setStatus('buffer'); // Sukses load -> Masuk Buffer
            } else {
                alert("Ujian tidak ditemukan (mungkin server restart?).");
                navigate('/');
            }
        } catch (e) {
            alert("Gagal koneksi server.");
            navigate('/');
        }
    };

    // --- LOGIKA UJIAN ---
    const mulaiUjian = () => {
        setStatus('ujian');
    };

    const copyLink = () => {
        const link = `${window.location.origin}/ujian?id=${activeUjianId}`;
        navigator.clipboard.writeText(link);
        alert("Link tersalin! Kirim ke temanmu: " + link);
    };

    const handlePilihJawaban = (opsiHuruf) => {
        setJawabanUser({ ...jawabanUser, [questionsList[currentIndex].id]: opsiHuruf });
    };

    const selesaikanUjian = async () => {
        if (!window.confirm("Yakin ingin menyelesaikan ujian?")) return;
        setLoadingAction(true);
        try {
            const response = await fetch('http://localhost:5000/api/submit_ujian', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ujian_id: activeUjianId, jawaban: jawabanUser }),
            });
            const data = await response.json();
            if (response.ok) {
                setHasil(data);
                setStatus('hasil');
            } else {
                alert("Gagal menilai: " + data.error);
            }
        } catch (e) { alert("Error koneksi."); }
        finally { setLoadingAction(false); }
    };

    const handleRetry = () => {
        const shuffled = [...questionsList];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        setQuestionsList(shuffled);
        setJawabanUser({});
        setHasil(null);
        setCurrentIndex(0);
        setStatus('ujian'); // Langsung mulai
        window.scrollTo(0, 0);
    };

    // ================= TAMPILAN: LOADING =================
    if (status === 'loading') {
        return <div className="exam-container" style={{ textAlign: 'center', marginTop: 50 }}>
            <h2>🔄 Memuat Data Ujian...</h2>
        </div>;
    }

    // ================= TAMPILAN: BUFFER ZONE (LOBBY) =================
    if (status === 'buffer') {
        return (
            <div className="home-container" style={{ textAlign: 'center' }}>
                <h1 style={{ fontSize: '3rem', marginBottom: 10 }}>🚀 Siap Ujian?</h1>
                <p style={{ color: '#666', marginBottom: 30 }}>
                    Total Soal: <strong>{questionsList.length}</strong> | Waktu: Bebas
                </p>

                <div style={{ display: 'flex', gap: 15, justifyContent: 'center', flexDirection: 'column' }}>
                    <button onClick={mulaiUjian} className="btn-finish" style={{ fontSize: '1.2rem', padding: 20 }}>
                        ▶️ MULAI KERJAKAN
                    </button>

                    {/* Tombol Share hanya muncul jika data valid */}
                    <button onClick={copyLink} className="btn-secondary">
                        🔗 Copy Link Invite Teman
                    </button>
                </div>

                <div style={{ marginTop: 30, fontSize: 13, color: '#999' }}>
                    ID Ujian: {activeUjianId}
                </div>
            </div>
        );
    }

    // ================= TAMPILAN: HASIL =================
    if (status === 'hasil' && hasil) {
        return (
            <div className="exam-container hasil-page-wide">
                <h2 className="judul-hasil">🎉 Laporan Hasil Ujian</h2>
                <div className="hasil-split-wrapper">
                    <div className="hasil-kiri-score">
                        <div className="skor-card-compact">
                            <div className="skor-circle-large">
                                <span className="angka">{hasil.skor}</span>
                                <span className="label">Nilai Akhir</span>
                            </div>
                            <div className="skor-stats">
                                <div className="stat-item benar"><span className="stat-val">{hasil.benar}</span>Benar</div>
                                <div className="stat-item salah"><span className="stat-val">{hasil.total - hasil.benar}</span>Salah</div>
                            </div>
                        </div>
                        <div className="action-buttons-vertical">
                            <button onClick={handleRetry} className="btn-action btn-retry">🔄 Ulangi (Acak Soal)</button>
                            {/* Jika Teman, Tombol Home akan reload ke halaman awal (upload) tapi mereka ga punya file, jadi wajar kembali ke home */}
                            <button onClick={() => navigate('/')} className="btn-action btn-home">🏠 Menu Utama</button>
                        </div>
                    </div>

                    <div className="hasil-kanan-review">
                        <h3 className="review-title">📝 Pembahasan</h3>
                        <div className="list-pembahasan">
                            {questionsList.map((soal, index) => {
                                const d = hasil.detail.find(x => x.id === soal.id);
                                const isBenar = d?.status === 'Benar';
                                return (
                                    <div key={soal.id} className={`pembahasan-item ${isBenar ? 'item-benar' : 'item-salah'}`}>
                                        <div className="pembahasan-header">
                                            <span className="nomor-badge">#{index + 1}</span>
                                            <span className={`status-badge ${isBenar ? 'status-ok' : 'status-err'}`}>{isBenar ? 'Benar' : 'Salah'}</span>
                                        </div>
                                        <p className="soal-text-review">{soal.soal}</p>
                                        <div className="review-grid">
                                            <div className="review-box user-ans"><span className="mini-label">Kamu</span><span className={`ans-value ${isBenar ? 'text-green' : 'text-red'}`}>{d?.jawaban_kamu}</span></div>
                                            <div className="review-box key-ans"><span className="mini-label">Kunci</span><span className="ans-value text-green">{d?.kunci_benar}</span></div>
                                        </div>
                                        {!isBenar && <div className="kunci-text-box"><strong>Koreksi:</strong> {soal.opsi[d?.kunci_benar]}</div>}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // ================= TAMPILAN: MENGERJAKAN (UJIAN) =================
    const soalAktif = questionsList[currentIndex];
    const jawabanTerpilih = jawabanUser[soalAktif.id];

    return (
        <div className="exam-container">
            <div className="ujian-wrapper">
                <div className="soal-main-area">
                    <div className="header-soal">
                        <span className="badge-nomor">Soal {currentIndex + 1}</span>
                        <span className="sisa-soal-info">/ {questionsList.length}</span>
                    </div>
                    <h3 className="soal-text">{soalAktif.soal}</h3>
                    <div className="pilihan-container">
                        {Object.entries(soalAktif.opsi).map(([huruf, teks]) => (
                            <div key={huruf} className={`pilihan-item ${jawabanTerpilih === huruf ? 'selected' : ''}`} onClick={() => handlePilihJawaban(huruf)}>
                                <span className="huruf-badge">{huruf}</span><span className="teks-opsi">{teks}</span>
                            </div>
                        ))}
                    </div>
                    <div className="navigasi-tombol">
                        <button onClick={() => currentIndex > 0 && setCurrentIndex(currentIndex - 1)} disabled={currentIndex === 0} className="btn-secondary">Kembali</button>
                        {currentIndex === questionsList.length - 1 ?
                            <button onClick={selesaikanUjian} className="btn-finish" disabled={loadingAction}>{loadingAction ? '...' : 'Selesai'}</button> :
                            <button onClick={() => setCurrentIndex(currentIndex + 1)}>Lanjut</button>
                        }
                    </div>
                </div>
                <div className="sidebar-navigasi">
                    <h4>Status</h4>
                    <div className="grid-nomor">
                        {questionsList.map((s, i) => (
                            <button key={s.id} onClick={() => setCurrentIndex(i)} className={`kotak-nomor ${i === currentIndex ? 'aktif' : ''} ${jawabanUser[s.id] ? 'terjawab' : ''}`}>{i + 1}</button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default HalamanUjian;