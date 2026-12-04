// Netlify Serverless Function + Durable Edge Cache tổng hợp tin tức 24/7 theo thời gian thực (6 chuyên mục)

const RSS_SOURCES = [
  { name: "VnExpress", url: "https://vnexpress.net/rss/thoi-su.rss", defaultCat: "Chính trị" },
  { name: "VnExpress", url: "https://vnexpress.net/rss/so-hoa.rss", defaultCat: "Công nghệ AI" },
  { name: "Dân Trí", url: "https://dantri.com.vn/rss/xa-hoi.rss", defaultCat: "Chính trị" },
  { name: "Dân Trí", url: "https://dantri.com.vn/rss/suc-manh-so.rss", defaultCat: "Công nghệ AI" },
  { name: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/thoi-su.rss", defaultCat: "Chính trị" },
  { name: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/nhip-song-so.rss", defaultCat: "Thủ thuật IT" },
  { name: "Thanh Niên", url: "https://thanhnien.vn/rss/thoi-su.rss", defaultCat: "Chính trị" },
  { name: "Thanh Niên", url: "https://thanhnien.vn/rss/cong-nghe.rss", defaultCat: "Công nghệ AI" },
];

const HTML_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Auml: "Ä", Aring: "Å",
  egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï",
  Igrave: "Ì", Iacute: "Í", Icirc: "Î", Iuml: "Ï",
  ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö",
  Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ouml: "Ö",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü",
  Ugrave: "Ù", Uacute: "Ú", Ucirc: "Û", Uuml: "Ü",
  yacute: "ý", yuml: "ÿ", Yacute: "Ý", Yuml: "Ÿ",
  ccedil: "ç", Ccedil: "Ç", ntilde: "ñ", Ntilde: "Ñ",
  eth: "ð", ETH: "Ð",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", sbquo: "‚", bdquo: "„",
  laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…",
  middot: "·", bull: "•", deg: "°", copy: "©", reg: "®", trade: "™",
  times: "×", divide: "÷", plusmn: "±",
};

function decodeEntities(input) {
  let out = String(input || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  for (let pass = 0; pass < 2; pass++) {
    const prev = out;
    out = out
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : _;
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : _;
      })
      .replace(/&([a-z]+);/gi, (m, name) => HTML_ENTITIES[name] ?? HTML_ENTITIES[name.toLowerCase()] ?? m);
    if (out === prev) break;
  }
  return out;
}

function stripHtml(input) {
  return decodeEntities(input)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? m[1].trim() : "";
}

function extractThumbnail(block, rawDesc) {
  const fromImg = rawDesc.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (fromImg && fromImg[1]?.startsWith("http")) return decodeEntities(fromImg[1]).trim();
  const fromEnc = block.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
  if (fromEnc && fromEnc[1]?.startsWith("http")) return decodeEntities(fromEnc[1]).trim();
  const fromMedia = block.match(/<media:content[^>]+url=["']([^"']+)["']/i);
  if (fromMedia && fromMedia[1]?.startsWith("http")) return decodeEntities(fromMedia[1]).trim();
  return "";
}

function formatVnDateTime(date) {
  const vnMs = date.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(vnMs);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

function classifyCategory(textLower, defaultCat) {
  if (/(bão|áp thấp|lũ lụt|lũ quét|sạt lở|động đất|ngập lụt|thiên tai|vỡ đê|triều cường)/i.test(textLower)) {
    return "Thiên tai";
  }
  if (/(thời tiết|không khí lạnh|rét đậm|nắng nóng|mưa lớn|mưa dông|gió giật|nhiệt độ|dự báo thời tiết|cảnh báo mưa)/i.test(textLower)) {
    return "Thời tiết cực đoan";
  }
  if (/(tai nạn|tông xe|va chạm|cháy lớn|hỏa hoạn|cháy nhà|sập cầu|lật xe|tử vong tại chỗ|xe khách|xe tải)/i.test(textLower)) {
    return "Tai nạn";
  }
  if (/(thủ thuật|mẹo dùng|hướng dẫn cách|cách bật|cách tắt|bảo mật|lừa đảo mạng|mã độc|windows|android|iphone|ios|wifi|zalo|facebook)/i.test(textLower)) {
    return "Thủ thuật IT";
  }
  if (/(trí tuệ nhân tạo|\bai\b|chatgpt|gemini|openai|robot|chip bán dẫn|công nghệ|nvidia|apple|google|microsoft)/i.test(textLower)) {
    return "Công nghệ AI";
  }
  return defaultCat;
}

async function fetchFeed(source) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; TinTuc247Netlify/2.0)",
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
    });
    clearTimeout(timer);
    if (!res.ok) return [];

    const xml = await res.text();
    const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const results = [];

    for (const block of items.slice(0, 20)) {
      const title = stripHtml(extractTag(block, "title"));
      const link = decodeEntities(extractTag(block, "link")).trim();
      const rawDesc = decodeEntities(extractTag(block, "description"));
      const tldr = stripHtml(rawDesc).slice(0, 300);
      const pubRaw = stripHtml(extractTag(block, "pubDate"));
      const thumbnail = extractThumbnail(block, rawDesc);

      if (!title || !link || !link.startsWith("http")) continue;

      const parsedDate = pubRaw ? new Date(pubRaw) : new Date();
      const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const category = classifyCategory(`${title} ${tldr}`.toLowerCase(), source.defaultCat);

      results.push({
        publishedAt: formatVnDateTime(validDate),
        publishedTs: validDate.getTime(),
        category,
        title,
        tldr: tldr || title,
        source: source.name,
        link,
        thumbnail,
      });
    }
    return results;
  } catch {
    return [];
  }
}

export default async () => {
  const settled = await Promise.all(RSS_SOURCES.map(fetchFeed));
  const seenLinks = new Set();
  const seenTitles = new Set();
  const merged = [];

  for (const list of settled) {
    for (const item of list) {
      const normTitle = item.title.toLowerCase().trim();
      if (seenLinks.has(item.link) || seenTitles.has(normTitle)) continue;
      seenLinks.add(item.link);
      seenTitles.add(normTitle);
      merged.push(item);
    }
  }

  merged.sort((a, b) => b.publishedTs - a.publishedTs);

  const articles = merged.slice(0, 72).map((item, idx) => ({
    stt: idx + 1,
    publishedAt: item.publishedAt,
    category: item.category,
    title: item.title,
    tldr: item.tldr,
    source: item.source,
    link: item.link,
    thumbnail: item.thumbnail,
    prominence: idx === 0 ? "Tin tiêu điểm" : idx < 6 ? "Tin nóng" : "Tin mới",
  }));

  return Response.json(
    {
      updatedAt: formatVnDateTime(new Date()),
      count: articles.length,
      sourcesChecked: RSS_SOURCES.length,
      articles,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=180",
        "Netlify-CDN-Cache-Control": "public, max-age=600, durable",
      },
    }
  );
};

export const config = {
  path: "/api/live-news",
  method: ["GET"],
  rateLimit: {
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
    action: "rate_limit",
  },
};
