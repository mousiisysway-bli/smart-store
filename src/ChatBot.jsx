import { useEffect, useRef, useState } from "react";
import "./ChatBot.css";

const API = import.meta.env.VITE_API_URL || "";
const money = (n) => "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const WELCOME = {
  from: "bot",
  text: "Hello! 👋 I'm the Smart Store assistant. How can I help you today?",
  quick: ["Show products", "Show categories", "How to order?", "Track my order"],
};

// onAddToCart(product) comes from App.jsx so the bot can add items to the real cart
export default function ChatBot({ onAddToCart }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typing, open]);

  async function send(text) {
    const msg = (text ?? input).trim();
    if (!msg || typing) return;
    setInput("");
    setMessages((m) => [...m, { from: "user", text: msg }]);
    setTyping(true);
    try {
      const res = await fetch(`${API}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || "failed");
      // small delay so it feels like the bot is typing
      await new Promise((r) => setTimeout(r, 450));
      setMessages((m) => [...m, { from: "bot", text: data.text, products: data.products, quick: data.quick }]);
    } catch {
      setMessages((m) => [
        ...m,
        { from: "bot", text: "Sorry, I couldn't reach the server 😕 Please try again in a moment.", quick: ["Show products"] },
      ]);
    } finally {
      setTyping(false);
    }
  }

  const lastBotIndex = messages.map((m) => m.from).lastIndexOf("bot");

  return (
    <>
      {open && (
        <div className="chat-window" role="dialog" aria-label="Chat assistant">
          <div className="chat-head">
            <div className="chat-avatar">🤖</div>
            <div className="chat-title">
              <strong>Smart Assistant</strong>
              <span>● Online</span>
            </div>
            <button className="chat-close" onClick={() => setOpen(false)} aria-label="Close chat">
              ✕
            </button>
          </div>

          <div className="chat-body">
            {messages.map((m, i) => (
              <div key={i} className={`chat-row ${m.from}`}>
                <div className="chat-bubble">{m.text}</div>

                {m.products?.length > 0 && (
                  <div className="chat-products">
                    {m.products.map((p) => (
                      <div className="chat-product" key={p.id}>
                        <img src={p.thumbnail} alt={p.title} />
                        <div className="chat-product-info">
                          <b>{p.title}</b>
                          <span>{money(p.price)}</span>
                          <small className={p.stock > 0 ? "" : "out"}>
                            {p.stock > 0 ? `${p.stock} in stock` : "Out of stock"}
                          </small>
                        </div>
                        <button disabled={p.stock <= 0} onClick={() => onAddToCart?.(p)}>
                          {p.stock > 0 ? "Add" : "Sold"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {m.from === "bot" && i === lastBotIndex && m.quick?.length > 0 && (
                  <div className="chat-quick">
                    {m.quick.map((q) => (
                      <button key={q} onClick={() => send(q)}>
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {typing && (
              <div className="chat-row bot">
                <div className="chat-bubble typing">
                  <i /> <i /> <i />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="chat-input"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your question..."
              maxLength={300}
            />
            <button disabled={!input.trim() || typing} aria-label="Send">
              ➤
            </button>
          </form>
        </div>
      )}

      <button className="chat-fab" onClick={() => setOpen((o) => !o)} aria-label="Open chat">
        {open ? "✕" : "💬"}
      </button>
    </>
  );
}
