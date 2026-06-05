import os
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from dotenv import load_dotenv
from PyPDF2 import PdfReader
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from groq import Groq

# Load environment variables
load_dotenv()

app = Flask(__name__)
# Enable CORS for frontend requests
CORS(app)

# Initialize Groq client
api_key = os.getenv("GROQ_API_KEY")
if not api_key:
    print("[WARNING] GROQ_API_KEY tidak ditemukan di environment/file .env!")
client = Groq(api_key=api_key)

# Configuration
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PDF_FOLDER = os.path.join(BASE_DIR, "data")
CHUNK_SIZE = 1000
OVERLAP = 200

# Global state for document indexing
documents = []
tfidf_matrix = None
vectorizer = None

def chunk_text(text, chunk_size=CHUNK_SIZE, overlap=OVERLAP):
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start += chunk_size - overlap
    return chunks

def init_index():
    global documents, tfidf_matrix, vectorizer
    
    if not os.path.exists(PDF_FOLDER):
        print(f"[ERROR] Folder data tidak ditemukan di: {PDF_FOLDER}")
        return False
        
    documents = []
    pdf_files = [f for f in os.listdir(PDF_FOLDER) if f.lower().endswith(".pdf")]
    
    if not pdf_files:
        print("[WARNING] Tidak ada file PDF di folder data.")
        return False
        
    print(f"[INFO] Membaca {len(pdf_files)} file PDF dari {PDF_FOLDER}...")
    
    for filename in pdf_files:
        pdf_path = os.path.join(PDF_FOLDER, filename)
        try:
            pdf_reader = PdfReader(pdf_path)
            for page_number, page in enumerate(pdf_reader.pages, start=1):
                extracted = page.extract_text()
                if extracted:
                    for chunk in chunk_text(extracted):
                        documents.append({
                            "content": chunk,
                            "source": filename,
                            "page": page_number,
                            "link": f"/data/{filename}#page={page_number}"
                        })
        except Exception as e:
            print(f"[ERROR] Gagal membaca {filename}: {e}")
            
    if not documents:
        print("[ERROR] Tidak ada teks yang berhasil diekstrak dari PDF.")
        return False
        
    print(f"[INFO] Total chunk teks terindeks: {len(documents)}")
    print("[INFO] Membangun indeks TF-IDF...")
    
    texts = [doc["content"] for doc in documents]
    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2),
        lowercase=True
    )
    tfidf_matrix = vectorizer.fit_transform(texts)
    print("[INFO] Indeks TF-IDF berhasil dibangun.")
    return True

# Initialize indexing on startup
index_success = init_index()

def search_docs(query, k=5):
    if not index_success or vectorizer is None or tfidf_matrix is None:
        return []
        
    query_lower = query.lower()
    
    # keyword booster (same as extract_knowledge.py)
    if any(word in query_lower for word in ["sidang", "ta", "tugas akhir", "yudisium", "revisi", "wisuda"]):
        query_lower += " persyaratan pendaftaran sidang tugas akhir timeline yudisium"
        
    query_vec = vectorizer.transform([query_lower])
    scores = cosine_similarity(query_vec, tfidf_matrix).flatten()
    
    top_indices = scores.argsort()[-k:][::-1]
    
    results = []
    for i in top_indices:
        if scores[i] > 0.01:
            results.append(documents[i])
            
    return results

@app.route("/chat", methods=["POST"])
def chat():
    if not api_key:
        return jsonify({
            "answer": "Error: GROQ_API_KEY belum dikonfigurasi di backend (.env).",
            "sources": []
        }), 500
        
    data = request.json or {}
    user_message = data.get("message", "").strip()
    
    if not user_message:
        return jsonify({"answer": "Pesan tidak boleh kosong.", "sources": []}), 400
        
    print(f"[CHAT] Menerima pertanyaan: '{user_message}'")
    
    # Retrieve relevant documents
    docs = search_docs(user_message, k=6)
    
    if not docs:
        return jsonify({
            "answer": "Saya tidak menemukan jawabannya di dokumen akademik yang tersedia.",
            "sources": []
        })
        
    # Build prompt context
    context = "\n\n".join([doc["content"] for doc in docs])
    
    prompt = f"""
Jawab pertanyaan hanya berdasarkan konteks dokumen berikut.
Jika jawabannya tidak ada di konteks, jawab:
"Saya tidak menemukan jawabannya di dokumen."

Konteks:
{context}

Pertanyaan:
{user_message}
"""
    
    try:
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {
                    "role": "system",
                    "content": "Kamu adalah asisten akademik yang menjawab singkat, jelas, dan hanya berdasarkan dokumen."
                },
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            temperature=0.2
        )
        
        answer = response.choices[0].message.content
        
        # Check if the answer indicates that the information was not found
        answer_lower = answer.lower()
        if "tidak menemukan" in answer_lower or "tidak ada di dokumen" in answer_lower or "tidak ada dalam dokumen" in answer_lower:
            return jsonify({
                "answer": answer,
                "sources": []
            })
            
        # Compile unique sources
        used_sources = []
        seen = set()
        for doc in docs:
            source_key = (doc["source"], doc["page"])
            if source_key not in seen:
                seen.add(source_key)
                used_sources.append({
                    "file": doc["source"],
                    "page": doc["page"],
                    "url": f"http://127.0.0.1:5000/data/{doc['source']}#page={doc['page']}"
                })
                
        return jsonify({
            "answer": answer,
            "sources": used_sources
        })
        
    except Exception as e:
        print(f"[ERROR] Gagal memanggil API Groq: {e}")
        return jsonify({
            "answer": f"Terjadi kesalahan saat memproses jawaban menggunakan AI: {str(e)}",
            "sources": []
        }), 500

@app.route("/data/<path:filename>", methods=["GET"])
def serve_pdf(filename):
    try:
        return send_from_directory(PDF_FOLDER, filename)
    except Exception as e:
        return jsonify({"error": f"File tidak ditemukan: {str(e)}"}), 404

@app.route("/documents", methods=["GET"])
def get_documents():
    if not index_success:
        return jsonify({
            "status": "warning",
            "message": "Dokumen belum terindeks atau folder data kosong.",
            "files": []
        })
        
    # Get unique filenames from documents state
    files = list(set([doc["source"] for doc in documents]))
    return jsonify({
        "status": "success",
        "message": f"Berhasil memuat {len(files)} dokumen.",
        "files": files
    })

if __name__ == "__main__":
    print("[START] Menjalankan Flask Server di http://127.0.0.1:5000")
    app.run(host="127.0.0.1", port=5000, debug=True)
