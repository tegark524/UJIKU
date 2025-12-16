// src/pages/Beranda.jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../App.css';

const Beranda = () => {
    const navigate = useNavigate();

    // --- STATE ---
    const [file, setFile] = useState(null);
    const [jumlahSoal, setJumlahSoal] = useState(10);
    const [kesulitan, setKesulitan] = useState('Normal');
    const [instruksiTambahan, setInstruksiTambahan] = useState('');

    // State untuk Switch Opsi
    const [useOptionD, setUseOptionD] = useState(true);
    const [useOptionE, setUseOptionE] = useState(true);

    // State UI
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    // --- LOGIKA SWITCH CERDAS ---
    const handleToggleD = (e) => {
        const isChecked = e.target.checked;
        setUseOptionD(isChecked);
        if (!isChecked) setUseOptionE(false); // Matikan E jika D mati
    };

    const handleToggleE = (e) => {
        const isChecked = e.target.checked;
        setUseOptionE(isChecked);
        if (isChecked) setUseOptionD(true); // Nyalakan D jika E nyala
    };

    const getFormatString = () => {
        let base = "A B C";
        if (useOptionD) base += " D";
        if (useOptionE) base += " E";
        return base;
    };

    // --- KIRIM DATA KE BACKEND ---
    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage('Memproses materi dan membuat soal... Mohon tunggu.');

        const formData = new FormData();
        formData.append('file', file);
        formData.append('jumlah_soal', jumlahSoal);
        formData.append('format_pilihan', getFormatString());
        formData.append('tingkat_kesulitan', kesulitan);
        formData.append('instruksi_tambahan', instruksiTambahan);

        try {
            const response = await fetch('http://localhost:5000/api/upload_materi', {
                method: 'POST',
                body: formData,
            });

            const data = await response.json();

            if (response.ok) {
                setMessage('Berhasil! Mengalihkan ke halaman ujian...');
                // PINDAH HALAMAN sambil membawa data soal
                navigate('/ujian', {
                    state: {
                        soalData: data.soal_ujian,
                        ujianId: data.ujian_id
                    }
                });
            } else {
                setMessage(`Error: ${data.error || 'Terjadi kesalahan saat upload.'}`);
            }
        } catch (error) {
            console.error('Error:', error);
            setMessage('Gagal terhubung ke server Backend. Pastikan Flask berjalan.');
        } finally {
            setLoading(false);
        }
    };

    // --- RENDER HALAMAN ---
    return (
        // PENTING: Gunakan 'home-container' agar lebar form pas (600px)
        <div className="home-container">
            <h1>UJIKU: Platform Ujian Mandiri</h1>

            {message && <p className={`status-message ${loading ? 'loading' : ''}`}>{message}</p>}

            <form onSubmit={handleSubmit} className="ujian-form">
                <h3>1. Unggah File Materi (PDF, DOCX, PPTX)</h3>
                <input
                    type="file"
                    accept=".pdf,.docx,.pptx"
                    onChange={(e) => setFile(e.target.files[0])}
                    required
                />

                <div className="input-group">
                    <h3>2. Atur Parameter Ujian</h3>

                    <label>
                        Jumlah Soal:
                        <input
                            type="number"
                            min="1"
                            max="100"
                            value={jumlahSoal}
                            onChange={(e) => setJumlahSoal(e.target.value)}
                            required
                        />
                    </label>

                    <label>
                        Tingkat Kesulitan:
                        <select value={kesulitan} onChange={(e) => setKesulitan(e.target.value)}>
                            <option value="Easy">Easy</option>
                            <option value="Normal">Normal</option>
                            <option value="Hard">Hard</option>
                        </select>
                    </label>

                    {/* --- BAGIAN SWITCH PILIHAN JAWABAN --- */}
                    <div className="option-settings">
                        <label style={{ marginBottom: '10px' }}>Format Pilihan Jawaban:</label>

                        <div className="switches-container">
                            {/* Opsi A B C (Statis/Mati) */}
                            <div className="switch-item disabled">
                                <span className="switch-label">Opsi A, B, C</span>
                                <span className="badge">Wajib</span>
                            </div>

                            {/* Opsi D */}
                            <label className="switch-item">
                                <span className="switch-label">Tambah Opsi D</span>
                                <div className="toggle-switch">
                                    <input
                                        type="checkbox"
                                        checked={useOptionD}
                                        onChange={handleToggleD}
                                    />
                                    <span className="slider round"></span>
                                </div>
                            </label>

                            {/* Opsi E */}
                            <label className="switch-item">
                                <span className="switch-label">Tambah Opsi E</span>
                                <div className="toggle-switch">
                                    <input
                                        type="checkbox"
                                        checked={useOptionE}
                                        onChange={handleToggleE}
                                    />
                                    <span className="slider round"></span>
                                </div>
                            </label>
                        </div>

                        {/* Preview Hasil */}
                        <p className="format-preview">
                            Preview Format: <strong>{getFormatString().replace(/ /g, ', ')}</strong>
                        </p>
                    </div>

                    <label>
                        Instruksi Tambahan (Opsional):
                        <textarea
                            rows="3"
                            value={instruksiTambahan}
                            onChange={(e) => setInstruksiTambahan(e.target.value)}
                            placeholder="Contoh: Fokuskan soal pada topik 'Algoritma Sortir'..."
                        ></textarea>
                    </label>
                </div>

                <button type="submit" disabled={!file || loading}>
                    {loading ? 'Membuat...' : 'Buat Ujian Otomatis'}
                </button>
            </form>
        </div>
    );
}

export default Beranda;