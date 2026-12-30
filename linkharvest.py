"""
linkharvest.py — Zero-dependency desktop companion for Resource Reflector.
Runs on built-in Python only (no pip install). Features:
  1. Harvest & clean a clipboard URL (unrolls redirects, strips trackers, grabs title + summary)
  2. Live clipboard watcher (auto-logs harvested links to watch_session.json)
  3. Batch-convert a .txt list of URLs into harvested_vault.json for Import JSON
  4. Upgrade browser-guessed link titles & audit backup JSON for dead (404) links
  5. Export backup JSON into a printable study_notes.md study sheet
"""

import sys, os, json, time, subprocess
import urllib.request, urllib.parse
from html.parser import HTMLParser

C_RESET = "\033[0m"
C_BLUE  = "\033[34m"
C_GREEN = "\033[32m"
C_RED   = "\033[31m"

JUNK = {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "ref", "si", "igsh"}

# 1. BUILT-IN HTML READER
class PageReader(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_title = self.in_p = False
        self.title = self.desc = self.para = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self.in_title = True
        elif tag == "meta" and (a.get("name") or a.get("property") or "").lower() in ("description", "og:description"):
            if not self.desc:
                self.desc = (a.get("content") or "").strip()
        elif tag == "p" and not self.para:
            self.in_p = True

    def handle_endtag(self, tag):
        if tag == "title": self.in_title = False
        elif tag == "p": self.in_p = False

    def handle_data(self, data):
        txt = " ".join(data.split())
        if self.in_title: self.title += txt + " "
        elif self.in_p and len(txt) > 40 and not self.para: self.para = txt

# 2. OS CLIPBOARD (NO PIP)
def get_clip():
    try:
        cmd = ["powershell", "-NoProfile", "-Command", "Get-Clipboard"] if sys.platform == "win32" else (["pbpaste"] if sys.platform == "darwin" else ["xclip", "-o", "-selection", "clipboard"])
        return subprocess.check_output(cmd, text=True).strip()
    except Exception:
        return ""

def set_clip(text):
    try:
        if sys.platform == "win32":
            subprocess.run(["powershell", "-NoProfile", "-Command", "$input | Set-Clipboard"], input=text.encode("utf-8"), check=True)
        else:
            cmd = ["pbcopy"] if sys.platform == "darwin" else ["xclip", "-i", "-selection", "clipboard"]
            subprocess.run(cmd, input=text.encode("utf-8"), check=True)
    except Exception:
        pass

# 3. CLEAN URL & FETCH REAL PAGE
def clean_url(raw):
    p = urllib.parse.urlsplit(raw.strip())
    q = [(k, v) for k, v in urllib.parse.parse_qsl(p.query) if k.lower() not in JUNK and not k.lower().startswith("utm_")]
    return urllib.parse.urlunsplit((p.scheme, p.netloc, p.path, urllib.parse.urlencode(q), ""))

def fetch_link(raw):
    req = urllib.request.Request(raw, headers={"User-Agent": "Mozilla/5.0 Chrome/124.0"})
    with urllib.request.urlopen(req, timeout=8) as res:
        final_url = clean_url(res.geturl())
        html = res.read().decode("utf-8", errors="ignore")

    r = PageReader()
    r.feed(html)
    host = urllib.parse.urlsplit(final_url).netloc.replace("www.", "")
    title = r.title.strip() or host
    summary = (r.desc or r.para or "No summary found.")[:220]
    tag = "#" + host.split(".")[0] if host else "#link"
    return final_url, title, summary, tag

# 4. MODES
def harvest_clip():
    raw = get_clip()
    if not raw.startswith(("http://", "https://")):
        raw = input("Clipboard has no URL. Paste link here: ").strip()
    if not raw.startswith(("http://", "https://")):
        return print(f"\n{C_RED}[!] Copy or paste a valid http/https link first.{C_RESET}\n")
    try:
        u, title, summary, _ = fetch_link(raw)
        set_clip(f"Title: {title}\nURL: {u}\nSummary: {summary}")
        print(f"\n{C_GREEN}[+] Clean:{C_RESET} {u}\n{C_GREEN}[+] Title:{C_RESET} {title}\n{C_GREEN}[++] Copied! Press Ctrl+V in Resource Reflector.{C_RESET}\n")
    except Exception as e:
        print(f"\n{C_RED}[!] Failed: {e}{C_RESET}\n")

def watch_clip():
    print(f"\n{C_BLUE}>> Watching clipboard... (Ctrl+C to stop){C_RESET}\n")
    last = get_clip()
    session = []
    try:
        while True:
            now = get_clip()
            if now and now != last and now.startswith(("http://", "https://")) and "\n" not in now:
                try:
                    u, title, summary, tag = fetch_link(now)
                    last = f"Title: {title}\nURL: {u}\nSummary: {summary}"
                    set_clip(last)
                    session.append({"title": title, "type": "link", "content": f"{u}\n\n[Summary: {summary}]", "tags": f"{tag}, #watched"})
                    with open("watch_session.json", "w", encoding="utf-8") as f:
                        json.dump(session, f, indent=2, ensure_ascii=False)
                    print(f"{C_GREEN}[+] Ready & logged:{C_RESET} {title}")
                except Exception as e:
                    last = now
                    print(f"{C_RED}[!] Error:{C_RESET} {e}")
            time.sleep(1.2)
    except KeyboardInterrupt:
        print(f"\n{C_BLUE}>> Stopped. Logged {len(session)} links to watch_session.json.{C_RESET}\n")

def batch_txt():
    path = input("Path to .txt URLs file: ").strip()
    if not os.path.isfile(path): return print(f"{C_RED}[!] File not found.{C_RESET}\n")
    items = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            u = line.strip()
            if not u.startswith(("http://", "https://")): continue
            try:
                cu, title, summary, tag = fetch_link(u)
                items.append({"title": title, "type": "link", "content": f"{cu}\n\n[Summary: {summary}]", "tags": f"{tag}, #harvested"})
                print(f"{C_GREEN}[+]{C_RESET} {title}")
            except Exception as e:
                print(f"{C_RED}[!] Skipped {u}: {e}{C_RESET}")
    with open("harvested_vault.json", "w", encoding="utf-8") as f:
        json.dump(items, f, indent=2, ensure_ascii=False)
    print(f"\n{C_GREEN}[++] Saved {len(items)} links to harvested_vault.json{C_RESET}\n")

def audit_backup():
    path = input("Backup JSON (default: reflector_backup.json): ").strip() or "reflector_backup.json"
    if not os.path.isfile(path): return print(f"{C_RED}[!] File not found.{C_RESET}\n")
    with open(path, encoding="utf-8") as f:
        records = json.load(f)
    up = dead = 0
    for item in records:
        if (item.get("type") or "").lower() != "link": continue
        raw_u = (item.get("content") or "").splitlines()[0].strip()
        if not raw_u.startswith(("http://", "https://")): continue
        try:
            cu, title, summary, tag = fetch_link(raw_u)
            if "—" in (item.get("title") or "") or "[Summary:" not in (item.get("content") or ""):
                item["title"] = title
                item["content"] = f"{cu}\n\n[Summary: {summary}]"
                if tag not in (item.get("tags") or ""):
                    item["tags"] = f"{item.get('tags', '')}, {tag}".strip(", ")
                up += 1
            print(f"{C_GREEN}[OK]{C_RESET} {title}")
        except Exception:
            dead += 1
            print(f"{C_RED}[DEAD]{C_RESET} {raw_u}")
    with open("upgraded_backup.json", "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)
    print(f"\n{C_GREEN}[++] Upgraded {up}, dead {dead} -> saved upgraded_backup.json{C_RESET}\n")

def export_md():
    path = input("Backup JSON (default: reflector_backup.json): ").strip() or "reflector_backup.json"
    if not os.path.isfile(path): return print(f"{C_RED}[!] File not found.{C_RESET}\n")
    with open(path, encoding="utf-8") as f:
        records = json.load(f)
    out = ["# Resource Reflector — Study Notes\n"]
    for i, item in enumerate(records, 1):
        out.append(f"## {i}. {item.get('title', 'Untitled')} `[{item.get('type', 'note').upper()}]`")
        if item.get("tags"): out.append(f"**Tags:** {item['tags']}\n")
        out.append(f"{item.get('content', '')}\n\n---\n")
    with open("study_notes.md", "w", encoding="utf-8") as f:
        f.write("\n".join(out))
    print(f"\n{C_GREEN}[++] Exported {len(records)} items to study_notes.md{C_RESET}\n")

# 5. MENU
if __name__ == "__main__":
    print(f"\n{C_BLUE}=== linkharvest.py — Made by Nubaid (Zero Dependencies) ==={C_RESET}")
    print("  1. Harvest Clipboard Link\n  2. Watch Clipboard Live\n  3. Batch .txt -> JSON\n  4. Upgrade & Audit Backup JSON\n  5. Export Backup -> Markdown\n")
    c = input("Select [1-5]: ").strip()
    {"1": harvest_clip, "2": watch_clip, "3": batch_txt, "4": audit_backup, "5": export_md}.get(c, lambda: print(f"{C_RED}[!] Pick 1-5.{C_RESET}"))()
