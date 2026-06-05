from PyPDF2 import PdfReader
import argparse
import os
from dotenv import load_dotenv
from groq import Groq

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

load_dotenv()

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

ap = argparse.ArgumentParser()
ap.add_argument("-d", "--dir", default="data")
args = vars(ap.parse_args())

pdf_folder = args["dir"]

def chunk_text(text, chunk_size=1000, overlap=200):
    chunks = []
    start = 0

    while start < len(text):
        end = start + chunk_size
        chunks.append(text[start:end])
        start += chunk_size - overlap

    return chunks

documents = []

for filename in os.listdir(pdf_folder):
    if filename.lower().endswith(".pdf"):
        pdf_path = os.path.join(pdf_folder, filename)
        pdf_reader = PdfReader(pdf_path)

        print(f"[INFO] Reading {pdf_path}")

        for page_number, page in enumerate(pdf_reader.pages, start=1):
            extracted = page.extract_text()

            if extracted:
                for chunk in chunk_text(extracted):
                    documents.append({
                        "content": chunk,
                        "source": filename,
                        "page": page_number,
                        "link": f"{pdf_path}#page={page_number}"
                    })

if not documents:
    print("[ERROR] Tidak ada teks yang berhasil dibaca dari PDF.")
    exit()

texts = [doc["content"] for doc in documents]

print("[INFO] Building TF-IDF index...")

vectorizer = TfidfVectorizer(
    ngram_range=(1, 2),
    lowercase=True
)

tfidf_matrix = vectorizer.fit_transform(texts)

print("[INFO] Starting BOT...")

def search_docs(query, k=5):
    query_lower = query.lower()

    # keyword booster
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

while True:
    pertanyaan = input("\nanda > ")

    if pertanyaan.lower() in ["exit", "quit", "keluar"]:
        print("bot > selesai.")
        break

    docs = search_docs(pertanyaan, k=6)

    if not docs:
        print("bot > Saya tidak menemukan jawabannya di dokumen.")
        continue

    context = "\n\n".join([doc["content"] for doc in docs])

    prompt = f"""
Jawab pertanyaan hanya berdasarkan konteks dokumen berikut.
Jika jawabannya tidak ada di konteks, jawab:
"Saya tidak menemukan jawabannya di dokumen."

Konteks:
{context}

Pertanyaan:
{pertanyaan}
"""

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

    print("\nbot >", response.choices[0].message.content)

    print("\nSumber:")
    used_sources = set()

    for doc in docs:
        source_text = f'- {doc["source"]}, halaman {doc["page"]}: {doc["link"]}'

        if source_text not in used_sources:
            print(source_text)
            used_sources.add(source_text)