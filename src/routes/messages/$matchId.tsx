import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { readSession } from "@/server/auth/current";
import { loadChatPage } from "@/server/chat/load";

type ChatMessage = { id: string; role: string; body: string; createdAt: string };
type ChatPayload = {
  name: string;
  photoUrl: string | null;
  typing: boolean;
  messages: ChatMessage[];
};

export const Route = createFileRoute("/messages/$matchId")({
  beforeLoad: async () => {
    const session = await readSession();
    if (session.kind !== "user") throw redirect({ to: "/login" });
  },
  loader: ({ params }) => loadChatPage({ data: params.matchId }),
  component: ChatPage,
});

function ChatPage() {
  const { matchId } = Route.useParams();
  const initial = Route.useLoaderData();
  const [chat, setChat] = useState<ChatPayload | null>(initial ?? null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function reload() {
    const response = await fetch(`/api/matches/${matchId}/messages`);
    if (!response.ok) return;
    setChat((await response.json()) as ChatPayload);
  }

  useEffect(() => {
    if (!chat?.typing && !sending) return;
    const timer = window.setInterval(() => {
      void fetch(`/api/matches/${matchId}/messages`)
        .then((response) => (response.ok ? response.json() : null))
        .then((body: ChatPayload | null) => {
          if (body) setChat(body);
        });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [chat?.typing, sending, matchId]);

  async function send() {
    const value = text.trim();
    if (!value) return;
    setSending(true);
    setError(null);
    const response = await fetch(`/api/matches/${matchId}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: value }),
    });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    setSending(false);
    if (!response.ok) {
      setError(body?.error ?? "Не удалось отправить.");
      return;
    }
    setText("");
    await reload();
  }

  return (
    <main className="flex min-h-dvh flex-col bg-bg">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-3 py-2">
        <Link
          to="/messages"
          aria-label="Назад"
          className="flex h-11 w-11 items-center justify-center text-xl"
        >
          ‹
        </Link>
        {chat?.photoUrl ? (
          <img src={chat.photoUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span className="h-10 w-10 rounded-full bg-fill" />
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {chat?.name ?? "…"}{" "}
            <span className="rounded-full bg-fill px-1.5 py-0.5 text-[11px] font-semibold uppercase text-muted">
              ии
            </span>
          </p>
          <p className="text-xs text-muted">{chat?.typing ? "печатает…" : "была в сети недавно"}</p>
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-4">
        {chat?.messages.map((message) => (
          <p
            key={message.id}
            className={`max-w-[80%] rounded-[18px] px-3 py-2 text-[15px] leading-relaxed ${
              message.role === "user"
                ? "ml-auto rounded-br-md bg-accent text-on-accent"
                : "mr-auto rounded-bl-md bg-fill text-fg"
            }`}
          >
            {message.body}
          </p>
        ))}
        {chat?.typing ? (
          <p
            className="mr-auto flex h-9 items-center gap-1 rounded-[18px] rounded-bl-md bg-fill px-3"
            aria-label="печатает"
          >
            <Dot />
            <Dot />
            <Dot />
          </p>
        ) : null}
        {error ? <p className="text-sm text-accent">{error}</p> : null}
      </div>
      <form
        className="flex items-center gap-2 border-t border-line bg-surface px-3 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Сообщение"
          className="h-12 flex-1 rounded-full bg-fill px-4 text-[15px] outline-none"
        />
        <button
          type="submit"
          aria-label="Отправить"
          disabled={sending}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-on-accent disabled:opacity-60"
        >
          ➤
        </button>
      </form>
    </main>
  );
}

function Dot() {
  return <span className="h-1.5 w-1.5 rounded-full bg-muted" />;
}
