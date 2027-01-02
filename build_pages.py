#!/usr/bin/env python3
"""Generate per-article pages, policy pages, sitemap, robots and RSS from data/news.json.
Run after publishing a new article: python3 build_pages.py"""
import json, pathlib, html, datetime, hashlib
ROOT=pathlib.Path(__file__).parent
BASE='https://stkshbdorg-lab.github.io/satkhira-news-vision-24'
data=json.loads((ROOT/'data/news.json').read_text())
arts=sorted(data['articles'], key=lambda a:a.get('publishedAt',''), reverse=True)
def esc(s): return html.escape(str(s), quote=True)
HEAD='''<!DOCTYPE html><html lang="bn"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | সাতক্ষীরা নিউজ ভিশন ২৪</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="{ogtype}">
<meta property="og:site_name" content="সাতক্ষীরা নিউজ ভিশন ২৪">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{image}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{prefix}assets/logo.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;500;600;700;800&family=Noto+Serif+Bengali:wght@600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}style.css?v=20270102a">
{extra}<script>try{{if(localStorage.getItem('snv24-theme')==='dark')document.documentElement.dataset.theme='dark';}}catch(e){{}}</script></head><body>
<header><div class="wrap masthead"><a class="brand" href="{prefix}"><img class="logo" src="{prefix}assets/logo.jpg" alt="" width="76" height="76"><div><h1>সাতক্ষীরা নিউজ <span>ভিশন ২৪</span></h1><p class="tagline">সত্যের সন্ধানে সবসময়।</p></div></a></div></header>
<nav class="page-nav"><div class="wrap"><a href="{prefix}">প্রচ্ছদ</a><a href="{prefix}pages/archive.html">আর্কাইভ</a><a href="{prefix}pages/epaper.html">ই-পেপার</a><a href="{prefix}pages/team.html">আমাদের টিম</a><a href="{prefix}pages/advertising.html">বিজ্ঞাপন</a><span class="nav-tools"><button onclick="var d=document.documentElement.dataset.theme==='dark';document.documentElement.dataset.theme=d?'':'dark';try{{localStorage.setItem('snv24-theme',d?'light':'dark')}}catch(e){{}}">রাতের মোড</button><button onclick="try{{localStorage.setItem('snv24-lang','en')}}catch(e){{}};location.href='{enlink}'">EN</button></span></div></nav>
'''
FOOT='''<footer><div class="wrap footer-in"><div class="footer-brand"><strong>সাতক্ষীরা নিউজ <span>ভিশন ২৪</span></strong><p>সত্যের সন্ধানে সবসময়।</p>
<nav class="footer-links"><a href="{prefix}">প্রচ্ছদ</a><a href="{prefix}pages/privacy.html">গোপনীয়তা নীতি</a><a href="{prefix}pages/correction.html">সংশোধনী নীতি</a><a href="{prefix}pages/advertising.html">বিজ্ঞাপন</a><a href="{prefix}pages/team.html">আমাদের টিম</a></nav></div>
<address><p>সম্পাদক ও প্রকাশক: <strong>জি এম আমিনুল হক</strong></p><p>অনলাইন সম্পাদক ও ডিজিটাল মিডিয়া ম্যানেজার: <strong>সাব্বির হোসেন</strong></p>
<p>অফিস: বিডিএফ প্রেসক্লাব, ব্রহ্মরাজপুর বাজার, সদর, সাতক্ষীরা</p><p>মোবাইল: <a href="tel:+8801712336612">০১৭১২৩৩৬৬১২</a></p>
<p>ইমেইল: <a href="mailto:satkhiranewsvision24@gmail.com">satkhiranewsvision24@gmail.com</a></p></address></div>
<div class="wrap copyright"><span>সর্বস্বত্ব সংরক্ষিত © সাতক্ষীরা নিউজ ভিশন ২৪</span></div></footer></body></html>'''

HEAD_EN='''<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | Satkhira News Vision 24</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="{ogtype}">
<meta property="og:site_name" content="Satkhira News Vision 24">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{image}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{prefix}assets/logo.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;500;600;700;800&family=Noto+Serif+Bengali:wght@600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{prefix}style.css?v=20270102a">
{extra}<script>try{{if(localStorage.getItem('snv24-theme')==='dark')document.documentElement.dataset.theme='dark';}}catch(e){{}}</script></head><body>
<header><div class="wrap masthead"><a class="brand" href="{prefix}"><img class="logo" src="{prefix}assets/logo.jpg" alt="" width="76" height="76"><div><h1>Satkhira News <span>Vision 24</span></h1><p class="tagline">Always in search of the truth.</p></div></a></div></header>
<nav class="page-nav"><div class="wrap"><a href="{prefix}">Home</a><a href="{prefix}pages/archive.html">Archive</a><a href="{prefix}pages/epaper.html">E-paper</a><a href="{prefix}pages/team.html">Our team</a><a href="{prefix}pages/advertising.html">Advertise</a><span class="nav-tools"><button onclick="var d=document.documentElement.dataset.theme==='dark';document.documentElement.dataset.theme=d?'':'dark';try{{localStorage.setItem('snv24-theme',d?'light':'dark')}}catch(e){{}}">Night mode</button><button onclick="try{{localStorage.setItem('snv24-lang','bn')}}catch(e){{}};location.href='{enlink}'">বাংলা</button></span></div></nav>
'''
FOOT_EN='''<footer><div class="wrap footer-in"><div class="footer-brand"><strong>Satkhira News <span>Vision 24</span></strong><p>Always in search of the truth.</p>
<nav class="footer-links"><a href="{prefix}">Home</a><a href="{prefix}pages/privacy.html">Privacy policy</a><a href="{prefix}pages/correction.html">Correction policy</a><a href="{prefix}pages/advertising.html">Advertise</a><a href="{prefix}pages/team.html">Our team</a></nav></div>
<address><p>Editor &amp; Publisher: <strong>GM Aminul Haque</strong></p><p>Online Editor &amp; Digital Media Manager: <strong>Sabbir Hossen</strong></p>
<p>Office: BDF Press Club, Brahmarajpur Bazar, Sadar, Satkhira</p><p>Mobile: <a href="tel:+8801712336612">01712336612</a></p>
<p>Email: <a href="mailto:satkhiranewsvision24@gmail.com">satkhiranewsvision24@gmail.com</a></p></address></div>
<div class="wrap copyright"><span>All rights reserved © Satkhira News Vision 24</span></div></footer></body></html>'''
CAT_EN={'সাতক্ষীরা':'Satkhira','জাতীয়':'National','আন্তর্জাতিক':'International','রাজনীতি':'Politics','সমাজ':'Society','শিক্ষা':'Education','খেলাধুলা':'Sports','কৃষি':'Agriculture','মতামত':'Opinion','ছবি':'Photos','ভিডিও':'Video'}
AUTHOR_EN={'সাব্বির হোসেন':'Sabbir Hossen','জি এম আমিনুল হক':'GM Aminul Haque','নিজস্ব প্রতিনিধি':'Own Correspondent','মিজানুর রহমান শিমুল':'Mizanur Rahman Shimul','তাকদীর আহসান রুবেল':'Takdir Ahsan Rubel','রুহুল আমিন':'Ruhul Amin'}
CREDIT_EN={'উইকিমিডিয়া কমন্স':'Wikimedia Commons','সংগৃহীত':'Collected'}
def en_date(a):
    try:
        d=datetime.datetime.fromisoformat(a.get('publishedAt',''))
        return d.strftime('%d %B %Y').lstrip('0')+', '+d.strftime('%H:%M')
    except Exception:
        return a.get('date','')
(ROOT/'news').mkdir(exist_ok=True); (ROOT/'pages').mkdir(exist_ok=True)
for a in arts:
    url=f"{BASE}/news/{a['id']}.html"; img=f"{BASE}/{a.get('image','assets/cover.jpg')}"
    schema=json.dumps({"@context":"https://schema.org","@type":"NewsArticle","headline":a['title'],"description":a['excerpt'],
      "image":[img],"datePublished":a.get('publishedAt',''),"author":{"@type":"Person","name":a['author']},
      "publisher":{"@type":"Organization","name":"সাতক্ষীরা নিউজ ভিশন ২৪"}},ensure_ascii=False)
    rel=[x for x in arts if x['id']!=a['id']][:4]
    body=''.join(f"<p>{esc(p)}</p>" for p in a['body'])
    upd=f" · হালনাগাদ: {esc(a['updatedAt'])}" if a.get('updatedAt') else ''
    cap=esc(a.get('imageCaption') or 'সংবাদের ছবি')+(f" · ছবি: {esc(a['imageCredit'])}" if a.get('imageCredit') else '')
    tags=' '.join(f'<span class="trend-chip">{esc(t)}</span>' for t in a.get('tags',[]))
    relhtml=''.join(f'<article class="story card"><img src="../{esc(x.get("image","assets/cover.jpg"))}" alt="" loading="lazy"><p class="card-cat">{esc(x["category"])}</p><h3><a href="{x["id"]}.html">{esc(x["title"])}</a></h3><p class="meta">{esc(x["author"])} · {esc(x["date"])}</p></article>' for x in rel)
    page=HEAD.format(enlink=f"{a['id']}-en.html",title=esc(a['title']),desc=esc(a['excerpt']),url=url,image=img,ogtype='article',prefix='../',
        extra=f'<script type="application/ld+json">{schema}</script>')
    page+=f'''<main class="wrap"><article class="article-page">
<p class="card-cat">{esc(a['category'])}</p><h1>{esc(a['title'])}</h1>
<p class="standfirst">{esc(a['excerpt'])}</p>
<p class="meta">{esc(a['author'])} · প্রকাশ: {esc(a['date'])}{upd} · বাংলাদেশ সময়</p>
<div class="reader-tools"><button onclick="snvFont(1)">অ+</button><button onclick="snvFont(-1)">অ−</button><script>function snvFont(d){{var b=document.querySelector('.article-page .body');var cur=parseFloat(getComputedStyle(b).fontSize)||18;var next=Math.min(28,Math.max(14,cur+d*2));b.style.fontSize=next+'px';b.style.lineHeight='1.9';try{{localStorage.setItem('snv24-fontsize',next)}}catch(e){{}}}}try{{var saved=localStorage.getItem('snv24-fontsize');if(saved){{var bb=document.querySelector('.article-page .body');bb.style.fontSize=saved+'px';bb.style.lineHeight='1.9'}}}}catch(e){{}}</script><button onclick="var b=JSON.parse(localStorage.getItem('snv24-bookmarks')||'[]');if(!b.includes('{a['id']}'))b.push('{a['id']}');localStorage.setItem('snv24-bookmarks',JSON.stringify(b));this.textContent='সংরক্ষিত হয়েছে'">সংরক্ষণ করুন</button></div>
{('<iframe class="video-embed" src="https://www.youtube-nocookie.com/embed/'+esc(a['videoId'])+'" title="ভিডিও" allowfullscreen loading="lazy"></iframe>') if a.get('videoId') else ''}
<figure><img src="../{esc(a.get('image','assets/cover.jpg'))}"  alt="{esc(a['title'])}"><figcaption>{cap}</figcaption></figure>
<div class="body">{body}</div>
<p>{tags}</p>
<section class="share-area sticky-share"><p class="share-label">সংবাদটি শেয়ার করুন</p><div class="share-buttons">
<a class="outline-btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u={url}">ফেসবুক</a>
<a class="outline-btn" target="_blank" rel="noopener" href="https://wa.me/?text={esc(a['title'])}%20{url}">হোয়াটসঅ্যাপ</a>
<a class="outline-btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text={esc(a['title'])}&url={url}">X</a>
<button class="primary-btn" onclick="navigator.clipboard&&navigator.clipboard.writeText('{url}');this.textContent='লিংক কপি হয়েছে'">লিংক কপি করুন</button>
<button class="outline-btn" onclick="window.print()">মুদ্রণ করুন</button></div></section>
<section class="related-section"><h3 class="ruled-title">সম্পর্কিত সংবাদ</h3><div class="related-grid">{relhtml}</div></section>
</article></main>'''+FOOT.format(prefix='../')
    (ROOT/'news'/f"{a['id']}.html").write_text(page)
    if a.get('bodyEn'):
        epage=HEAD_EN.format(enlink=f"{a['id']}.html",title=esc(a.get('titleEn',a['title'])),desc=esc(a.get('excerptEn',a['excerpt'])),url=f"{BASE}/news/{a['id']}-en.html",image=img,ogtype='article',prefix='../',extra='')
        ebody=''.join(f"<p>{esc(p)}</p>" for p in a['bodyEn'])
        erel=''.join(f'<article class="story card"><img src="../{esc(x.get("image","assets/cover.jpg"))}" alt="" loading="lazy"><p class="card-cat">{esc(CAT_EN.get(x["category"],x["category"]))}</p><h3><a href="{x["id"]}{"-en" if x.get("bodyEn") else ""}.html">{esc(x.get("titleEn",x["title"]))}</a></h3><p class="meta">{esc(AUTHOR_EN.get(x["author"],x["author"]))} · {esc(en_date(x))}</p></article>' for x in rel)
        ecap='News photo'+(f" · Photo: {esc(CREDIT_EN.get(a['imageCredit'],a['imageCredit']))}" if a.get('imageCredit') else '')
        epage+=f'''<main class="wrap"><article class="article-page">
<p class="card-cat">{esc(CAT_EN.get(a['category'],a['category']))}</p><h1>{esc(a.get('titleEn',a['title']))}</h1>
<p class="standfirst">{esc(a.get('excerptEn',a['excerpt']))}</p>
<p class="meta">{esc(AUTHOR_EN.get(a['author'],a['author']))} · Published: {esc(en_date(a))} · Bangladesh time</p>
<div class="reader-tools"><button onclick="snvFont(1)">A+</button><button onclick="snvFont(-1)">A−</button><script>function snvFont(d){{var b=document.querySelector('.article-page .body');var cur=parseFloat(getComputedStyle(b).fontSize)||18;var next=Math.min(28,Math.max(14,cur+d*2));b.style.fontSize=next+'px';b.style.lineHeight='1.9';try{{localStorage.setItem('snv24-fontsize',next)}}catch(e){{}}}}try{{var saved=localStorage.getItem('snv24-fontsize');if(saved){{var bb=document.querySelector('.article-page .body');bb.style.fontSize=saved+'px';bb.style.lineHeight='1.9'}}}}catch(e){{}}</script><button onclick="var b=JSON.parse(localStorage.getItem('snv24-bookmarks')||'[]');if(!b.includes('{a['id']}'))b.push('{a['id']}');localStorage.setItem('snv24-bookmarks',JSON.stringify(b));this.textContent='Saved'">Save</button></div>
{('<iframe class="video-embed" src="https://www.youtube-nocookie.com/embed/'+esc(a['videoId'])+'" title="Video" allowfullscreen loading="lazy"></iframe>') if a.get('videoId') else ''}
<figure><img src="../{esc(a.get('image','assets/cover.jpg'))}" alt="{esc(a.get('titleEn',a['title']))}"><figcaption>{ecap}</figcaption></figure>
<div class="body">{ebody}</div>
<section class="share-area sticky-share"><p class="share-label">Share this news</p><div class="share-buttons">
<a class="outline-btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u={BASE}/news/{a['id']}-en.html">Facebook</a>
<a class="outline-btn" target="_blank" rel="noopener" href="https://wa.me/?text={BASE}/news/{a['id']}-en.html">WhatsApp</a>
<a class="outline-btn" target="_blank" rel="noopener" href="https://t.me/share/url?url={BASE}/news/{a['id']}-en.html">Telegram</a>
<a class="outline-btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url={BASE}/news/{a['id']}-en.html">X</a>
<button class="primary-btn" onclick="navigator.clipboard&&navigator.clipboard.writeText('{BASE}/news/{a['id']}-en.html');this.textContent='Link copied'">Copy link</button>
<button class="outline-btn" onclick="window.print()">Print</button></div></section>
<section class="related-section"><h3 class="ruled-title">Related news</h3><div class="related-grid">{erel}</div></section>
</article></main>'''+FOOT_EN.format(prefix='../')
        (ROOT/'news'/f"{a['id']}-en.html").write_text(epage)
POLICIES={
 'privacy':('গোপনীয়তা নীতি',['সাতক্ষীরা নিউজ ভিশন ২৪ পাঠকের ব্যক্তিগত তথ্যের গোপনীয়তাকে সম্মান করে। এই ওয়েবসাইটে সংবাদ পড়ার জন্য কোনো নিবন্ধন বা ব্যক্তিগত তথ্য দেওয়ার প্রয়োজন হয় না।','আপনি ইমেইল বা ফোনে যোগাযোগ করলে সেই তথ্য শুধু আপনার বার্তার উত্তর দেওয়ার কাজে ব্যবহার করা হবে, তৃতীয় পক্ষের কাছে বিক্রি বা হস্তান্তর করা হবে না।','সাইটে ভাষা ও রাতের মোডের পছন্দ আপনার ব্রাউজারেই সংরক্ষিত থাকে। আবহাওয়া ও নামাজের সময়ের তথ্য বাইরের সেবা থেকে আসে।','গোপনীয়তা বিষয়ে প্রশ্ন থাকলে লিখুন: satkhiranewsvision24@gmail.com']),
 'correction':('সংশোধনী নীতি',['ভুল হলে তা স্বীকার করে সংশোধন করাই আমাদের নীতি। কোনো সংবাদে তথ্যগত ভুল ধরা পড়লে যাচাই করে দ্রুত সংশোধন করা হবে এবং সংশোধনের কথা সংবাদের সঙ্গে উল্লেখ থাকবে।','কারও বিরুদ্ধে অভিযোগের সংবাদে সংশ্লিষ্ট পক্ষের বক্তব্য নেওয়ার চেষ্টা করা হয়। আপনার সম্পর্কে প্রকাশিত কোনো তথ্য ভুল মনে হলে প্রমাণসহ আমাদের জানান।','সংশোধনীর অনুরোধ পাঠান: satkhiranewsvision24@gmail.com অথবা মোবাইল ০১৭১২৩৩৬৬১২।']),
 'advertising':('বিজ্ঞাপন',['সাতক্ষীরা নিউজ ভিশন ২৪-এ বিজ্ঞাপন দিতে চাইলে যোগাযোগ করুন। প্রচ্ছদ ও সংবাদের পাতায় বিজ্ঞাপনের জায়গা রয়েছে, সব বিজ্ঞাপনে "বিজ্ঞাপন" লেখা থাকে।','বিজ্ঞাপনের বিষয়বস্তু সম্পাদকীয় নীতির সঙ্গে সাংঘর্ষিক হলে তা প্রকাশ করা হবে না। বিজ্ঞাপনকে সংবাদ হিসেবে চালানো হয় না।','যোগাযোগ: মোবাইল ০১৭১২৩৩৬৬১২, ইমেইল satkhiranewsvision24@gmail.com, অফিস: বিডিএফ প্রেসক্লাব, ব্রহ্মরাজপুর বাজার, সদর, সাতক্ষীরা।']),
 'team':('আমাদের টিম',['সম্পাদক ও প্রকাশক: জি এম আমিনুল হক।','অনলাইন সম্পাদক ও ডিজিটাল মিডিয়া ম্যানেজার: সাব্বির হোসেন।','স্টাফ রিপোর্টার: রুহুল আমিন, মিজানুর রহমান শিমুল।','অফিস: বিডিএফ প্রেসক্লাব, ব্রহ্মরাজপুর বাজার, সদর, সাতক্ষীরা। মোবাইল: ০১৭১২৩৩৬৬১২। ইমেইল: satkhiranewsvision24@gmail.com।','আপনার এলাকার সংবাদ, ছবি বা পরামর্শ পাঠাতে যোগাযোগ করুন। প্রাপ্ত তথ্য যাচাই ও সম্পাদকীয় পর্যালোচনা সাপেক্ষে প্রকাশিত হবে।'])}
for slug,(title,paras) in POLICIES.items():
    page=HEAD.format(enlink='../',title=title,desc=paras[0][:150],url=f'{BASE}/pages/{slug}.html',image=f'{BASE}/assets/cover.jpg',ogtype='website',prefix='../',extra='')
    page+=f'<main class="wrap"><article class="policy-page"><h1>{title}</h1>'+''.join(f'<p>{esc(p)}</p>' for p in paras)+'</article></main>'+FOOT.format(prefix='../')
    (ROOT/'pages'/f'{slug}.html').write_text(page)

def list_page(title, items, slug):
    lis=''.join(f'<li><img src="../{esc(x.get("image","assets/cover.jpg"))}" alt="" loading="lazy"><div><p class="card-cat">{esc(x["category"])}</p><h3><a href="../news/{x["id"]}.html">{esc(x["title"])}</a></h3><p class="meta">{esc(x["author"])} · {esc(x["date"])}</p><p>{esc(x["excerpt"])}</p></div></li>' for x in items)
    page=HEAD.format(enlink='../',title=title,desc=title+' — সাতক্ষীরা নিউজ ভিশন ২৪',url=f'{BASE}/pages/{slug}.html',image=f'{BASE}/assets/cover.jpg',ogtype='website',prefix='../',extra='')
    page+=f'<main class="wrap"><article class="policy-page"><h1>{title}</h1><ul class="archive-list">{lis}</ul></article></main>'+FOOT.format(prefix='../')
    (ROOT/'pages'/f'{slug}.html').write_text(page)
list_page('আর্কাইভ — সব সংবাদ', arts, 'archive')
for cat in sorted({a['category'] for a in arts}):
    list_page(cat+' বিভাগের সংবাদ', [a for a in arts if a['category']==cat], 'category-'+hashlib.md5(cat.encode()).hexdigest()[:8])
for author in sorted({a['author'] for a in arts}):
    list_page(author+'-এর লেখা', [a for a in arts if a['author']==author], 'author-'+hashlib.md5(author.encode()).hexdigest()[:8])
ep=HEAD.format(enlink='../',title='ই-পেপার',desc='সাতক্ষীরা নিউজ ভিশন ২৪ ই-পেপার',url=f'{BASE}/pages/epaper.html',image=f'{BASE}/assets/cover.jpg',ogtype='website',prefix='../',extra='')
ep+='<main class="wrap"><article class="policy-page"><h1>ই-পেপার</h1><p>ছাপা সংস্করণের পিডিএফ এখানে প্রকাশ করা হবে। প্রথম সংস্করণ প্রকাশিত হলে এই পাতা থেকেই পড়া ও ডাউনলোড করা যাবে।</p><p>ততক্ষণে অনলাইন সংস্করণের সব সংবাদ <a href="archive.html">আর্কাইভে</a> পড়ুন।</p></article></main>'+FOOT.format(prefix='../')
(ROOT/'pages'/'epaper.html').write_text(ep)
urls=[f'{BASE}/']+[f"{BASE}/news/{a['id']}.html" for a in arts]+[f'{BASE}/pages/{s}.html' for s in POLICIES]+[f'{BASE}/pages/archive.html',f'{BASE}/pages/epaper.html']
(ROOT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(f'<url><loc>{u}</loc></url>\n' for u in urls)+'</urlset>\n')
(ROOT/'robots.txt').write_text(f'User-agent: *\nAllow: /\nDisallow: /admin.html\nSitemap: {BASE}/sitemap.xml\n')
items=''
for a in arts:
    try: pub=datetime.datetime.fromisoformat(a['publishedAt']).strftime('%a, %d %b %Y %H:%M:%S %z')
    except Exception: pub=''
    items+=f"<item><title>{esc(a['title'])}</title><link>{BASE}/news/{a['id']}.html</link><description>{esc(a['excerpt'])}</description><pubDate>{pub}</pubDate><category>{esc(a['category'])}</category></item>\n"
(ROOT/'rss.xml').write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>সাতক্ষীরা নিউজ ভিশন ২৪</title><link>{BASE}/</link>
<description>সত্যের সন্ধানে সবসময়</description><language>bn</language>{items}</channel></rss>\n''')
print('generated',len(arts),'article pages,',len(POLICIES),'policy pages, sitemap, robots, rss')
