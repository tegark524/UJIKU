# backend/app.py - SUPPORT SHARE LINK

import os
import json
import time
import math
from flask import Flask, request, jsonify
from flask_cors import CORS
from PyPDF2 import PdfReader
from docx import Document
from pptx import Presentation
from groq import Groq

app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = 'uploads'
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
if not os.path.exists(UPLOAD_FOLDER): os.makedirs(UPLOAD_FOLDER)

ALLOWED_EXTENSIONS = {'pdf', 'docx', 'pptx'}
QUESTION_STORE = {} # Format: { "ujian_123": { "soal": [...], "kunci": {...} } }

try:
    client = Groq(api_key=os.environ.get("GROQ_API_KEY"))
except:
    client = None

# --- FUNGSI BANTUAN (Sama seperti sebelumnya) ---
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def extract_text_from_file(filepath, extension):
    text = ""
    try:
        if extension == 'pdf':
            with open(filepath, 'rb') as f:
                reader = PdfReader(f)
                for page in reader.pages: text += page.extract_text()
        elif extension == 'docx':
            doc = Document(filepath)
            for para in doc.paragraphs: text += para.text + '\n'
        elif extension == 'pptx':
            prs = Presentation(filepath)
            for slide in prs.slides:
                for shape in slide.shapes:
                    if hasattr(shape, "text"): text += shape.text + '\n'
        return text
    except: return None

def generate_soal_with_ai(materi_text, params):
    """
    Fungsi Generate Soal dengan sistem STRICT SLICING.
    Memastikan jumlah soal PAS (tidak kurang, tidak lebih) dan VALID.
    """
    if not client:
        return {"error": "Groq Client belum siap. Cek GROQ_API_KEY."}, None

    total_soal_diminta = int(params['jumlah_soal'])
    BATCH_SIZE = 10 # Kita perkecil batch size agar AI lebih fokus & tidak halusinasi
    
    num_batches = math.ceil(total_soal_diminta / BATCH_SIZE)
    
    # Hitung slice
    total_chars = len(materi_text)
    if num_batches > 0:
        chars_per_batch = int(total_chars / num_batches)
    else:
        chars_per_batch = total_chars
    
    all_soal_clean = []
    all_kunci = {}
    current_id_counter = 1 

    print(f"--- STRICT MODE: Target {total_soal_diminta} Soal ({num_batches} Batch) ---")

    for i in range(num_batches):
        # Cek dulu, apakah target sudah tercapai? Kalau sudah, STOP loop.
        if len(all_soal_clean) >= total_soal_diminta:
            print("✅ Target tercapai lebih awal. Menghentikan proses.")
            break

        # Tentukan sisa kebutuhan
        sisa_kebutuhan = total_soal_diminta - len(all_soal_clean)
        # Jangan minta lebih dari BATCH_SIZE
        soal_to_make = min(BATCH_SIZE, sisa_kebutuhan)

        # Ambil potongan teks
        start_idx = i * chars_per_batch
        end_idx = start_idx + chars_per_batch + 1000 # Buffer diperbesar biar konteks dapet
        materi_chunk = materi_text[start_idx : end_idx]
            
        print(f"🔄 Batch {i+1}: Meminta {soal_to_make} soal...")

        # Prompt System
        system_prompt = f"""
        Kamu adalah Dosen Pembuat Soal Ujian Profesional.
        Tugasmu membuat {soal_to_make} soal pilihan ganda dalam format JSON MURNI.
        
        ATURAN STRICT:
        1. Output HANYA JSON valid.
        2. Setiap soal WAJIB punya 5 opsi (A, B, C, D, E).
        3. Isi opsi tidak boleh kosong.
        4. Jangan membuat soal duplikat.
        
        FORMAT JSON:
        {{
          "soal_ujian": [
            {{ 
               "soal": "Pertanyaan...", 
               "opsi": {{"A": "...", "B": "...", "C": "...", "D": "...", "E": "..."}}, 
               "kunci": "A" 
            }}
          ]
        }}
        """

        user_prompt = f"""
        Buatlah tepat {soal_to_make} soal pilihan ganda berdasarkan teks ini.
        
        TEKS MATERI:
        {materi_chunk} 
        
        Kesulitan: {params['tingkat_kesulitan']}
        Instruksi: {params['instruksi_tambahan']}
        """
        
        # Retry logic
        success_batch = False
        for attempt in range(3):
            try:
                completion = client.chat.completions.create(
                    model="llama-3.3-70b-versatile",
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    temperature=0.5,
                    max_tokens=6000,
                    response_format={"type": "json_object"} 
                )
                
                result_text = completion.choices[0].message.content
                data = json.loads(result_text)
                batch_soals = data.get('soal_ujian', [])
                
                if len(batch_soals) > 0:
                    for q in batch_soals:
                        # --- VALIDASI SATPAM ---
                        # 1. Cek apakah kuota sudah full?
                        if len(all_soal_clean) >= total_soal_diminta:
                            break 
                        
                        # 2. Cek kelengkapan soal (Minimal ada soal dan opsi A & B)
                        if not q.get('soal') or not q.get('opsi') or not q['opsi'].get('A'):
                            continue # Skip soal rusak
                            
                        real_id = str(current_id_counter)
                        all_soal_clean.append({
                            "id": real_id,
                            "soal": q['soal'],
                            "opsi": q['opsi']
                        })
                        all_kunci[real_id] = q.get('kunci')
                        current_id_counter += 1
                    
                    success_batch = True
                    break 
                else:
                    print(f"⚠️ Batch kosong.")
            except Exception as e:
                print(f"❌ Error Batch {i+1}: {e}")
                time.sleep(2)
        
        if not success_batch:
            print(f"⚠️ Gagal di batch {i+1}.")

    print(f"✅ Selesai! Total soal final: {len(all_soal_clean)}")
    
    if len(all_soal_clean) == 0:
        return {"error": "Gagal membuat soal sama sekali."}, None
        
    return all_soal_clean, all_kunci
# --- ENDPOINT BARU UNTUK SHARE LINK ---

@app.route('/api/get_ujian/<ujian_id>', methods=['GET'])
def get_ujian(ujian_id):
    """Endpoint untuk teman mengambil soal berdasarkan ID"""
    if ujian_id not in QUESTION_STORE:
        return jsonify({"error": "Ujian tidak ditemukan atau kadaluarsa."}), 404
    
    # Kembalikan hanya soal (tanpa kunci, biar ga curang)
    data = QUESTION_STORE[ujian_id]
    return jsonify({
        "ujian_id": ujian_id,
        "soal_ujian": data['soal'], # Ambil soal yang tersimpan
        "total_soal": len(data['soal'])
    })

# --- ROUTES LAMA (DIUPDATE DIKIT) ---

@app.route('/api/upload_materi', methods=['POST'])
def upload_materi():
    # ... (Validasi file sama) ...
    if 'file' not in request.files: return jsonify({"error": "No file"}), 400
    file = request.files['file']
    if file.filename == '' or not allowed_file(file.filename): return jsonify({"error": "Invalid file"}), 400

    try:
        # ... (Params & Extract sama) ...
        params = {
            "jumlah_soal": request.form.get('jumlah_soal', 10),
            "format_pilihan": request.form.get('format_pilihan', 'A B C D E'),
            "tingkat_kesulitan": request.form.get('tingkat_kesulitan', 'Normal'),
            "instruksi_tambahan": request.form.get('instruksi_tambahan', '')
        }
        ext = file.filename.rsplit('.', 1)[1].lower()
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], file.filename)
        file.save(filepath)
        text = extract_text_from_file(filepath, ext)
        
        # Panggil AI (PASTIKAN KODE AI KAMU SUDAH LENGKAP DI ATAS)
        soal, kunci = generate_soal_with_ai(text, params)
        if "error" in soal: return jsonify(soal), 500

        ujian_id = f"ujian_{int(time.time())}"
        
        # PERUBAHAN PENTING: Simpan SOAL + KUNCI di server
        QUESTION_STORE[ujian_id] = {
            "soal": soal,  # <--- Simpan soalnya juga!
            "kunci": kunci
        }

        return jsonify({
            "message": "Sukses!",
            "ujian_id": ujian_id,
            "soal_ujian": soal
        })
    except Exception as e: return jsonify({"error": str(e)}), 500

@app.route('/api/submit_ujian', methods=['POST'])
def submit_ujian():
    # ... (Sama persis dengan sebelumnya) ...
    try:
        data = request.json
        ujian_id = data.get('ujian_id')
        jawaban_user = data.get('jawaban')

        if not ujian_id or ujian_id not in QUESTION_STORE:
            return jsonify({"error": "Data ujian kadaluarsa."}), 404
        
        kunci_benar = QUESTION_STORE[ujian_id]['kunci']
        jumlah_benar = 0
        total_soal = len(kunci_benar)
        detail_hasil = [] 

        for q_id, jawaban in jawaban_user.items():
            kunci = kunci_benar.get(str(q_id))
            is_correct = (kunci and jawaban == kunci)
            if is_correct: jumlah_benar += 1
            detail_hasil.append({
                "id": q_id,
                "jawaban_kamu": jawaban,
                "kunci_benar": kunci,
                "status": "Benar" if is_correct else "Salah"
            })

        nilai_akhir = round((jumlah_benar / total_soal) * 100, 1) if total_soal > 0 else 0
        return jsonify({ "skor": nilai_akhir, "benar": jumlah_benar, "total": total_soal, "detail": detail_hasil })
    except Exception as e: return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    # host='0.0.0.0' artinya: "Terima koneksi dari mana saja (HP/Laptop lain)"
    app.run(debug=True, host='0.0.0.0', port=5000)