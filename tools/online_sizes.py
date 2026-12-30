"""Measures online play without a big screen: every game, five window sizes. Needs the server on 8080.

python3 tools/online_sizes.py "Ludo" "Party Chess"
"""
import os,sys,json,time
OUT="C:/tmp/online" if os.name=="nt" else "/tmp/online"; os.makedirs(OUT,exist_ok=True)
from playwright.sync_api import sync_playwright
B="http://127.0.0.1:8080"; SIZES=[(390,844),(768,1024),(1024,768),(1440,900),(2000,1020)]
AUDIT=open("tests/ui/audit.js",encoding="utf-8").read()
CLIP="""()=>{const all=[];const walk=n=>{for(const e of n.children){all.push(e);if(e.shadowRoot)walk(e.shadowRoot);walk(e)}};walk(document.getElementById('phoneMain'));
const up=e=>e.parentElement||(e.getRootNode().host||null);const bad={};let area=0;const seen=[];
for(const e of all){if(!e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue;const r=e.getBoundingClientRect();if(r.width<8||r.height<8||e.closest('svg')&&e.tagName!=='svg')continue;
 for(let p=up(e);p&&p!==document.body;p=up(p)){const s=getComputedStyle(p);if(!/hidden|clip/.test(s.overflowX+s.overflowY))continue;const q=p.getBoundingClientRect();const x=Math.max(q.left-r.left,r.right-q.right),y=Math.max(q.top-r.top,r.bottom-q.bottom);if((x>6&&/hidden|clip/.test(s.overflowX)||y>6&&/hidden|clip/.test(s.overflowY))){const k=(typeof e.className==='string'&&e.className||e.id||e.tagName).toString().split(' ')[0];bad[k]=Math.max(bad[k]||0,Math.round(Math.max(x,y)))}break}}
const m=(document.getElementById('phFit')||document.querySelector('.phmain')).getBoundingClientRect(),f=document.getElementById('phFit'),o=document.getElementById('phScroll')||document.getElementById('online');const t=f&&f.style.transform;
let sc=1;if(f){const g=new DOMMatrix(getComputedStyle(f).transform);sc=+g.a.toFixed(2)}
return{cut:Object.entries(bad).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x.join(' ')+'px'),width:Math.round(m.width/innerWidth*100),scale:sc,scroll:o.scrollHeight-o.clientHeight,mirror:!!document.querySelector('.phmirror:not([hidden]) .gamehost')}}"""
def host(b,title,slug):
    p=b.new_context(viewport={"width":2000,"height":1020}).new_page(); errs=[]; p.on("pageerror",lambda e:errs.append(str(e)[:90]))
    p.goto(B+"/#table"); p.fill("#phName","Asha"); p.locator("#online form button").first.click(); p.locator(".phgame").first.wait_for(timeout=15000)
    p.locator(".phgame",has_text=title).first.click(); start=p.locator("#phoneMain button",has_text="Start "+title); start.wait_for(); p.wait_for_timeout(400)
    for _ in range(3):
        m=p.locator("button[aria-label='One more CPU player']:not([disabled])")
        if m.count(): m.click(); p.wait_for_timeout(250)
    for _ in range(6):
        if not p.locator(".pherr").count(): break
        for l in ("One less CPU player","One more CPU player"):
            m=p.locator(f"button[aria-label='{l}']:not([disabled])")
            if m.count(): m.click(); p.wait_for_timeout(250); break
    start.click(); p.wait_for_timeout(2600); out=[]
    for w,h in SIZES:
        p.set_viewport_size({"width":w,"height":h}); p.wait_for_timeout(450); r=p.evaluate(CLIP); r["size"]=f"{w}x{h}"; r["issues"]=sorted({i["kind"] for i in p.evaluate(AUDIT)}); out.append(r); p.screenshot(path=f"{OUT}/{slug}-{w}.png")
    p.context.close(); return out,errs
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ["CHROME"])
    for a in sys.argv[1:] or ["Ludo","Snakes & Ladders","Business","Chess","Party Chess","Word Tiles","Chinese Checkers","Connect 4","Colour Clash","Bluff","Bhabhi","Tambola","Seep", "Teen Do Paanch", "Teen Patti", "Poker","Name Place Animal Thing","Tic Tac Toe","Raja Mantri Chor Sipahi","Dots and Boxes","Hangman","Atlas"]:
        slug=a.split()[0].lower()+("-t" if a=="Tic Tac Toe" else "")
        try:
            o,e=host(b,a,slug); print(json.dumps({"game":a,"r":o,"errs":e}),flush=True)
        except Exception as x: print(json.dumps({"game":a,"fail":str(x)[:200]}),flush=True)
