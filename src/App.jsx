import { useState, useEffect, useRef } from "react";
import { 
  Send, Bot, User, FileText, Loader2, GraduationCap, 
  Search, Sparkles, Sun, Moon, Menu, X, ArrowRight 
} from "lucide-react";
import "./App.css";

const API_BASE = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
  ? "http://127.0.0.1:5000/api"
  : "/api";

export default function App() {
  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Halo! Saya Academic AI Assistant. Kamu bisa bertanya tentang Pedoman Akademik, Sidang TA, Yudisium, SKS, EPrT, atau syarat kelulusan.",
      sources: [],
    },
  ]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  
  // Theme and Drawer state
  const [theme, setTheme] = useState("dark");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Backend dynamic state
  const [backendStatus, setBackendStatus] = useState("checking");
  const [documents, setDocuments] = useState([]);
  
  // Track message sources expansion state
  const [expandedSources, setExpandedSources] = useState({});
  
  const toggleSources = (index) => {
    setExpandedSources((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };
  
  const chatEndRef = useRef(null);

  const examples = [
    "Apa saja syarat daftar sidang tugas akhir?",
    "Berapa minimal SKS untuk sidang TA?",
    "Apa syarat predikat cumlaude?",
    "Berapa maksimal masa studi sarjana?",
  ];

  // Connection check useEffect
  useEffect(() => {
    const checkBackend = async () => {
      try {
        const res = await fetch(`${API_BASE}/documents`);
        if (res.ok) {
          const data = await res.json();
          setDocuments(data.files || []);
          setBackendStatus("online");
        } else {
          setBackendStatus("offline");
        }
      } catch (err) {
        setBackendStatus("offline");
      }
    };
    checkBackend();
    
    // Check backend every 8 seconds
    const interval = setInterval(checkBackend, 8000);
    return () => clearInterval(interval);
  }, []);

  // Theme configuration useEffect
  useEffect(() => {
    if (theme === "light") {
      document.body.classList.add("light-theme");
    } else {
      document.body.classList.remove("light-theme");
    }
  }, [theme]);

  // Scroll to bottom useEffect
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  const selectExample = (text) => {
    setMessage(text);
    // Close sidebar on mobile when selecting an example
    setIsSidebarOpen(false);
  };

  const sendMessage = async () => {
    if (!message.trim() || loading) return;

    const userText = message;
    setMessage("");
    setLoading(true);

    setMessages((prev) => [
      ...prev,
      { role: "user", text: userText, sources: [] },
    ]);

    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userText }),
      });

      if (!response.ok) {
        throw new Error("Server error");
      }

      const data = await response.json();

      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: data.answer || "Maaf, jawaban tidak tersedia di dokumen.",
          sources: data.sources || [],
        },
      ]);
      setBackendStatus("online");
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: `Gagal menghubungkan ke backend. Silakan pastikan server Flask Anda berjalan dengan menjalankan perintah 'python api/index.py' di folder root.`,
          sources: [],
        },
      ]);
      setBackendStatus("offline");
    } finally {
      setLoading(false);
    }
  };

  const handleEnter = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="app-wrapper">
      {/* Decorative Blur Spheres */}
      <div className="ambient-glow">
        <div className="glow-1" />
        <div className="glow-2" />
      </div>

      {/* Sidebar Mobile Backdrop overlay */}
      <div 
        className={`sidebar-overlay ${isSidebarOpen ? "visible" : ""}`} 
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar Panel */}
      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <div className="logo-container">
            <GraduationCap size={24} />
          </div>
          <div className="brand-details">
            <h1>Academic AI</h1>
            <p>RAG Document Assistant</p>
          </div>
        </div>

        <div className="sidebar-sections">
          {/* Active Documents Section */}
          <div className="section-card">
            <div className="section-title">
              <FileText size={16} />
              <span>Dokumen Terindeks</span>
            </div>
            
            {documents.length > 0 ? (
              <div className="document-list">
                {documents.map((doc, idx) => (
                  <div key={idx} className="document-item" title={doc}>
                    <FileText size={14} />
                    <span style={{ 
                      whiteSpace: "nowrap", 
                      overflow: "hidden", 
                      textOverflow: "ellipsis" 
                    }}>
                      {doc}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="document-empty">
                {backendStatus === "offline" 
                  ? "Hubungkan backend untuk memuat dokumen" 
                  : "Membaca file PDF..."}
              </div>
            )}
          </div>

          {/* Quick Examples Section */}
          <div className="section-card">
            <div className="section-title">
              <Sparkles size={16} className="text-yellow-400" />
              <span>Pertanyaan Contoh</span>
            </div>
            <div className="examples-list">
              {examples.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => selectExample(item)}
                  className="example-pill"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar Footer System Status */}
        <div className="sidebar-footer">
          <div className="status-card">
            <div className="status-title">Status Sistem</div>
            <p className="status-desc">
              React + Flask API + TF-IDF Vectorizer + Groq LLM (Llama 3.3)
            </p>
          </div>
        </div>
      </aside>

      {/* Main Chat Interface */}
      <main className="main-container">
        {/* Header */}
        <header className="main-header">
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <button 
              className="menu-toggle" 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            >
              {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="header-title-section">
              <h2>Asisten Informasi Akademik</h2>
              <p>Ajukan pertanyaan seputar aturan akademik secara instan</p>
            </div>
          </div>

          <div className="header-actions">
            {/* Connection status indicator */}
            <div className={`status-badge ${backendStatus}`}>
              <span className="pulse-dot" />
              <span>{backendStatus === "online" ? "Online" : backendStatus === "checking" ? "Checking" : "Offline"}</span>
            </div>

            {/* Light / Dark theme button */}
            <button 
              className="theme-btn" 
              onClick={toggleTheme}
              title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        {/* Chat Scroll Window */}
        <div className="chat-scroll-area">
          <div className="chat-inner-container">
            {messages.length === 1 && (
              <div className="welcome-screen">
                <div className="welcome-icon-wrapper">
                  <GraduationCap size={36} />
                </div>
                <h3>Selamat datang di Academic AI Assistant!</h3>
                <p>
                  Asisten ini dirancang untuk membantu menjawab berbagai pertanyaan seputar 
                  pedoman akademik, alur sidang, revisi, yudisium, dan persyaratan studi lainnya 
                  berdasarkan dokumen referensi yang diunggah.
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "1rem" }}>
                  <span>Pilih pertanyaan di samping atau ketik langsung di bawah</span>
                  <ArrowRight size={14} />
                </div>
              </div>
            )}

            {messages.map((item, idx) => (
              <div 
                key={idx} 
                className={`message-row ${item.role === "user" ? "user-row" : "bot-row"}`}
              >
                {item.role === "bot" && (
                  <div className="avatar">
                    <Bot size={18} />
                  </div>
                )}
                
                <div className="bubble">
                  <div className="bubble-text">
                    {/* Render basic list/bold tags if any, otherwise plain text */}
                    {item.text}
                  </div>

                  {item.sources && item.sources.length > 0 && (
                    <div className="sources-wrapper" style={{ marginTop: "1rem" }}>
                      <button 
                        className={`sources-toggle-btn ${expandedSources[idx] ? "active" : ""}`}
                        onClick={() => toggleSources(idx)}
                      >
                        <Search size={12} />
                        <span>{expandedSources[idx] ? "Sembunyikan Rujukan" : "Tampilkan Rujukan"}</span>
                      </button>
                      
                      {expandedSources[idx] && (
                        <div className="sources-card">
                          <div className="sources-label">
                            <Search size={12} />
                            <span>Kutipan Dokumen Sumber</span>
                          </div>
                          <div className="source-item-list">
                            {item.sources.map((src, sIdx) => (
                              <a 
                                key={sIdx} 
                                href={src.url} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className="source-badge"
                                title="Klik untuk membuka dokumen PDF di halaman ini"
                              >
                                <FileText size={12} />
                                <span>{src.file} (Halaman {src.page})</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {item.role === "user" && (
                  <div className="avatar">
                    <User size={18} />
                  </div>
                )}
              </div>
            ))}

            {/* AI thinking state */}
            {loading && (
              <div className="message-row bot-row">
                <div className="avatar">
                  <Bot size={18} />
                </div>
                <div className="bubble">
                  <div className="typing-indicator">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </div>
                </div>
              </div>
            )}
            
            <div ref={chatEndRef} />
          </div>
        </div>

        {/* Input Bar Footer */}
        <footer className="main-footer">
          <div className="input-container">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleEnter}
              rows={1}
              placeholder="Tulis pertanyaan Anda di sini... (tekan Enter untuk mengirim)"
              className="chat-textarea"
              disabled={loading}
            />
            <button
              onClick={sendMessage}
              disabled={loading || !message.trim()}
              className="send-button"
              title="Kirim Pesan"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
}
