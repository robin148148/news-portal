// Netlify Serverless Function đọc tiếng Việt trực tuyến (MP3) cho Cổng Tin Tức 24/7

export default async (req) => {
  const url = new URL(req.url);
  let text = (url.searchParams.get("q") || "").trim();

  if (!text && req.method === "POST") {
    try {
      const body = await req.json();
      text = String(body?.text || "").trim();
    } catch {}
  }

  text = text.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!text) {
    return Response.json({ error: "Thiếu nội dung cần đọc." }, { status: 400 });
  }

  const ttsUrl =
    "https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=" +
    encodeURIComponent(text);

  try {
    const upstream = await fetch(ttsUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        Referer: "https://translate.google.com/",
      },
    });
    if (!upstream.ok) {
      return Response.json({ error: `TTS upstream ${upstream.status}` }, { status: 502 });
    }
    const buf = await upstream.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    return Response.json(
      { error: `Lỗi TTS: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 }
    );
  }
};

export const config = {
  path: "/api/tts",
  method: ["GET", "POST"],
  rateLimit: {
    windowLimit: 40,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
    action: "rate_limit",
  },
};
