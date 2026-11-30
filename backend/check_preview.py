import asyncio, re, httpx
from app.providers.google_preview import find_video_id, _unescape

async def main():
    link = input("Paste the content.js link: ").strip()
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(link)
    text = _unescape(r.text)
    open("preview.txt", "w", encoding="utf-8").write(text)
    print("Status:", r.status_code, "| Size:", len(text))
    print("Video ID:", find_video_id(r.text))
    for word in ["insertPreview", "yt_video_id", "video_id", "video_videoId",
                 "ytimg", "youtube", "googlevideo", "<iframe"]:
        print(word, "->", word in text)

asyncio.run(main())